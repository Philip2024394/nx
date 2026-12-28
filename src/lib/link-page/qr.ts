/**
 * NEX Link Page — QR code generator.
 *
 * Every published Link Page has a canonical URL (nx.app/link/<slug>);
 * this module renders that URL as a QR code so the owner can share it
 * in print, on business cards, on signage, or wherever a URL cannot be
 * clicked. The QR always encodes the **canonical** URL — never a
 * custom domain, never a shortener — so a scanned code lands on the
 * same page the browser's address bar would show.
 *
 * Two output modes:
 *   - `svg`  — compact inline SVG string. Used by the editor preview
 *              (no bitmap overhead; scales losslessly on all DPIs).
 *   - `png`  — 512×512 PNG Buffer. Used by the download endpoint
 *              (`?format=png` or the default). High-quality bitmap for
 *              print and sharing.
 *
 * Error-correction level is fixed at `M` (~15% recoverable). Higher
 * levels bloat the module count without a meaningful real-world win
 * for short URLs on a small-ish scanning surface.
 *
 * This module is pure — no store access, no network, no filesystem.
 * It is Node-only (relies on `qrcode` → `pngjs` → `Buffer`) and MUST
 * only be imported by code pinned to `runtime = 'nodejs'`.
 *
 * Owner directive 2026-12-28: QR is free on every Link Page tier. No
 * entitlement gate, no watermark, no download cap. The slug is the
 * only variable input.
 */
import QRCode from 'qrcode';

/** Fixed QR error-correction level. See module docstring for rationale. */
const QR_ERROR_CORRECTION: 'L' | 'M' | 'Q' | 'H' = 'M';

/** Fixed PNG side length in pixels. Matches download expectations. */
const QR_PNG_PX = 512;

/** Quiet-zone (white border) module count. QR spec minimum is 4. */
const QR_MARGIN_MODULES = 2;

/** Slug shape: same as the public page route accepts. */
const SLUG_PATTERN = /^[a-z0-9][a-z0-9_-]{0,47}$/i;

export interface QrBuildOptions {
  /** Fully-qualified origin for the canonical public URL. e.g. `https://nx.app` */
  origin: string;
  /** Published Link Page slug. Must match `SLUG_PATTERN`. */
  slug: string;
}

export interface QrSvg {
  svg: string;
  /** Canonical URL encoded in the QR. Returned so callers can show it alongside the code. */
  url: string;
}

export interface QrPng {
  png: Buffer;
  url: string;
}

/**
 * Returns the canonical public URL for a Link Page slug. Exported so
 * tests, the editor "copy" button, and the vCard builder can all
 * produce the same string.
 */
export function canonicalLinkPageUrl(opts: QrBuildOptions): string {
  const origin = opts.origin.replace(/\/+$/, '');
  const slug = opts.slug.replace(/^\/+/, '');
  return `${origin}/link/${encodeURIComponent(slug)}`;
}

/** Validate a slug for QR generation. Returns the normalised slug or null. */
export function validateSlugForQr(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (!SLUG_PATTERN.test(trimmed)) return null;
  return trimmed;
}

/**
 * Build an SVG QR. Resolves with the SVG source string. Throws on an
 * invalid slug so the caller is forced to decide a user-facing error
 * (404 / rendered placeholder) rather than silently returning a
 * placeholder QR that a scanner would interpret.
 */
export async function buildLinkPageQrSvg(opts: QrBuildOptions): Promise<QrSvg> {
  const slug = validateSlugForQr(opts.slug);
  if (!slug) throw new Error('qr_invalid_slug');
  const url = canonicalLinkPageUrl({ origin: opts.origin, slug });
  const svg = await QRCode.toString(url, {
    type: 'svg',
    errorCorrectionLevel: QR_ERROR_CORRECTION,
    margin: QR_MARGIN_MODULES,
    color: { dark: '#111111', light: '#ffffff' },
  });
  return { svg, url };
}

/**
 * Build a PNG QR. Resolves with a 512×512 PNG Buffer. Throws on an
 * invalid slug (see `buildLinkPageQrSvg`).
 */
export async function buildLinkPageQrPng(opts: QrBuildOptions): Promise<QrPng> {
  const slug = validateSlugForQr(opts.slug);
  if (!slug) throw new Error('qr_invalid_slug');
  const url = canonicalLinkPageUrl({ origin: opts.origin, slug });
  const png = await QRCode.toBuffer(url, {
    errorCorrectionLevel: QR_ERROR_CORRECTION,
    margin: QR_MARGIN_MODULES,
    width: QR_PNG_PX,
    color: { dark: '#111111', light: '#ffffff' },
  });
  return { png, url };
}

/** Suggested download filename, e.g. `nex-link-ada.png`. */
export function qrFilename(slug: string, ext: 'png' | 'svg'): string {
  const safe = slug.replace(/[^a-z0-9_-]/gi, '').slice(0, 40) || 'link';
  return `nex-link-${safe}.${ext}`;
}
