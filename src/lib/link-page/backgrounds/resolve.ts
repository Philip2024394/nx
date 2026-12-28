/**
 * NEX Link Page — background resolver (shared between editor + public page).
 *
 * The owner directive is explicit: the editor preview and the published
 * Link Page must render the same background with the same positioning
 * and the same contrast treatment. This module is the single source of
 * truth for that resolution.
 *
 * Inputs:
 *   - page.background      — kind + ref + positionX/Y stored on the page.
 *   - uploadResolver        — called only when kind='upload'. Returns the
 *                             (possibly signed) URL for a private upload,
 *                             OR null when the upload is unavailable.
 *   - libraryLookup         — defaulted to the catalogue's `publicCatalogue()`
 *                             + `getLibraryBackground()` pair so tests can
 *                             inject a pending-filtered subset.
 *
 * Fallback behaviour:
 *   - kind='none'                → palette fallback (empty style).
 *   - kind='library' + unknown id → palette fallback.
 *   - kind='library' + pending    → palette fallback (never leak pending).
 *   - kind='upload'  + null url   → palette fallback.
 *
 * Contrast:
 *   - avgLuminance < 0.35 → no scrim (dark image, white text wins).
 *   - 0.35..0.65         → medium scrim + button adapt (busy / mid-tone).
 *   - > 0.65             → light scrim (bright image, darker text helps).
 *   - null (unknown)     → medium scrim defensively.
 */
import type { LibraryBackground, RenderedBackground } from './types.ts';
import type { LinkPage } from '../types.ts';
import { getLibraryBackground, publicCatalogue } from './catalogue.ts';

export interface ResolveBackgroundContext {
  /** Returns the full-resolution URL for an upload ref, or null if unavailable. */
  uploadResolver?: (uploadRef: string) => string | null;
  /**
   * Returns the playable video URL + mime for a video-upload ref, or null
   * if unavailable or the caller has no Pro entitlement. The route /
   * component wiring this resolver is responsible for the entitlement
   * check — the resolver itself never consults the entitlement system.
   */
  videoResolver?: (videoRef: string) => { url: string; mime: 'video/mp4' | 'video/webm' } | null;
  /** Override library lookup — used by tests to inject a filtered catalogue. */
  libraryLookup?: (id: string) => LibraryBackground | null;
  /**
   * Owner-only escape hatch — when true, pending-licence rows resolve to
   * their image URL instead of palette fallback. Only ever passed by the
   * OWNER'S editor at /me/link-page when `NX_LINK_PAGE_BG_PREVIEW_PENDING=1`.
   * The public Link Page MUST NEVER pass this flag.
   */
  allowPendingPreview?: boolean;
}

const EMPTY_RESULT: RenderedBackground = {
  style: {},
  scrimClass: '',
  buttonAdaptClass: '',
  usedPaletteFallback: true,
};

function paletteFallback(): RenderedBackground {
  return EMPTY_RESULT;
}

/** Clamp position component to [0, 100]. */
function clampPos(n: number | undefined): number {
  if (typeof n !== 'number' || !Number.isFinite(n)) return 50;
  if (n < 0) return 0;
  if (n > 100) return 100;
  return n;
}

/** Choose contrast treatment from luminance (null → defensive medium). */
export function contrastTierForLuminance(
  avgLuminance: number | null,
): { scrimClass: string; buttonAdaptClass: string } {
  if (avgLuminance === null || !Number.isFinite(avgLuminance)) {
    // Unknown — assume busy mid-tone.
    return {
      scrimClass: 'bg-black/30',
      buttonAdaptClass: 'ring-1 ring-white/20',
    };
  }
  if (avgLuminance < 0.35) {
    return { scrimClass: '', buttonAdaptClass: '' };
  }
  if (avgLuminance > 0.65) {
    return {
      scrimClass: 'bg-black/20',
      buttonAdaptClass: '',
    };
  }
  return {
    scrimClass: 'bg-black/30',
    buttonAdaptClass: 'ring-1 ring-white/20',
  };
}

export function resolveBackground(
  page: Pick<LinkPage, 'background'> | { background?: LinkPage['background'] | null | undefined },
  context: ResolveBackgroundContext = {},
): RenderedBackground {
  const bg = page.background;
  if (!bg || bg.kind === 'none' || bg.ref === null) return paletteFallback();

  const lookup = context.libraryLookup ?? getLibraryBackground;

  let imageUrl: string | null = null;
  let luminance: number | null = null;

  if (bg.kind === 'library') {
    const row = lookup(bg.ref);
    if (!row) return paletteFallback();
    if (row.licence !== 'nex-owned' && row.licence !== 'nex-licensed') {
      // Pending assets never render on a PUBLIC page. The OWNER'S editor
      // may opt in via `allowPendingPreview` to inspect pending rows.
      if (!context.allowPendingPreview) return paletteFallback();
    }
    imageUrl = row.full;
    luminance = row.avgLuminance;
  } else if (bg.kind === 'upload') {
    if (!context.uploadResolver) return paletteFallback();
    imageUrl = context.uploadResolver(bg.ref);
    if (!imageUrl) return paletteFallback();
    // Luminance for uploads is stored on the ledger row; the resolver's
    // caller injects it via an overloaded path in a later slice. For
    // v1, uploads fall into the defensive medium tier.
    luminance = null;
  } else if (bg.kind === 'color') {
    // Solid colour: ref is 6 lowercase hex chars (no `#` prefix per
    // validation.BG_REF_PATTERN). No image, no scrim; buttons are
    // readable because the owner picked the colour.
    if (!/^[0-9a-f]{6}$/.test(bg.ref)) return paletteFallback();
    return {
      style: { backgroundColor: `#${bg.ref}` },
      scrimClass: '',
      buttonAdaptClass: '',
      usedPaletteFallback: false,
    };
  } else if (bg.kind === 'video-upload') {
    // Pro-tier video background. The entitlement check lives at the
    // route/component layer that builds `context.videoResolver` — if
    // the caller has no entitlement OR the video row is gone, the
    // resolver returns null and we fall back to the poster image
    // alone (which remains the reduced-motion / lapsed-Pro view).
    const video = context.videoResolver ? context.videoResolver(bg.ref) : null;
    const posterUrl = bg.posterRef && context.uploadResolver
      ? context.uploadResolver(bg.posterRef)
      : null;

    if (!video && !posterUrl) return paletteFallback();

    const x = clampPos(bg.positionX);
    const y = clampPos(bg.positionY);
    // Video defaults to the defensive medium contrast tier (no luminance
    // probe on video uploads — the poster frame is what the user sees
    // when motion is paused, so the scrim is calibrated against it).
    const { scrimClass, buttonAdaptClass } = contrastTierForLuminance(null);

    const style: RenderedBackground['style'] = {};
    if (posterUrl) {
      style.backgroundImage = `url("${posterUrl}")`;
      style.backgroundPosition = `${x}% ${y}%`;
      style.backgroundSize = 'cover';
      style.backgroundRepeat = 'no-repeat';
    }
    const out: RenderedBackground = {
      style,
      scrimClass,
      buttonAdaptClass,
      usedPaletteFallback: false,
    };
    if (video) {
      out.videoUrl = video.url;
      out.videoMime = video.mime;
      if (posterUrl) out.posterUrl = posterUrl;
    }
    return out;
  } else {
    return paletteFallback();
  }

  const x = clampPos(bg.positionX);
  const y = clampPos(bg.positionY);
  const { scrimClass, buttonAdaptClass } = contrastTierForLuminance(luminance);

  return {
    style: {
      backgroundImage: `url("${imageUrl}")`,
      backgroundPosition: `${x}% ${y}%`,
      backgroundSize: 'cover',
      backgroundRepeat: 'no-repeat',
    },
    scrimClass,
    buttonAdaptClass,
    usedPaletteFallback: false,
  };
}

/** Convenience — the picker's canonical list. */
export { publicCatalogue };
