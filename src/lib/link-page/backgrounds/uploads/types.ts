/**
 * NEX Link Page — personal upload ledger types.
 *
 * An "upload" is an owner-uploaded personal background image. Every
 * upload is logged in a ledger row so the lifecycle (orphaned, in-use,
 * replaced, deleted) can be reconciled — see BUILD 6. The ledger is
 * decoupled from the storage adapter (BUILD 5) so unit tests can run
 * against an in-memory adapter and production can plug in Supabase.
 *
 * Owner directive safeguard (2026-12-25):
 *   - Uploads NEVER cross into the public catalogue.
 *   - A pending-state (byte-scanned, not yet visible) is not stored on
 *     disk — uploads are all-or-nothing within the request.
 *
 * Fields:
 *   - id:            opaque ref stored on LinkPage.background.ref.
 *   - ownerUserId:   who owns this upload (RLS boundary).
 *   - storageKey:    opaque key the adapter uses to fetch bytes.
 *   - mime:          'image/jpeg' | 'image/png' | 'image/webp'.
 *   - width/height:  intrinsic dimensions in pixels (sharp-derived).
 *   - byteSize:      byte length of the stored image.
 *   - sha256:        64-char hex content hash (dedupe + tamper-detect).
 *   - createdAt:     ISO timestamp (UTC).
 *   - state:         'active' | 'replaced' | 'deleted' — BUILD 6 flips.
 */

export type LinkPageUploadMime = 'image/jpeg' | 'image/png' | 'image/webp';
export type LinkPageUploadState = 'active' | 'replaced' | 'deleted';

export interface LinkPageUploadRow {
  id: string;
  ownerUserId: string;
  storageKey: string;
  mime: LinkPageUploadMime;
  width: number;
  height: number;
  byteSize: number;
  sha256: string;
  createdAt: string;
  state: LinkPageUploadState;
}

/** Caps enforced in the service, independent of the adapter. */
export const UPLOAD_MAX_BYTES = 8 * 1024 * 1024; // 8 MB
export const UPLOAD_MIN_DIMENSION = 600;
export const UPLOAD_MAX_DIMENSION = 6000;
export const UPLOAD_ALLOWED_MIMES: ReadonlyArray<LinkPageUploadMime> = [
  'image/jpeg',
  'image/png',
  'image/webp',
];
