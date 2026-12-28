/**
 * NEX Link Page — personal upload ledger types.
 *
 * An "upload" is an owner-uploaded personal background asset — an image
 * on free tier, or a looping video on Pro tier (2026-12-28 reversal of
 * the 2026-12-25 "no video" direction). Every upload is logged in a
 * ledger row so the lifecycle (orphaned, in-use, replaced, deleted) can
 * be reconciled — see BUILD 6. The ledger is decoupled from the storage
 * adapter (BUILD 5) so unit tests can run against an in-memory adapter
 * and production can plug in Supabase.
 *
 * Owner directive safeguards (2026-12-25, preserved):
 *   - Uploads NEVER cross into the public catalogue.
 *   - A pending-state (byte-scanned, not yet visible) is not stored on
 *     disk — uploads are all-or-nothing within the request.
 *   - Provenance, lifecycle, optimisation and accessibility safeguards
 *     apply to both image AND video uploads.
 *
 * Fields:
 *   - id:            opaque ref stored on LinkPage.background.ref.
 *   - ownerUserId:   who owns this upload (RLS boundary).
 *   - storageKey:    opaque key the adapter uses to fetch bytes.
 *   - kind:          'image' | 'video' — discriminator across uploads.
 *   - mime:          one of the allowed image/video mimes.
 *   - width/height:  intrinsic dimensions in pixels (sharp/video-probe).
 *   - byteSize:      byte length of the stored asset.
 *   - durationMs:    video length in ms; null for images.
 *   - sha256:        64-char hex content hash (dedupe + tamper-detect).
 *   - createdAt:     ISO timestamp (UTC).
 *   - state:         'active' | 'replaced' | 'deleted' — BUILD 6 flips.
 */

export type LinkPageUploadImageMime = 'image/jpeg' | 'image/png' | 'image/webp';
export type LinkPageUploadVideoMime = 'video/mp4' | 'video/webm';
export type LinkPageUploadMime = LinkPageUploadImageMime | LinkPageUploadVideoMime;
export type LinkPageUploadKind = 'image' | 'video';
export type LinkPageUploadState = 'active' | 'replaced' | 'deleted';

export interface LinkPageUploadRow {
  id: string;
  ownerUserId: string;
  storageKey: string;
  /**
   * Upload kind discriminator — 'image' for library-style personal
   * backgrounds (free tier), 'video' for the Pro-tier looping video
   * background. Legacy rows written before 2026-12-28 default to 'image'
   * via the migration default.
   */
  kind: LinkPageUploadKind;
  mime: LinkPageUploadMime;
  width: number;
  height: number;
  byteSize: number;
  /** Video duration in milliseconds. Null for image uploads. */
  durationMs: number | null;
  sha256: string;
  createdAt: string;
  state: LinkPageUploadState;
}

/* ------------------------------------------------------------------------- *
 * Image caps — unchanged from v1 (preserved per 2026-12-25 safeguards).
 * ------------------------------------------------------------------------- */

export const UPLOAD_MAX_BYTES = 8 * 1024 * 1024; // 8 MB
export const UPLOAD_MIN_DIMENSION = 600;
export const UPLOAD_MAX_DIMENSION = 6000;
export const UPLOAD_ALLOWED_IMAGE_MIMES: ReadonlyArray<LinkPageUploadImageMime> = [
  'image/jpeg',
  'image/png',
  'image/webp',
];
/** @deprecated kept for compatibility with existing imports; prefer UPLOAD_ALLOWED_IMAGE_MIMES. */
export const UPLOAD_ALLOWED_MIMES: ReadonlyArray<LinkPageUploadImageMime> = UPLOAD_ALLOWED_IMAGE_MIMES;

/* ------------------------------------------------------------------------- *
 * Video caps — Pro-tier only.
 *
 *  - 20 MB cap keeps mobile data use reasonable (a 15-sec 720p H.264 at a
 *    sensible bitrate fits well under this).
 *  - Max 15 seconds enforced server-side via the probed metadata.
 *  - Dimensions: at least 480p (long edge) so posters are legible;
 *    at most 2160p (4k) to keep decode cost sane on low-end devices.
 * ------------------------------------------------------------------------- */

export const VIDEO_UPLOAD_MAX_BYTES = 20 * 1024 * 1024; // 20 MB
export const VIDEO_UPLOAD_MIN_DIMENSION = 480;
export const VIDEO_UPLOAD_MAX_DIMENSION = 3840;
export const VIDEO_UPLOAD_MAX_DURATION_MS = 15_000; // 15 seconds
export const VIDEO_UPLOAD_MIN_DURATION_MS = 500;   // 0.5 second — reject accidental 0-length
export const UPLOAD_ALLOWED_VIDEO_MIMES: ReadonlyArray<LinkPageUploadVideoMime> = [
  'video/mp4',
  'video/webm',
];
