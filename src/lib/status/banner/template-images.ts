/**
 * NEX Banner Studio — image template registry (owner directive
 * 2026-12-21).
 *
 * Owner replaced the typographic starter templates with four
 * owner-authored banner PNGs. The PNGs ship with a white background
 * which must be removed at render time so the banners sit cleanly on
 * any editor backdrop.
 *
 * Processing is done client-side with the built-in Canvas 2D API —
 * NO new dependencies (owner-sealed rule). A single pass walks the
 * pixels; any pixel that reads as near-white (all channels ≥ 240)
 * gets alpha=0. A short anti-fringe band (channels 200..239) gets a
 * proportional alpha to avoid a hard white halo on anti-aliased
 * edges. Results are cached in a module-level Map so each image is
 * only processed once per session.
 *
 * Governance:
 *   • No new dependency.
 *   • No migration, no DB write, no deploy.
 *   • PNGs live in /public/status/banner/templates/ — static assets
 *     only.
 */

import { newImageLayer, newProject, type BannerProject } from './project';

export type BannerTemplateImage = {
  id: string;
  name: string;
  src: string;
};

export const BANNER_TEMPLATE_IMAGES: BannerTemplateImage[] = [
  { id: 'banner-1', name: 'Banner 1', src: '/status/banner/templates/banner-1.png' },
  { id: 'banner-2', name: 'Banner 2', src: '/status/banner/templates/banner-2.png' },
  { id: 'banner-3', name: 'Banner 3', src: '/status/banner/templates/banner-3.png' },
  { id: 'banner-4', name: 'Banner 4', src: '/status/banner/templates/banner-4.png' },
];

/* ------------------------------------------------------------------ */
/* White-background removal (canvas pass, no deps)                     */
/* ------------------------------------------------------------------ */

const CACHE = new Map<string, Promise<string>>();

/**
 * Loads the PNG at `url`, walks its pixels, and returns a data URL
 * (image/png) where white and near-white pixels have been faded to
 * transparent. Promise cached per URL.
 */
export function removeWhiteBackground(url: string): Promise<string> {
  const cached = CACHE.get(url);
  if (cached) return cached;

  const task = new Promise<string>((resolve, reject) => {
    const img = new Image();
    // Local assets — no CORS fuss, but set anonymous just in case the
    // URL ever moves behind a CDN.
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const c = document.createElement('canvas');
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        const ctx = c.getContext('2d');
        if (!ctx) { resolve(url); return; }
        ctx.drawImage(img, 0, 0);
        const imgData = ctx.getImageData(0, 0, c.width, c.height);
        const d = imgData.data;
        for (let i = 0; i < d.length; i += 4) {
          const r = d[i] ?? 0;
          const g = d[i + 1] ?? 0;
          const b = d[i + 2] ?? 0;
          // Near-pure white → fully transparent.
          if (r >= 240 && g >= 240 && b >= 240) {
            d[i + 3] = 0;
          } else if (r >= 200 && g >= 200 && b >= 200) {
            // Soft fringe — scale alpha by how far from pure white.
            // Min channel 200 → ~40% alpha; 239 → ~2% alpha.
            const minCh = Math.min(r, g, b);
            const t = (minCh - 200) / 40; // 0..1 (200 → 0, 240 → 1)
            const a = Math.max(0, Math.min(255, Math.round((1 - t) * 255 * 0.5)));
            const prevA = d[i + 3] ?? 255;
            d[i + 3] = Math.min(prevA, a);
          }
        }
        ctx.putImageData(imgData, 0, 0);
        resolve(c.toDataURL('image/png'));
      } catch (e) {
        reject(e);
      }
    };
    img.onerror = () => reject(new Error('Failed to load ' + url));
    img.src = url;
  });

  CACHE.set(url, task);
  return task;
}

/* ------------------------------------------------------------------ */
/* Project factory for a picked image template                         */
/* ------------------------------------------------------------------ */

/**
 * Build a fresh BannerProject that uses the given (already white-
 * removed) data URL as a full-canvas image layer. The template image
 * sits on a dark backdrop so the owner's banner reads cleanly; the
 * user can swap the background colour or add overlays on top.
 */
export function buildProjectFromTemplateImage(
  name: string,
  processedDataUrl: string,
): BannerProject {
  const p = newProject(name);
  p.master.background = { kind: 'color', value: '#0f172a' };
  p.master.layers = [
    newImageLayer(
      { kind: 'dataUrl', value: processedDataUrl },
      {
        name,
        box: { x: 0, y: 0, w: 1, h: 1 },
      },
    ),
  ];
  return p;
}
