/**
 * NEX Link Page — video upload service (Pro tier).
 *
 * Owner directive 2026-12-28 reversed the 2026-12-25 "no video" clause
 * and authorised paid video backgrounds as a Pro-tier capability. This
 * service is the server-side ingest path. Entitlement enforcement lives
 * in the API route (`/api/link-page/backgrounds/uploads/video`) — this
 * module intentionally does not consult the entitlement resolver so it
 * can be unit-tested in isolation and remains callable from a background
 * job (reconciliation, migration tooling, etc.).
 *
 * Validation pipeline (mirrors the image service, extended for video):
 *   1. bytes non-empty + under VIDEO_UPLOAD_MAX_BYTES
 *   2. claimed mime in allowed video list
 *   3. magic bytes: MP4 ftyp box or WebM EBML header
 *   4. probed metadata (dep-injected): dimensions in range, duration in
 *      [VIDEO_UPLOAD_MIN_DURATION_MS, VIDEO_UPLOAD_MAX_DURATION_MS]
 *   5. sha256 the bytes, generate id + storage key
 *   6. write to adapter, insert ledger row (kind='video')
 *
 * Safeguards preserved from 2026-12-25:
 *   - Provenance: sha256 + storageKey + createdAt captured on every row.
 *   - Lifecycle: ledger state transitions (active → replaced → deleted)
 *     use the same reconciler — kind is a discriminator, not a bypass.
 *   - Optimisation: enforced via dimension cap + duration cap at the
 *     service boundary. Transcoding is a future layer that reads the
 *     ledger (not this function).
 *   - Accessibility: the renderer applies the same scrim + contrast
 *     treatment as images, driven off an uploaded poster frame.
 *
 * The service is pure w.r.t. dependencies — tests pass in adapter,
 * ledger, and a stub probeVideo so no ffprobe or Supabase is needed to
 * exercise all branches.
 */
import { createHash } from 'node:crypto';
import type { LinkPageUploadRow, LinkPageUploadVideoMime } from './types.ts';
import {
  UPLOAD_ALLOWED_VIDEO_MIMES,
  VIDEO_UPLOAD_MAX_BYTES,
  VIDEO_UPLOAD_MIN_DIMENSION,
  VIDEO_UPLOAD_MAX_DIMENSION,
  VIDEO_UPLOAD_MIN_DURATION_MS,
  VIDEO_UPLOAD_MAX_DURATION_MS,
} from './types.ts';
import type { UploadStorageAdapter } from './adapter.ts';
import type { UploadLedger } from './ledger.ts';

export type VideoUploadFailureReason =
  | 'bytes_empty'
  | 'bytes_too_large'
  | 'mime_not_allowed'
  | 'magic_mismatch'
  | 'metadata_unreadable'
  | 'dimensions_too_small'
  | 'dimensions_too_large'
  | 'duration_too_short'
  | 'duration_too_long'
  | 'storage_write_failed';

export type VideoUploadResult =
  | { ok: true; row: LinkPageUploadRow }
  | { ok: false; reason: VideoUploadFailureReason };

export interface VideoProbeMetadata {
  width: number;
  height: number;
  /** Duration in milliseconds. */
  durationMs: number;
}

export interface VideoUploadServiceDeps {
  adapter: UploadStorageAdapter;
  ledger: UploadLedger;
  /**
   * Returns `{ width, height, durationMs }` for the given video bytes,
   * or null if the bytes cannot be parsed. Production injects an
   * ffprobe/mp4box adapter; tests inject a stub.
   */
  probeVideo: (bytes: Uint8Array, mime: LinkPageUploadVideoMime) => Promise<VideoProbeMetadata | null>;
  /** ID generator — defaults to crypto.randomUUID()-style string. */
  genId?: () => string;
  /** Clock — ISO timestamp. */
  now?: () => string;
}

export interface VideoUploadRequest {
  ownerUserId: string;
  claimedMime: string;
  bytes: Uint8Array;
}

/**
 * Detect MP4 vs WebM from the leading bytes. Looks for:
 *   - MP4: the "ftyp" box at offset 4 (ISO BMFF / mp4)
 *   - WebM: the EBML header (0x1A 0x45 0xDF 0xA3) at offset 0
 * Returns the matching video mime or null.
 */
function detectVideoMagic(bytes: Uint8Array): LinkPageUploadVideoMime | null {
  if (bytes.length < 12) return null;
  // WebM: EBML header 1A 45 DF A3
  if (
    bytes[0] === 0x1a && bytes[1] === 0x45 &&
    bytes[2] === 0xdf && bytes[3] === 0xa3
  ) {
    return 'video/webm';
  }
  // MP4 / ISO BMFF: bytes 4..7 == 'ftyp'
  if (
    bytes[4] === 0x66 && bytes[5] === 0x74 &&
    bytes[6] === 0x79 && bytes[7] === 0x70
  ) {
    return 'video/mp4';
  }
  return null;
}

/** Exposed for tests. Do not re-export from an index barrel. */
export const _detectVideoMagic = detectVideoMagic;

export async function storeVideoUpload(
  req: VideoUploadRequest,
  deps: VideoUploadServiceDeps,
): Promise<VideoUploadResult> {
  const { ownerUserId, claimedMime, bytes } = req;

  if (bytes.length === 0) return { ok: false, reason: 'bytes_empty' };
  if (bytes.length > VIDEO_UPLOAD_MAX_BYTES) return { ok: false, reason: 'bytes_too_large' };
  if (!UPLOAD_ALLOWED_VIDEO_MIMES.includes(claimedMime as LinkPageUploadVideoMime)) {
    return { ok: false, reason: 'mime_not_allowed' };
  }
  const actualMime = detectVideoMagic(bytes);
  if (!actualMime) return { ok: false, reason: 'magic_mismatch' };
  if (actualMime !== claimedMime) return { ok: false, reason: 'magic_mismatch' };

  const meta = await deps.probeVideo(bytes, actualMime);
  if (!meta) return { ok: false, reason: 'metadata_unreadable' };
  if (meta.width < VIDEO_UPLOAD_MIN_DIMENSION || meta.height < VIDEO_UPLOAD_MIN_DIMENSION) {
    return { ok: false, reason: 'dimensions_too_small' };
  }
  if (meta.width > VIDEO_UPLOAD_MAX_DIMENSION || meta.height > VIDEO_UPLOAD_MAX_DIMENSION) {
    return { ok: false, reason: 'dimensions_too_large' };
  }
  if (meta.durationMs < VIDEO_UPLOAD_MIN_DURATION_MS) {
    return { ok: false, reason: 'duration_too_short' };
  }
  if (meta.durationMs > VIDEO_UPLOAD_MAX_DURATION_MS) {
    return { ok: false, reason: 'duration_too_long' };
  }

  const sha256 = createHash('sha256').update(bytes).digest('hex');
  const genId = deps.genId ?? (() => 'vup_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36));
  const now = deps.now ?? (() => new Date().toISOString());
  const id = genId();
  const storageKey = `uploads/${ownerUserId}/video/${id}`;

  try {
    await deps.adapter.put(storageKey, bytes, actualMime);
  } catch {
    return { ok: false, reason: 'storage_write_failed' };
  }

  const row: LinkPageUploadRow = {
    id,
    ownerUserId,
    storageKey,
    kind: 'video',
    mime: actualMime,
    width: meta.width,
    height: meta.height,
    byteSize: bytes.length,
    durationMs: meta.durationMs,
    sha256,
    createdAt: now(),
    state: 'active',
  };
  deps.ledger.insert(row);
  return { ok: true, row };
}

/**
 * Resolve the signed URL for a video upload. Returns null when the row
 * is missing, non-active, or the adapter has no bytes.
 */
export async function resolveVideoUploadUrl(
  uploadRef: string,
  deps: Pick<VideoUploadServiceDeps, 'adapter' | 'ledger'>,
): Promise<string | null> {
  const row = deps.ledger.get(uploadRef);
  if (!row) return null;
  if (row.kind !== 'video') return null;
  if (row.state !== 'active') return null;
  return deps.adapter.signed(row.storageKey);
}
