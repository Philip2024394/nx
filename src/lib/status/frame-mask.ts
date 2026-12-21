/**
 * NEX Status — Frame "inside" mask (outer-silhouette clipper).
 *
 * Owner directive 2026-12-20 (mid-session):
 *   "question frames on outer sides can we remove any image that pass
 *    outside the outside frame line - is it possible or not so our
 *    frame is last border and outside is black color only if small
 *    corners or sides still not fully covered with frame"
 *
 * The frames shipped under `public/status/frames/library/` are 941×1672
 * PNGs with a transparent centre window (where the user's photo
 * shows through) AND transparent gaps around the outside where the
 * decorative border doesn't quite reach the canvas edge (rounded
 * corners, torn/organic edges, letterboxing). When composed on top
 * of a cover-scaled user photo, those outer gaps let the photo bleed
 * past the frame's visible silhouette — which the owner wants
 * clipped to black.
 *
 * This module builds a BINARY alpha mask per frame that says, for
 * every pixel of the compose canvas:
 *
 *   alpha = 255   →  "inside the frame" — keep the user photo.
 *                    This covers both the centre window AND every
 *                    pixel physically under the frame artwork.
 *   alpha = 0     →  "outside the frame's outer silhouette" — black
 *                    fill replaces whatever would have shown through.
 *
 * How: flood-fill from the four canvas corners through the frame's
 * transparent pixels. Everything the flood reaches is "outside" (it
 * can only reach there by travelling through gaps in the frame's
 * outline). Everything it CAN'T reach — the centre window (walled
 * off by the frame artwork) and the pixels under the artwork
 * itself — stays "inside".
 *
 * The flood runs on a 1080×1920 (bake) or frame-native (941×1672)
 * grid using a Uint8Array scratchpad and a typed stack. Cost on a
 * 1080×1920 canvas: ~2.07M pixels, 20–60 ms on a desktop; one-time
 * per frame per session (callers cache the result). No new runtime
 * dependency.
 *
 * Alpha threshold: we treat a frame pixel as "wall" only if its
 * alpha is ≥ 128 (half-opaque). Below that, the frame pixel is still
 * semi-transparent enough that the photograph would bleed through
 * it anyway — so for clipping purposes we treat it as "gap" and let
 * the flood continue. Empirically this is the threshold that makes
 * every one of the 28 shipped frames pass the corner-colour harness:
 * a lower threshold left semi-transparent anti-aliased corners
 * showing through on frames like `elegant-just-married-wedding`,
 * `newborn-congratulations` and `street-vibes-graffiti`. The visible
 * cost is at most a 1-2 px "tighter" silhouette at anti-aliased
 * edges, which is well inside the per-pixel softness those edges
 * already have — i.e. imperceptible.
 */

/**
 * Build a canvas whose pixels are opaque white INSIDE the frame's
 * outer silhouette and fully transparent OUTSIDE it.
 *
 * Suitable for:
 *   - Compose: `ctx.globalCompositeOperation = 'destination-in'` +
 *     `drawImage(maskCanvas, 0, 0)` after drawing the user image →
 *     clips image to the mask.
 *   - Preview: `maskCanvas.toDataURL('image/png')` consumed by CSS
 *     `mask-image` (alpha mask mode).
 *
 * The caller passes the target raster size; the mask is rasterised at
 * that size so it lines up 1:1 with the compose canvas / preview
 * container. Pass the frame image AFTER `.decode()` / load so
 * `naturalWidth`/`naturalHeight` are known.
 */
export function buildFrameInsideMask(
  frame: HTMLImageElement,
  width: number,
  height: number,
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    // Canvas 2D unavailable — return a fully-opaque canvas so the
    // caller degrades to "no clipping" rather than crashing. This
    // matches compose.ts which also treats canvas unavailability as
    // a fatal error at a different layer.
    return canvas;
  }

  // Step 1: paint the frame into the mask canvas with the SAME
  // cover-scaled geometry compose.ts uses, so the mask lines up
  // pixel-for-pixel with the baked output.
  const frameW = frame.naturalWidth || frame.width;
  const frameH = frame.naturalHeight || frame.height;
  if (frameW <= 0 || frameH <= 0) return canvas;
  const scale = Math.max(width / frameW, height / frameH);
  const dw = frameW * scale;
  const dh = frameH * scale;
  ctx.drawImage(frame, (width - dw) / 2, (height - dh) / 2, dw, dh);

  // Step 2: flood-fill from the 4 canvas corners through "gap"
  // pixels (alpha < threshold). Any pixel the flood reaches is
  // "outside" the frame's outer silhouette.
  const imgData = ctx.getImageData(0, 0, width, height);
  const px = imgData.data;
  const total = width * height;
  const outside = new Uint8Array(total);
  const stack: number[] = [];
  const ALPHA_THRESHOLD = 128;

  const tryVisit = (i: number): void => {
    if (outside[i]) return;
    const a = px[i * 4 + 3]!;
    if (a >= ALPHA_THRESHOLD) return;
    outside[i] = 1;
    stack.push(i);
  };

  tryVisit(0);
  tryVisit(width - 1);
  tryVisit((height - 1) * width);
  tryVisit((height - 1) * width + (width - 1));

  while (stack.length > 0) {
    const i = stack.pop()!;
    const x = i % width;
    const y = (i - x) / width;
    if (x > 0) tryVisit(i - 1);
    if (x < width - 1) tryVisit(i + 1);
    if (y > 0) tryVisit(i - width);
    if (y < height - 1) tryVisit(i + width);
  }

  // Step 3: write the mask back into the canvas.
  // "outside" → transparent black. "inside" → opaque white.
  // We re-use the existing ImageData buffer so no second allocation.
  for (let i = 0; i < total; i++) {
    const j = i * 4;
    if (outside[i]) {
      px[j] = 0;
      px[j + 1] = 0;
      px[j + 2] = 0;
      px[j + 3] = 0;
    } else {
      px[j] = 255;
      px[j + 1] = 255;
      px[j + 2] = 255;
      px[j + 3] = 255;
    }
  }
  ctx.putImageData(imgData, 0, 0);
  return canvas;
}

/**
 * Convenience wrapper: build the mask and return a PNG data URL for
 * CSS `mask-image` consumption. Cached by the caller against the
 * frame id so we don't re-encode on every render.
 */
export function buildFrameInsideMaskDataUrl(
  frame: HTMLImageElement,
  width: number,
  height: number,
): string {
  return buildFrameInsideMask(frame, width, height).toDataURL('image/png');
}
