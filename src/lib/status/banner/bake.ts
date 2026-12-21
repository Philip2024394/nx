/**
 * NEX Banner Studio — bake pipeline.
 *
 * Rasterises a `MasterCanvas` scene into a JPEG blob + data URL at the
 * output dimensions for any format. No new deps — uses the standard
 * HTMLCanvasElement 2D API, same as `src/lib/status/compose.ts`.
 *
 * Positions on layers are 0..1 in the master's "logical" space. During
 * bake we project onto the target canvas's pixel space. A layer rotated
 * by θ rotates around its own centre.
 *
 * Image refs are resolved via `loadImage` (already shared with compose).
 * Frame refs resolve against the in-repo `FRAME_REGISTRY`.
 */

import {
  COMPOSE_QUALITY,
  cssFilter,
  loadImage,
} from '@/lib/status/compose';
import { frameById } from '@/lib/status/frames';
import type {
  Background,
  FormatKey,
  Layer,
  MasterCanvas,
  EmbeddedImageRef,
} from './project';
import { FORMAT_BAKE_DIMS } from './project';

export type BakeResult = {
  blob: Blob;
  dataUrl: string;
  width: number;
  height: number;
  format: FormatKey;
  byteSize: number;
};

/**
 * Watermark policy (owner-sealed 2026-12-21):
 *   • Free tier → `asknexapp.com` baked bottom-right on every output.
 *   • Paid tier (£4.99/month, Phase 4C) → watermark omitted.
 * Callers pass `watermark: true` (default) until Phase 4C ships
 * entitlement checking; `watermark: false` is reserved for that path.
 */
export const WATERMARK_TEXT = 'asknexapp.com';

/**
 * Resolve an EmbeddedImageRef to an HTMLImageElement.
 * Returns null if the ref is an objectUrl that has been revoked or if
 * a frame id cannot be resolved.
 */
async function resolveImage(ref: EmbeddedImageRef): Promise<HTMLImageElement | null> {
  try {
    if (ref.kind === 'dataUrl')  return await loadImage(ref.value);
    if (ref.kind === 'objectUrl') return await loadImage(ref.value);
    if (ref.kind === 'frame') {
      const f = frameById(ref.frameId);
      if (!f) return null;
      return await loadImage(f.assetUrl);
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Bake one scene (master + overrides pre-applied) into an output JPEG.
 */
export async function bakeBanner(
  scene: MasterCanvas,
  format: FormatKey,
  opts?: { mime?: 'image/jpeg' | 'image/png'; quality?: number; watermark?: boolean }
): Promise<BakeResult> {
  const dims = FORMAT_BAKE_DIMS[format];
  const canvas = document.createElement('canvas');
  canvas.width = dims.w;
  canvas.height = dims.h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas_2d_unavailable');

  // Background fill — always paint, even for image backgrounds, so any
  // transparent gaps show opaque.
  if (scene.background.kind === 'color') {
    ctx.fillStyle = scene.background.value;
    ctx.fillRect(0, 0, dims.w, dims.h);
  } else {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, dims.w, dims.h);
  }

  if (scene.background.kind === 'image' || scene.background.kind === 'frame') {
    const ref: EmbeddedImageRef = scene.background.kind === 'frame'
      ? { kind: 'frame', frameId: scene.background.frameId }
      : scene.background.src;
    const img = await resolveImage(ref);
    if (img) {
      ctx.save();
      if (scene.background.kind === 'image') {
        ctx.filter = cssFilter(scene.background.filter);
      }
      // Crop (if any) → cover target dims.
      const crop = scene.background.kind === 'image' ? scene.background.crop : { x: 0, y: 0, w: 1, h: 1 };
      const sx = crop.x * img.naturalWidth;
      const sy = crop.y * img.naturalHeight;
      const sw = crop.w * img.naturalWidth;
      const sh = crop.h * img.naturalHeight;
      // Cover-fit: scale crop region to cover entire target canvas.
      const scale = Math.max(dims.w / sw, dims.h / sh);
      const dw = sw * scale;
      const dh = sh * scale;
      const dx = (dims.w - dw) / 2;
      const dy = (dims.h - dh) / 2;
      ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
      ctx.restore();
    }
  }

  // Layers in master-space project onto the target canvas directly.
  // Each layer's 0..1 box multiplies by dims.
  for (const layer of scene.layers) {
    if (!layer.visible) continue;
    await drawLayer(ctx, layer, dims.w, dims.h);
  }

  // Watermark pass. Drawn last so no layer obscures it. Default ON for
  // free-tier parity; Phase 4C (Stripe entitlement) toggles this off for
  // paid subscribers.
  const watermark = opts?.watermark ?? true;
  if (watermark) drawWatermark(ctx, dims.w, dims.h);

  const mime = opts?.mime ?? 'image/jpeg';
  const q = opts?.quality ?? COMPOSE_QUALITY;
  const dataUrl = canvas.toDataURL(mime, q);
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('canvas_toblob_null'))),
      mime,
      q
    );
  });
  return {
    blob,
    dataUrl,
    width: dims.w,
    height: dims.h,
    format,
    byteSize: blob.size,
  };
}

async function drawLayer(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  w: number,
  h: number
): Promise<void> {
  const bx = layer.box.x * w;
  const by = layer.box.y * h;
  const bw = layer.box.w * w;
  const bh = layer.box.h * h;
  const cx = bx + bw / 2;
  const cy = by + bh / 2;

  ctx.save();
  ctx.globalAlpha = layer.opacity;
  ctx.translate(cx, cy);
  ctx.rotate((layer.rotationDeg * Math.PI) / 180);
  ctx.translate(-cx, -cy);

  if (layer.kind === 'image') {
    const img = await resolveImage(layer.src);
    if (img) {
      ctx.save();
      ctx.filter = cssFilter(layer.filter);
      const sx = layer.crop.x * img.naturalWidth;
      const sy = layer.crop.y * img.naturalHeight;
      const sw = layer.crop.w * img.naturalWidth;
      const sh = layer.crop.h * img.naturalHeight;
      ctx.drawImage(img, sx, sy, sw, sh, bx, by, bw, bh);
      ctx.restore();
    }
  } else if (layer.kind === 'text' || layer.kind === 'price') {
    // Scale fontSize relative to master-width → target-width so text
    // that was 72px on 1920 master looks right on 1080 output.
    const scaleFactor = w / 1920;
    const fontSize = layer.fontSizePx * scaleFactor;
    if (layer.backgroundColor) {
      ctx.fillStyle = layer.backgroundColor;
      ctx.fillRect(bx, by, bw, bh);
    }
    ctx.fillStyle = layer.color;
    ctx.font = `${layer.fontWeight} ${fontSize}px ${layer.fontFamily}`;
    ctx.textBaseline = 'middle';
    ctx.textAlign =
      layer.alignment === 'left'   ? 'left' :
      layer.alignment === 'right'  ? 'right' :
                                     'center';
    const anchorX =
      layer.alignment === 'left'   ? bx :
      layer.alignment === 'right'  ? bx + bw :
                                     bx + bw / 2;
    // Multi-line support: split on \n and distribute by lineHeight.
    const lines = layer.text.split('\n');
    const totalH = lines.length * fontSize * layer.lineHeight;
    const startY = by + bh / 2 - totalH / 2 + (fontSize * layer.lineHeight) / 2;
    lines.forEach((line, i) => {
      ctx.fillText(line, anchorX, startY + i * fontSize * layer.lineHeight);
    });
  } else if (layer.kind === 'shape') {
    ctx.save();
    if (layer.fill) ctx.fillStyle = layer.fill;
    if (layer.stroke) {
      ctx.strokeStyle = layer.stroke;
      ctx.lineWidth = Math.max(1, layer.strokeWidth * (w / 1920));
    }
    if (layer.shape === 'rect') {
      if (layer.fill)   ctx.fillRect(bx, by, bw, bh);
      if (layer.stroke) ctx.strokeRect(bx, by, bw, bh);
    } else if (layer.shape === 'rounded') {
      const r = Math.min(bw / 2, bh / 2, layer.cornerRadius * (w / 1920));
      roundedRectPath(ctx, bx, by, bw, bh, r);
      if (layer.fill)   ctx.fill();
      if (layer.stroke) ctx.stroke();
    } else if (layer.shape === 'circle') {
      ctx.beginPath();
      ctx.ellipse(bx + bw / 2, by + bh / 2, bw / 2, bh / 2, 0, 0, Math.PI * 2);
      if (layer.fill)   ctx.fill();
      if (layer.stroke) ctx.stroke();
    } else if (layer.shape === 'line') {
      ctx.beginPath();
      ctx.moveTo(bx, by + bh / 2);
      ctx.lineTo(bx + bw, by + bh / 2);
      ctx.lineWidth = Math.max(2, (layer.strokeWidth || bh) * (w / 1920));
      ctx.strokeStyle = layer.stroke ?? layer.fill ?? '#ffffff';
      ctx.stroke();
    } else if (layer.shape === 'triangle') {
      ctx.beginPath();
      ctx.moveTo(bx + bw / 2, by);
      ctx.lineTo(bx + bw, by + bh);
      ctx.lineTo(bx, by + bh);
      ctx.closePath();
      if (layer.fill)   ctx.fill();
      if (layer.stroke) ctx.stroke();
    }
    ctx.restore();
  }

  ctx.restore();
}

/**
 * Draw the free-tier `asknexapp.com` watermark bottom-right.
 * Size scales with output height so it reads the same on 628px and
 * 1920px bakes. A 1px black shadow keeps the text legible on both
 * light and dark backgrounds without a solid pill.
 */
function drawWatermark(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const fontPx = Math.max(12, Math.round(h * 0.025));
  const padX = Math.round(w * 0.02);
  const padY = Math.round(h * 0.02);
  ctx.save();
  ctx.font = `600 ${fontPx}px system-ui, -apple-system, Segoe UI, Roboto, sans-serif`;
  ctx.textBaseline = 'bottom';
  ctx.textAlign = 'right';
  // Soft shadow for legibility over any background.
  ctx.shadowColor = 'rgba(0,0,0,0.65)';
  ctx.shadowBlur = Math.max(1, Math.round(fontPx * 0.08));
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 1;
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.fillText(WATERMARK_TEXT, w - padX, h - padY);
  ctx.restore();
}

function roundedRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/**
 * Helper used by publish/download paths: given a dataUrl, trigger a
 * browser download. Honest: this never claims a share happened.
 */
export function downloadDataUrl(dataUrl: string, filename: string): void {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}
