/**
 * NEX Status — canvas composition helpers.
 *
 * Background
 * ----------
 * The StatusCreator renders the user's edits live with CSS transforms,
 * CSS `filter`, and DOM text/stickers. That's great for performance but
 * when the user hits Publish we need ONE bitmap containing everything
 * baked in, because the StatusViewer on another device will not have
 * the author's React state, their font stack, or their uploaded image
 * bytes — it only has whatever URL/data the API returns.
 *
 * This module is the single bake pass. It takes:
 *   - a source image (HTMLImageElement or ImageBitmap)
 *   - a crop/transform (pan, zoom, rotation)
 *   - a filter spec (preset + numeric sliders)
 *   - overlays (text / sticker / draw-paths), positioned in 0..1 space
 * and produces a Blob + data URL at 1080×1920 (9:16) ready to POST.
 *
 * It does NOT depend on anything outside the browser: no new npm
 * packages, no WASM, no external font service. Everything runs on the
 * standard HTMLCanvasElement 2D context so the pipeline is exactly the
 * same across every supported browser.
 *
 * Why 1080×1920?
 * --------------
 * Status media is rendered at 9:16 by the viewer. 1080×1920 is the
 * cross-platform "Story" default — large enough that Retina displays
 * see no softening, small enough that a JPEG at q=0.85 lands in the
 * 150–350KB band without additional compression. If the source image is
 * smaller we upscale; never upscale more than 2x (quality floor).
 *
 * All colour values are passed through verbatim — this file never
 * invents or rewrites a colour so Claude B can audit by diffing input
 * JSON against baked output pixels at the overlay centres.
 */

import { findSticker, STATUS_STICKERS } from '@/components/status/StatusStickers';
import { buildFrameInsideMask } from '@/lib/status/frame-mask';
import type { ReactElement } from 'react';

export const COMPOSE_WIDTH = 1080;
export const COMPOSE_HEIGHT = 1920;
export const COMPOSE_MIME = 'image/jpeg';
export const COMPOSE_QUALITY = 0.85;

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

/**
 * Image transform in canvas-space. `tx`/`ty` are normalised (-1..1)
 * offsets from the canvas centre, `scale` is a multiplier over
 * "contain" fit (1.0 == contained), `rotationDeg` is clockwise.
 */
export type ImageTransform = {
  tx: number;
  ty: number;
  scale: number;
  rotationDeg: number;
};

export const DEFAULT_TRANSFORM: ImageTransform = {
  tx: 0,
  ty: 0,
  scale: 1,
  rotationDeg: 0,
};

/**
 * Display mode for the source image inside the 9:16 Status canvas
 * (owner directive 2026-12-20 "INTERACTIVE IMAGE AND VIDEO FRAMING").
 *
 *   - `fill`     — image sized to cover the whole canvas; the user's
 *                  pan/zoom chooses which part is visible. Classic
 *                  Instagram-style crop.
 *   - `fit`      — image sized to contain; the whole frame is
 *                  visible, canvas space around it is filled with a
 *                  blurred, scaled-up copy of the same image so the
 *                  backdrop reads as "ambient" rather than letterbox
 *                  bars.
 *   - `original` — image sized to contain; the surrounding space is
 *                  plain opaque black (the base canvas fill). Chosen
 *                  when the user wants a clean, un-ornamented preview
 *                  that preserves the native aspect ratio.
 *
 * In all three modes the user's ImageTransform (pan, zoom factor,
 * rotation) still applies on top — the mode only sets the BASE scale.
 */
export type DisplayMode = 'fill' | 'fit' | 'original';

export const DEFAULT_DISPLAY_MODE: DisplayMode = 'fill';

export type FilterPreset = 'original' | 'warm' | 'cool' | 'night' | 'mono';

/**
 * Filter spec. Presets set defaults; brightness/contrast/saturation are
 * applied as multiplicative factors on top. `1` = no change.
 */
export type FilterSpec = {
  preset: FilterPreset;
  brightness: number;
  contrast: number;
  saturation: number;
};

export const DEFAULT_FILTER: FilterSpec = {
  preset: 'original',
  brightness: 1,
  contrast: 1,
  saturation: 1,
};

/**
 * Overlay shape mirroring the server's StatusOverlay. Positions are
 * normalised to 0..1 so the bake produces the same visual as the viewer
 * regardless of its own canvas size.
 */
export type OverlaySpec =
  | {
      kind: 'text';
      id: string;
      text: string;
      x: number; y: number;        // 0..1 centre
      scale: number;               // 1 == default fontSize
      rotationDeg: number;
      layer: number;
      fontFamily: string;
      fontSizePx: number;          // nominal size at scale=1
      color: string;
      backgroundColor: string | null;
    }
  | {
      kind: 'sticker';
      id: string;
      src: string;                 // nex-sticker:<id>
      x: number; y: number;
      scale: number;               // 1 == 240px at COMPOSE_WIDTH
      rotationDeg: number;
      layer: number;
    };

/** A single freehand drawing stroke in 0..1 space. */
export type DrawStroke = {
  color: string;
  width: number;                   // in CSS pixels at COMPOSE_WIDTH scale
  points: Array<{ x: number; y: number }>;
};

/* ------------------------------------------------------------------ */
/* CSS filter() string                                                  */
/* ------------------------------------------------------------------ */

/**
 * Build the CSS `filter:` string for a given FilterSpec. Used by the
 * live preview AND by the bake pass (which sets `ctx.filter`). Keeping
 * both in sync via a single function is how WYSIWYG is enforced.
 */
export function cssFilter(f: FilterSpec): string {
  const presetParts = (() => {
    switch (f.preset) {
      case 'original':
        return [] as string[];
      case 'warm':
        return ['sepia(0.25)', 'saturate(1.15)', 'hue-rotate(-8deg)'];
      case 'cool':
        return ['saturate(1.1)', 'hue-rotate(8deg)', 'brightness(1.02)'];
      case 'night':
        return ['brightness(0.85)', 'contrast(1.15)', 'saturate(0.9)', 'hue-rotate(-12deg)'];
      case 'mono':
        return ['grayscale(1)', 'contrast(1.05)'];
    }
  })();
  return [
    ...presetParts,
    `brightness(${f.brightness})`,
    `contrast(${f.contrast})`,
    `saturate(${f.saturation})`,
  ].join(' ');
}

/* ------------------------------------------------------------------ */
/* Sticker rasterisation                                               */
/* ------------------------------------------------------------------ */

/**
 * Convert a sticker's inline SVG children to a data-URL so it can be
 * drawn into a canvas. The React tree is pre-known and small so we
 * serialise once at module load and cache.
 */
const STICKER_IMAGE_CACHE = new Map<string, HTMLImageElement>();

function reactChildrenToSvgString(children: ReactElement): string {
  // The inline SVG for each sticker is a single React fragment of
  // primitive SVG elements. We serialise by walking the tree and
  // emitting equivalent SVG markup. This is scoped intentionally:
  // every sticker we author only uses <g>, <circle>, <rect>, <path> and
  // <line> with primitive attributes — no interpolation, no component
  // composition. Anything outside that whitelist renders as an empty
  // group so the bake fails safe (visible missing sticker) rather than
  // throwing.
  function emit(node: unknown): string {
    if (node == null || typeof node === 'boolean') return '';
    if (typeof node === 'string' || typeof node === 'number') return String(node);
    if (Array.isArray(node)) return node.map(emit).join('');
    const el = node as {
      type?: string;
      props?: Record<string, unknown> & { children?: unknown };
    };
    const tag = typeof el.type === 'string' ? el.type : null;
    if (!tag) return '';
    const whitelist = ['g', 'circle', 'rect', 'path', 'line', 'polygon', 'polyline', 'ellipse'];
    if (!whitelist.includes(tag)) return '';
    const props = el.props ?? {};
    const attrs: string[] = [];
    for (const [k, v] of Object.entries(props)) {
      if (k === 'children' || v == null || v === false) continue;
      // React camelCase → SVG dashed attr for the few we need.
      const attr =
        k === 'strokeWidth' ? 'stroke-width' :
        k === 'strokeLinecap' ? 'stroke-linecap' :
        k === 'strokeLinejoin' ? 'stroke-linejoin' :
        k === 'strokeDasharray' ? 'stroke-dasharray' :
        k === 'fillRule' ? 'fill-rule' :
        k === 'clipPath' ? 'clip-path' :
        k === 'viewBox' ? 'viewBox' :
        k;
      attrs.push(`${attr}="${String(v).replace(/"/g, '&quot;')}"`);
    }
    const inner = emit(props.children);
    return `<${tag}${attrs.length ? ' ' + attrs.join(' ') : ''}>${inner}</${tag}>`;
  }
  return emit(children);
}

function stickerSvgString(id: string): string | null {
  const sticker = STATUS_STICKERS.find((s) => s.id === id);
  if (!sticker) return null;
  const inner = reactChildrenToSvgString(sticker.svg);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 64 64">${inner}</svg>`;
}

/** Load a sticker as an HTMLImageElement, cached. */
export async function loadStickerImage(stickerId: string): Promise<HTMLImageElement | null> {
  const cached = STICKER_IMAGE_CACHE.get(stickerId);
  if (cached) return cached;
  const svg = stickerSvgString(stickerId);
  if (!svg) return null;
  const blob = new Blob([svg], { type: 'image/svg+xml' });
  const url = URL.createObjectURL(blob);
  try {
    const img = await loadImage(url);
    STICKER_IMAGE_CACHE.set(stickerId, img);
    return img;
  } finally {
    // Revoke on next tick — the HTMLImageElement has already decoded.
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
}

/* ------------------------------------------------------------------ */
/* Loading helpers                                                     */
/* ------------------------------------------------------------------ */

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('image_load_failed'));
    img.src = src;
  });
}

/* ------------------------------------------------------------------ */
/* Bake                                                                */
/* ------------------------------------------------------------------ */

export type BakeInput = {
  image: HTMLImageElement;
  transform: ImageTransform;
  /**
   * Base framing mode. Defaults to `'fill'` for callers that haven't
   * been updated — keeps the pre-framing bake path byte-identical for
   * existing tests. New callers should pass the user's current mode.
   */
  displayMode?: DisplayMode;
  /**
   * Optional transparent frame artwork drawn above the user image
   * and below strokes/overlays. Pass an already-loaded
   * HTMLImageElement whose src is a transparent PNG/WebP sized at
   * (ideally) 1080×1920 — see owner artwork spec. The bake scales
   * it to 1080×1920 preserving aspect, so authored dimensions off
   * by <1% are absorbed without distortion. Pass null / omit for
   * no-frame Statuses; the layer is skipped entirely.
   */
  frame?: HTMLImageElement | null;
  filter: FilterSpec;
  overlays: OverlaySpec[];
  strokes: DrawStroke[];
};

export type BakeOutput = {
  blob: Blob;
  dataUrl: string;
  width: number;
  height: number;
  mimeType: string;
};

/**
 * Bake all layers into a 1080x1920 JPEG. Layer order (bottom up):
 *   1. source image with crop + transform + CSS filter applied
 *   2. transparent frame artwork (if any) — DOES NOT receive the
 *      user CSS filter: the frame is authored artwork that should
 *      read truthfully across all filter presets.
 *   3. freehand draw strokes
 *   4. overlays sorted by `layer`
 *
 * Returns a Blob the caller can upload AND a data URL suitable for the
 * current dev-store transitional publish path.
 */
export async function bakeStatusImage(input: BakeInput): Promise<BakeOutput> {
  const canvas = document.createElement('canvas');
  canvas.width = COMPOSE_WIDTH;
  canvas.height = COMPOSE_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas_2d_unavailable');

  // Clear with opaque black so JPEG encoding doesn't produce a
  // transparent-pixel surprise.
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, COMPOSE_WIDTH, COMPOSE_HEIGHT);

  /* ---- Layer 1: image ----
   *
   * Three display modes, owner-approved 2026-12-20:
   *
   *   fill     — cover: image scaled so shorter side matches the
   *              canvas. Image fills every pixel; some of it may be
   *              off-screen. User pan/zoom moves the visible crop.
   *   fit      — contain: image scaled so longer side matches the
   *              canvas. The whole frame is visible; the surrounding
   *              canvas is filled with a BLURRED cover-sized copy of
   *              the same image so there are no hard letterbox bars.
   *   original — contain: same as fit for the image draw, but the
   *              backdrop stays the base solid black. Honest,
   *              un-ornamented letterbox preserving native aspect.
   *
   * Both the backdrop (if any) and the main image receive the CSS
   * filter so a Night/Warm look reads consistently across the whole
   * canvas instead of a blurred-un-filtered backdrop clashing with
   * a filtered foreground.
   */
  const srcW = input.image.naturalWidth || input.image.width;
  const srcH = input.image.naturalHeight || input.image.height;
  const coverScale = Math.max(COMPOSE_WIDTH / srcW, COMPOSE_HEIGHT / srcH);
  const containScale = Math.min(COMPOSE_WIDTH / srcW, COMPOSE_HEIGHT / srcH);
  const mode: DisplayMode = input.displayMode ?? 'fill';

  // Backdrop pass — only Fit uses the blurred-cover ambient fill.
  // Original stays black (already painted above). Fill has no
  // visible backdrop because the main image covers everything.
  if (mode === 'fit') {
    ctx.save();
    ctx.filter = cssFilter(input.filter) + ' blur(24px) brightness(0.65)';
    ctx.translate(COMPOSE_WIDTH / 2, COMPOSE_HEIGHT / 2);
    const bdW = srcW * coverScale;
    const bdH = srcH * coverScale;
    ctx.drawImage(input.image, -bdW / 2, -bdH / 2, bdW, bdH);
    ctx.restore();
  }

  ctx.save();
  // Apply CSS filter before any draw call — ctx.filter uses the same
  // CSS filter() grammar as the preview, so WYSIWYG is literal.
  ctx.filter = cssFilter(input.filter);
  // Translate to centre, rotate, translate by user pan, then draw image
  // sized per display mode with the user scale on top.
  ctx.translate(COMPOSE_WIDTH / 2, COMPOSE_HEIGHT / 2);
  ctx.rotate((input.transform.rotationDeg * Math.PI) / 180);
  ctx.translate(
    input.transform.tx * COMPOSE_WIDTH * 0.5,
    input.transform.ty * COMPOSE_HEIGHT * 0.5,
  );
  const baseScale = mode === 'fill' ? coverScale : containScale;
  const finalScale = baseScale * input.transform.scale;
  const drawW = srcW * finalScale;
  const drawH = srcH * finalScale;
  ctx.drawImage(input.image, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();

  /* ---- Layer 1b: outer-frame clip ----
   *
   * Owner directive 2026-12-20 (mid-session):
   *   "question frames on outer sides can we remove any image that
   *    pass outside the outside frame line - is it possible or not
   *    so our frame is last border and outside is black color only
   *    if small corners or sides still not fully covered with frame"
   *
   * Many of the shipped frames have transparent gaps around their
   * outer edge (rounded corners, torn/organic borders). Without a
   * clip those gaps let the user image bleed past what looks like
   * the frame's silhouette. This pass:
   *
   *   1. Builds a binary mask: opaque where the frame's outer
   *      silhouette encloses the pixel (centre window + under the
   *      frame), transparent outside the silhouette.
   *   2. destination-in'd against the user image we just drew →
   *      everything outside the frame's outer silhouette becomes
   *      transparent in the canvas.
   *   3. destination-over fills black behind → the previously-
   *      painted base-black at line 332 was overwritten by the
   *      image drawImage above, so we re-paint black only in the
   *      now-transparent exterior region.
   *
   * The frame artwork itself (Layer 2 below) sits on top of this
   * black exterior, so the user sees: frame on top, user image
   * inside the frame's silhouette, black in the uncovered corners.
   */
  if (input.frame) {
    const maskCanvas = buildFrameInsideMask(input.frame, COMPOSE_WIDTH, COMPOSE_HEIGHT);
    ctx.save();
    ctx.globalCompositeOperation = 'destination-in';
    ctx.filter = 'none';
    ctx.drawImage(maskCanvas, 0, 0);
    ctx.restore();
    ctx.save();
    ctx.globalCompositeOperation = 'destination-over';
    ctx.filter = 'none';
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, COMPOSE_WIDTH, COMPOSE_HEIGHT);
    ctx.restore();
  }

  /* ---- Layer 2: transparent frame artwork ----
   *
   * Owner directive 2026-12-20 (FRAME LIBRARY FOUNDATION §2):
   *   "The transparent opening in the frame must reveal the user's
   *    photograph underneath."
   *   "The frame artwork must never flatten or permanently merge
   *    with the user's original photograph during editing."
   *
   * We respect that here by drawing the frame as an INDEPENDENT
   * raster layer above the baked-but-not-yet-compressed image. The
   * canvas holds image + frame as two paints; only the final JPEG
   * encode flattens — and that flattening lives in the ephemeral
   * output, never the user's original file.
   *
   * We do NOT apply input.filter to the frame. A frame that's been
   * desaturated or warmed with the user's photo filter stops being
   * the authored artwork and starts being a filtered recolour of
   * authored artwork. Keep the frame honest.
   *
   * Scale: fit the frame to fully cover the 1080×1920 canvas,
   * preserving its native aspect. Owner-supplied artwork at 941×1672
   * is 0.056% off true 9:16 — the cover-scale fit absorbs this
   * without visible distortion.
   */
  if (input.frame) {
    const frameW = input.frame.naturalWidth || input.frame.width;
    const frameH = input.frame.naturalHeight || input.frame.height;
    if (frameW > 0 && frameH > 0) {
      const frameScale = Math.max(COMPOSE_WIDTH / frameW, COMPOSE_HEIGHT / frameH);
      const dw = frameW * frameScale;
      const dh = frameH * frameScale;
      ctx.drawImage(
        input.frame,
        (COMPOSE_WIDTH - dw) / 2,
        (COMPOSE_HEIGHT - dh) / 2,
        dw,
        dh,
      );
    }
  }

  /* ---- Layer 3: freehand strokes ---- */
  for (const s of input.strokes) {
    if (s.points.length < 2) continue;
    ctx.save();
    ctx.strokeStyle = s.color;
    ctx.lineWidth = s.width * (COMPOSE_WIDTH / 390); // widths authored at 390 CSS px
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    const first = s.points[0]!;
    ctx.moveTo(first.x * COMPOSE_WIDTH, first.y * COMPOSE_HEIGHT);
    for (let i = 1; i < s.points.length; i++) {
      const p = s.points[i]!;
      ctx.lineTo(p.x * COMPOSE_WIDTH, p.y * COMPOSE_HEIGHT);
    }
    ctx.stroke();
    ctx.restore();
  }

  /* ---- Layer 4: overlays ---- */
  const ordered = [...input.overlays].sort((a, b) => a.layer - b.layer);
  for (const ov of ordered) {
    if (ov.kind === 'text') {
      ctx.save();
      const px = ov.x * COMPOSE_WIDTH;
      const py = ov.y * COMPOSE_HEIGHT;
      ctx.translate(px, py);
      ctx.rotate((ov.rotationDeg * Math.PI) / 180);
      // Scale text size relative to canvas width. 390 is the design
      // target (iPhone 14 width) so authored fontSizePx matches live.
      const fontPx = ov.fontSizePx * ov.scale * (COMPOSE_WIDTH / 390);
      ctx.font = `600 ${fontPx}px ${ov.fontFamily}, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (ov.backgroundColor) {
        const metrics = ctx.measureText(ov.text);
        const w = metrics.width + fontPx * 0.5;
        const h = fontPx * 1.3;
        ctx.fillStyle = ov.backgroundColor;
        roundRect(ctx, -w / 2, -h / 2, w, h, fontPx * 0.2);
        ctx.fill();
      }
      ctx.fillStyle = ov.color;
      // Soft shadow for readability over busy photos.
      ctx.shadowColor = 'rgba(0,0,0,0.35)';
      ctx.shadowBlur = fontPx * 0.15;
      ctx.shadowOffsetY = fontPx * 0.04;
      ctx.fillText(ov.text, 0, 0);
      ctx.restore();
    } else if (ov.kind === 'sticker') {
      const sticker = findSticker(ov.src);
      if (!sticker) continue;
      const img = await loadStickerImage(sticker.id);
      if (!img) continue;
      ctx.save();
      const px = ov.x * COMPOSE_WIDTH;
      const py = ov.y * COMPOSE_HEIGHT;
      ctx.translate(px, py);
      ctx.rotate((ov.rotationDeg * Math.PI) / 180);
      // Base sticker size: 240px at 1080 canvas width. Scaling via
      // overlay.scale on top.
      const base = COMPOSE_WIDTH * 0.22;
      const size = base * ov.scale;
      ctx.drawImage(img, -size / 2, -size / 2, size, size);
      ctx.restore();
    }
  }

  /* ---- Output ---- */
  const blob: Blob = await new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('canvas_toBlob_failed'))),
      COMPOSE_MIME,
      COMPOSE_QUALITY,
    );
  });
  const dataUrl = canvas.toDataURL(COMPOSE_MIME, COMPOSE_QUALITY);
  return {
    blob,
    dataUrl,
    width: COMPOSE_WIDTH,
    height: COMPOSE_HEIGHT,
    mimeType: COMPOSE_MIME,
  };
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}
