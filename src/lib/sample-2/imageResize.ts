/**
 * Sample 2 — browser-side image resize helper.
 *
 * Reads a user-selected {@link File}, draws it to an offscreen canvas no
 * larger than `maxEdge` px on the long side, and returns a JPEG data
 * URL. Used by the owner product editor before persisting to the
 * IndexedDB image store. Browser-only (uses `Image` + `canvas`).
 */

export interface Sample2ResizedImage {
  dataUrl: string;
  width: number;
  height: number;
  /** Approximate size of the data URL in bytes (string length). */
  byteLength: number;
  mime: string;
}

export interface Sample2ResizeOptions {
  /** Max dimension on the long edge. Default 1024. */
  maxEdge?: number;
  /** JPEG quality 0–1. Default 0.85. */
  quality?: number;
  /** Max accepted source bytes. Default 10MB. */
  maxSourceBytes?: number;
  /**
   * When `'square'`, the source is centre-cropped to a square and scaled
   * to {@link maxEdge}×{@link maxEdge}. Used for product tiles so large
   * portrait/landscape uploads do not letterbox the hero panel.
   * Default `'contain'` preserves the fit-inside behaviour.
   */
  mode?: 'contain' | 'square';
}

/** Accepted MIME types for product photos — surfaced in the upload UI. */
export const SAMPLE2_IMAGE_ACCEPT = 'image/jpeg,image/png,image/webp';

/** Human-readable list for the "accepted formats" hint shown under the
 *  upload button. */
export const SAMPLE2_IMAGE_ACCEPT_LABEL = 'JPG, PNG, WEBP';

/** Target square edge used by the owner product editor. */
export const SAMPLE2_MAIN_IMAGE_EDGE = 1024;

/** Target square edge for thumbnail slots. */
export const SAMPLE2_THUMB_IMAGE_EDGE = 512;

export async function resizeSample2Image(
  file: File,
  options: Sample2ResizeOptions = {},
): Promise<Sample2ResizedImage> {
  const maxEdge = options.maxEdge ?? 1024;
  const quality = options.quality ?? 0.85;
  const maxSourceBytes = options.maxSourceBytes ?? 10_000_000;
  const mode = options.mode ?? 'contain';

  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose an image file.');
  }
  if (file.size > maxSourceBytes) {
    throw new Error(
      `Image is too large (${Math.round(file.size / 1_000_000)}MB). Please choose one under ${Math.round(maxSourceBytes / 1_000_000)}MB.`,
    );
  }

  const bitmap = await fileToBitmap(file);
  try {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable.');

    if (mode === 'square') {
      // Centre-crop the largest square that fits the source, then scale
      // to maxEdge×maxEdge. Oversized sources will be downsampled here;
      // under-size sources are still letterboxed to the target square.
      const srcEdge = Math.min(bitmap.width, bitmap.height);
      const sx = Math.round((bitmap.width - srcEdge) / 2);
      const sy = Math.round((bitmap.height - srcEdge) / 2);
      canvas.width = maxEdge;
      canvas.height = maxEdge;
      ctx.drawImage(
        bitmap,
        sx,
        sy,
        srcEdge,
        srcEdge,
        0,
        0,
        maxEdge,
        maxEdge,
      );
    } else {
      const { width, height } = fitInto(bitmap.width, bitmap.height, maxEdge);
      canvas.width = width;
      canvas.height = height;
      ctx.drawImage(bitmap, 0, 0, width, height);
    }

    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    return {
      dataUrl,
      width: canvas.width,
      height: canvas.height,
      byteLength: dataUrl.length,
      mime: 'image/jpeg',
    };
  } finally {
    if ('close' in bitmap && typeof bitmap.close === 'function') bitmap.close();
  }
}

function fitInto(
  srcW: number,
  srcH: number,
  maxEdge: number,
): { width: number; height: number } {
  if (srcW <= maxEdge && srcH <= maxEdge) {
    return { width: srcW, height: srcH };
  }
  if (srcW >= srcH) {
    return { width: maxEdge, height: Math.round((srcH / srcW) * maxEdge) };
  }
  return { width: Math.round((srcW / srcH) * maxEdge), height: maxEdge };
}

async function fileToBitmap(file: File): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(file);
    } catch {
      /* fall through to the <img> path */
    }
  }
  return await loadImageElement(file);
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not decode image.'));
    };
    img.src = url;
  });
}
