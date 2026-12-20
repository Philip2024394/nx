/**
 * Server-side media validation for POST /api/statuses.
 *
 * Owner directive 2026-12-20 §9 ("Security and storage") requires
 * actual file-content validation before an image/video status is
 * persisted — not just Zod-shape checks. The directive is explicit:
 *   "Do not trust client-provided video duration or file metadata."
 *   "Actual media type validation, File-content validation, Server-side
 *    duration and dimension checks."
 *
 * While persistent media storage is still gated by Batch 8, the image
 * editor built in Batch 2 of the "BUILD NEX STATUS" directive now
 * emits images as data URLs that flow through the existing storage-
 * boundary in `transitional` mode. That means the server receives real
 * image bytes today. This module gives the route a pre-persistence
 * hard check so we never admit:
 *   - a non-image masquerading as an image,
 *   - oversized payloads that would blow the mock store,
 *   - client-asserted width/height that disagrees with the actual
 *     bytes (owner rule: never trust client metadata).
 *
 * The validator deliberately avoids new dependencies — magic-byte
 * recognition for JPEG and PNG is a few bytes in each header, and the
 * dimensions sit at fixed offsets. No image-processing library needed.
 *
 * Video is NOT accepted here. Per directive §2 ("media and editing
 * scope") video publish is behind storage approval. If a caller POSTs
 * `media.kind === 'video'` with a non-null src, the validator returns
 * `media_video_not_yet_enabled` so the client gating cannot be
 * bypassed via a hand-crafted request.
 */

export type MediaInput = {
  kind: 'image' | 'video' | 'text';
  src: string | null;
  mimeType: string | null;
  width: number | null;
  height: number | null;
  durationMs: number | null;
  backgroundColor: string | null;
};

export type MediaValidationOk = {
  ok: true;
  /**
   * Media object with any client-asserted width/height/mimeType
   * replaced by what the actual bytes claim. Callers should persist
   * THIS object, not the raw input.
   */
  media: MediaInput;
};

export type MediaValidationFail = {
  ok: false;
  code:
    | 'media_src_required'
    | 'media_src_invalid'
    | 'media_mime_unsupported'
    | 'media_mime_mismatch'
    | 'media_bytes_malformed'
    | 'media_too_large'
    | 'media_dimensions_unreadable'
    | 'media_video_not_yet_enabled'
    | 'media_kind_not_supported';
};

export type MediaValidationResult = MediaValidationOk | MediaValidationFail;

// Cap for inline image data URLs (bytes, not base64 characters). 1.5MB
// is comfortably above a typical 1080×1920 JPEG at q=0.85 (~200–400KB)
// without being so loose that a malicious client can slug the mock
// store. When Supabase Storage lands in Batch 8, uploads will shift to
// a presigned-URL path and this cap moves with them.
export const MAX_IMAGE_BYTES = 1_500_000;

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png']);

/**
 * Validate the media sub-object of a create-status body.
 *
 *  - `text` passes through (src must be null — the route already
 *    enforces that at the schema layer).
 *  - `video` with a non-null src is rejected until storage approval.
 *  - `image` must be a data URL whose magic bytes match the declared
 *    MIME, must fit under MAX_IMAGE_BYTES, and must expose readable
 *    dimensions. The returned object carries SERVER-OBSERVED width /
 *    height / mimeType — never the client's claim.
 */
export function validateCreateMedia(input: MediaInput): MediaValidationResult {
  if (input.kind === 'text') {
    // Zod + the route already enforce src===null here. Nothing else
    // to inspect — background colour is a free-form Tailwind token
    // audited elsewhere.
    return { ok: true, media: input };
  }

  if (input.kind === 'video') {
    // Video publish stays gated until the storage boundary is approved
    // for video payloads (Batch 8 scope). The client UI already blocks
    // this, but a hand-crafted POST must fail here too.
    if (input.src !== null && input.src.length > 0) {
      return { ok: false, code: 'media_video_not_yet_enabled' };
    }
    return { ok: false, code: 'media_video_not_yet_enabled' };
  }

  if (input.kind !== 'image') {
    return { ok: false, code: 'media_kind_not_supported' };
  }

  if (input.src === null || input.src.length === 0) {
    return { ok: false, code: 'media_src_required' };
  }

  // Parse data URL: data:<mime>;base64,<payload>
  const match = /^data:([^;,]+);base64,([A-Za-z0-9+/=]+)$/.exec(input.src);
  if (!match || match[1] === undefined || match[2] === undefined) {
    return { ok: false, code: 'media_src_invalid' };
  }
  const declaredMime = match[1].toLowerCase();
  const base64: string = match[2];

  if (!ALLOWED_IMAGE_MIMES.has(declaredMime)) {
    return { ok: false, code: 'media_mime_unsupported' };
  }

  // Cheap base64→byte length check before we actually decode, so a
  // 100MB payload is rejected without allocating 100MB.
  const approxBytes = Math.floor((base64.length * 3) / 4);
  if (approxBytes > MAX_IMAGE_BYTES) {
    return { ok: false, code: 'media_too_large' };
  }

  let bytes: Uint8Array;
  try {
    const bin = Buffer.from(base64, 'base64');
    bytes = new Uint8Array(bin);
  } catch {
    return { ok: false, code: 'media_bytes_malformed' };
  }

  if (bytes.byteLength > MAX_IMAGE_BYTES) {
    return { ok: false, code: 'media_too_large' };
  }
  if (bytes.byteLength < 24) {
    // Shorter than the smallest conceivable image header.
    return { ok: false, code: 'media_bytes_malformed' };
  }

  // Magic-byte check must agree with the declared MIME. If a payload
  // claims image/png but the bytes are JPEG, we reject rather than
  // silently reclassify — owners filtering by MIME downstream deserve
  // a correct answer.
  const realMime = detectImageMime(bytes);
  if (!realMime) {
    return { ok: false, code: 'media_bytes_malformed' };
  }
  if (realMime !== declaredMime) {
    return { ok: false, code: 'media_mime_mismatch' };
  }

  const dims =
    realMime === 'image/jpeg' ? readJpegDimensions(bytes) : readPngDimensions(bytes);
  if (!dims) {
    return { ok: false, code: 'media_dimensions_unreadable' };
  }

  return {
    ok: true,
    media: {
      kind: 'image',
      src: input.src,
      mimeType: realMime,
      width: dims.width,
      height: dims.height,
      durationMs: null,
      backgroundColor: input.backgroundColor,
    },
  };
}

/* ------------------------------------------------------------------ */
/* Magic-byte detection                                                */
/* ------------------------------------------------------------------ */

function detectImageMime(b: Uint8Array): 'image/jpeg' | 'image/png' | null {
  // JPEG — starts with FF D8 FF
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  // PNG — starts with 89 50 4E 47 0D 0A 1A 0A
  if (
    b[0] === 0x89 &&
    b[1] === 0x50 &&
    b[2] === 0x4e &&
    b[3] === 0x47 &&
    b[4] === 0x0d &&
    b[5] === 0x0a &&
    b[6] === 0x1a &&
    b[7] === 0x0a
  ) {
    return 'image/png';
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* PNG dimensions                                                      */
/* ------------------------------------------------------------------ */

/**
 * PNG format: 8-byte signature, then an IHDR chunk whose data payload
 * starts at offset 16 and encodes width (big-endian uint32) and height
 * (big-endian uint32). We only need offsets 16–23.
 */
function readPngDimensions(b: Uint8Array): { width: number; height: number } | null {
  if (b.byteLength < 24) return null;
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const width = view.getUint32(16, false);
  const height = view.getUint32(20, false);
  if (width <= 0 || height <= 0) return null;
  return { width, height };
}

/* ------------------------------------------------------------------ */
/* JPEG dimensions                                                     */
/* ------------------------------------------------------------------ */

/**
 * JPEG format: SOI marker FF D8, then a sequence of segments each
 * introduced by FF <marker>. Dimensions live inside a Start-Of-Frame
 * (SOFn) segment: markers 0xC0–0xCF except 0xC4 (DHT), 0xC8 (JPG) and
 * 0xCC (DAC). Segment payload begins with a 1-byte precision, then
 * 2 bytes height, then 2 bytes width — all big-endian.
 *
 * Standalone markers (FF D0–D9, FF 01) carry no length. Everything
 * else has a 2-byte big-endian length immediately after the marker.
 */
function readJpegDimensions(b: Uint8Array): { width: number; height: number } | null {
  if (b.byteLength < 4 || b[0] !== 0xff || b[1] !== 0xd8) return null;
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let i = 2;
  const len = b.byteLength;
  while (i + 1 < len) {
    // Skip fill bytes 0xFF 0xFF…
    if (b[i] !== 0xff) return null;
    let marker = b[i + 1] ?? -1;
    while (marker === 0xff && i + 2 < len) {
      i += 1;
      marker = b[i + 1] ?? -1;
    }
    i += 2;
    if (marker < 0) return null;

    // Standalone markers — no length, move on.
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd9)) {
      continue;
    }

    if (i + 1 >= len) return null;
    const segLen = view.getUint16(i, false);
    if (segLen < 2 || i + segLen > len) return null;

    // SOFn — precision(1) height(2) width(2) …
    const isSof =
      marker >= 0xc0 &&
      marker <= 0xcf &&
      marker !== 0xc4 &&
      marker !== 0xc8 &&
      marker !== 0xcc;
    if (isSof) {
      if (i + 7 > len) return null;
      const height = view.getUint16(i + 3, false);
      const width = view.getUint16(i + 5, false);
      if (width <= 0 || height <= 0) return null;
      return { width, height };
    }

    i += segLen;
  }
  return null;
}
