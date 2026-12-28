/**
 * NEX Link Page — upload service.
 *
 * Responsibilities:
 *   1. Validate the raw bytes: magic-number sniff, MIME allowlist,
 *      byte-size cap, dimensions pulled via sharp.
 *   2. Hash the bytes (sha256) to support dedupe + lifecycle audit.
 *   3. Generate an opaque id + storage key.
 *   4. Hand the bytes to the storage adapter (via injected handle).
 *   5. Record the ledger row (via injected handle).
 *
 * The function is pure w.r.t. its dependencies — tests pass in the
 * ledger + adapter so no global state is touched.
 *
 * Returning shape:
 *   - { ok: true, row } when stored.
 *   - { ok: false, reason } with a stable machine reason on failure.
 */
import { createHash } from 'node:crypto';
import type { LinkPageUploadRow, LinkPageUploadImageMime } from './types.ts';
import {
  UPLOAD_ALLOWED_IMAGE_MIMES,
  UPLOAD_MAX_BYTES,
  UPLOAD_MIN_DIMENSION,
  UPLOAD_MAX_DIMENSION,
} from './types.ts';
import type { UploadStorageAdapter } from './adapter.ts';
import type { UploadLedger } from './ledger.ts';

export type UploadFailureReason =
  | 'bytes_empty'
  | 'bytes_too_large'
  | 'mime_not_allowed'
  | 'magic_mismatch'
  | 'dimensions_unreadable'
  | 'dimensions_too_small'
  | 'dimensions_too_large'
  | 'storage_write_failed';

export type UploadResult =
  | { ok: true; row: LinkPageUploadRow }
  | { ok: false; reason: UploadFailureReason };

export interface UploadServiceDeps {
  adapter: UploadStorageAdapter;
  ledger: UploadLedger;
  /** Returns `{ width, height }` for the given bytes, or null if unreadable. */
  probeImage: (bytes: Uint8Array) => Promise<{ width: number; height: number } | null>;
  /** ID generator — defaults to crypto.randomUUID()-style string. Test injects a deterministic one. */
  genId?: () => string;
  /** Clock — ISO timestamp. Test injects a fixed clock. */
  now?: () => string;
}

export interface UploadRequest {
  ownerUserId: string;
  claimedMime: string;
  bytes: Uint8Array;
}

function detectMagic(bytes: Uint8Array): LinkPageUploadImageMime | null {
  if (bytes.length < 12) return null;
  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
    bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
  ) return 'image/png';
  // WEBP: 'RIFF' .... 'WEBP'
  if (
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) return 'image/webp';
  return null;
}

export async function storeUpload(req: UploadRequest, deps: UploadServiceDeps): Promise<UploadResult> {
  const { ownerUserId, claimedMime, bytes } = req;
  if (bytes.length === 0) return { ok: false, reason: 'bytes_empty' };
  if (bytes.length > UPLOAD_MAX_BYTES) return { ok: false, reason: 'bytes_too_large' };
  if (!UPLOAD_ALLOWED_IMAGE_MIMES.includes(claimedMime as LinkPageUploadImageMime)) {
    return { ok: false, reason: 'mime_not_allowed' };
  }
  const actualMime = detectMagic(bytes);
  if (!actualMime) return { ok: false, reason: 'magic_mismatch' };
  if (actualMime !== claimedMime) return { ok: false, reason: 'magic_mismatch' };

  const dims = await deps.probeImage(bytes);
  if (!dims) return { ok: false, reason: 'dimensions_unreadable' };
  if (dims.width < UPLOAD_MIN_DIMENSION || dims.height < UPLOAD_MIN_DIMENSION) {
    return { ok: false, reason: 'dimensions_too_small' };
  }
  if (dims.width > UPLOAD_MAX_DIMENSION || dims.height > UPLOAD_MAX_DIMENSION) {
    return { ok: false, reason: 'dimensions_too_large' };
  }

  const sha256 = createHash('sha256').update(bytes).digest('hex');
  const genId = deps.genId ?? (() => 'up_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36));
  const now = deps.now ?? (() => new Date().toISOString());
  const id = genId();
  const storageKey = `uploads/${ownerUserId}/${id}`;

  try {
    await deps.adapter.put(storageKey, bytes, actualMime);
  } catch {
    return { ok: false, reason: 'storage_write_failed' };
  }

  const row: LinkPageUploadRow = {
    id,
    ownerUserId,
    storageKey,
    kind: 'image',
    mime: actualMime,
    width: dims.width,
    height: dims.height,
    byteSize: bytes.length,
    durationMs: null,
    sha256,
    createdAt: now(),
    state: 'active',
  };
  deps.ledger.insert(row);
  return { ok: true, row };
}

/** Resolve a signed URL for the renderer — null if the row/key is gone. */
export async function resolveUploadUrl(
  uploadRef: string,
  deps: Pick<UploadServiceDeps, 'adapter' | 'ledger'>,
): Promise<string | null> {
  const row = deps.ledger.get(uploadRef);
  if (!row) return null;
  if (row.state !== 'active') return null;
  return deps.adapter.signed(row.storageKey);
}
