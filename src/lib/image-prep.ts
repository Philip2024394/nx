/**
 * Client-side product-image preparation. Converts a user-chosen File
 * into a bounded WebP data URL suitable for pushing straight into the
 * JSON store.
 *
 * Why not upload to blob storage: we deliberately mirror the avatar
 * strategy — one storage layer (store.json), one data path, one
 * backup. A listing's images stay small (≤ ~400 KB each) because we
 * resize + compress before sending.
 *
 * This is shared between the new-listing and edit flows.
 */

export interface PreparedImage {
  /** data:image/(webp|jpeg);base64,... — ready to POST. */
  dataUrl: string;
  /** Raw byte length of the base64 payload, for UI guard-rails. */
  bytes: number;
}

const MAX_EDGE = 1200;
const WEBP_Q = 0.82;
const JPEG_Q = 0.85;

/** Resize `file` so its long edge ≤ MAX_EDGE, encode as WebP/JPEG. */
export async function prepareProductImage(file: File): Promise<PreparedImage> {
  const img = await loadImage(file);
  const { width, height } = fit(img.naturalWidth, img.naturalHeight, MAX_EDGE);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('no_canvas_ctx');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, width, height);

  let out = canvas.toDataURL('image/webp', WEBP_Q);
  if (!out.startsWith('data:image/webp')) {
    out = canvas.toDataURL('image/jpeg', JPEG_Q);
  }
  return { dataUrl: out, bytes: out.length };
}

function fit(w: number, h: number, max: number): { width: number; height: number } {
  if (w <= max && h <= max) return { width: w, height: h };
  const ratio = w / h;
  return ratio > 1
    ? { width: max, height: Math.round(max / ratio) }
    : { width: Math.round(max * ratio), height: max };
}

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('read_error'));
    reader.onload = () => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('decode_error'));
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}
