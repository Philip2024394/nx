/**
 * NEX Link Page — background subsystem types.
 *
 * Deliberately separated from the theme palette (src/lib/link-page/themes.ts):
 *   - Theme palette = button colour, text accent, ring, chrome (per-theme).
 *   - Background    = photograph, wallpaper, or looping video behind the
 *                     page (per-page).
 *   - Content       = profile, links, description, avatar (per-page).
 *
 * A background is one of five kinds:
 *   - 'none'         → no custom background. Renderer falls back to the
 *                      theme's palette.background class (existing behaviour).
 *   - 'library'      → a curated catalogue asset. `ref` is the catalogue id.
 *   - 'upload'       → an owner-uploaded personal image. `ref` is the upload
 *                      row id.
 *   - 'color'        → a flat solid colour. `ref` is 6 lowercase hex chars
 *                      (no `#` prefix, to satisfy the alphanumeric ref
 *                      pattern). Owner directive 2026-12-26.
 *   - 'video-upload' → an owner-uploaded looping video background. Pro-tier
 *                      only; owner directive 2026-12-28 reverses the prior
 *                      "no video" clause. `ref` is the video upload row id;
 *                      optional `posterRef` points to an image upload row
 *                      used as the <video poster> + the reduced-motion
 *                      fallback background-image.
 *
 * Positioning uses a focal-point percentage (background-size: cover +
 * background-position: X% Y%). No crop box, no zoom — simple by design.
 */

export type LinkPageBackgroundKind = 'none' | 'library' | 'upload' | 'color' | 'video-upload';

export interface LinkPageBackground {
  /** Which background shape is stored. */
  kind: LinkPageBackgroundKind;
  /**
   * Catalogue id (kind='library'), image-upload row id (kind='upload'),
   * video-upload row id (kind='video-upload'), 6-hex colour (kind='color').
   * Null when kind='none'.
   */
  ref: string | null;
  /** Horizontal focal point (0..100). 50 = centred. */
  positionX: number;
  /** Vertical focal point (0..100). 50 = centred. */
  positionY: number;
  /**
   * Poster image upload row id. Only meaningful when kind='video-upload'.
   * Rendered as the <video poster> attribute AND used as the CSS
   * `background-image` fallback for reduced-motion users or lapsed Pro
   * entitlement. Nullable — when absent the renderer falls back to a
   * neutral palette scrim.
   */
  posterRef?: string | null;
}

/**
 * Default background on a fresh page.
 *
 * Owner directive 2026-12-30: first-time visitors to the Link Page editor
 * should land on the "Earthrise Orange Trails" cosmic library asset
 * (`library-earthrise-orange-trails`) so the editor opens on a visually
 * impressive canvas instead of the neutral palette fallback. Owners can
 * still swap to any other catalogue entry — this is only the starting
 * selection on fresh draft creation (`getOrCreateLinkPage`).
 *
 * Only affects NEW drafts. Existing draft records keep whatever background
 * they already have. The `kind='none'` fallback behaviour remains available
 * for legacy / tests (`DEFAULT_BACKGROUND_NONE`).
 */
export const DEFAULT_BACKGROUND: LinkPageBackground = {
  kind: 'library',
  ref: 'library-earthrise-orange-trails',
  positionX: 50,
  positionY: 50,
};

/**
 * Legacy "no background" shape — the renderer falls back to the theme's
 * palette.background class. Kept exported for tests and any caller that
 * needs the explicit no-image shape (e.g., a "clear background" action).
 */
export const DEFAULT_BACKGROUND_NONE: LinkPageBackground = {
  kind: 'none',
  ref: null,
  positionX: 50,
  positionY: 50,
};

/**
 * Catalogue row — one per visually distinct library asset.
 *
 * Owner directive 2026-12-26: the category taxonomy is **data-driven**
 * via `./categories.ts` (the `BACKGROUND_CATEGORY_REGISTRY`). The type
 * is a plain `string` so adding a new NX vertical means appending to
 * the registry, not editing a union type. Validity is enforced at
 * classification time, not by TypeScript — the registry is the single
 * source of truth.
 */
export type LibraryBackgroundCategory = string;

export type LibraryBackgroundLicence =
  | 'nex-owned'
  | 'nex-licensed'
  | 'pending';

export interface LibraryBackground {
  /** Stable slug used as `LinkPageBackground.ref` when kind='library'. */
  id: string;
  /** Human-readable name shown in the picker. */
  name: string;
  /** Primary picker category chip — one of `BACKGROUND_CATEGORY_IDS`. */
  category: LibraryBackgroundCategory;
  /**
   * Secondary tags — cross-cutting labels that also surface the item under
   * other filters. Example: a watches photo tagged ['fashion','jewellery']
   * surfaces under Watches (primary) AND Fashion + Jewellery (tag filters).
   * Empty / omitted when the item only belongs to its primary category.
   */
  tags?: readonly string[];
  /** Thumbnail URL for the picker grid — Supabase public bucket. */
  thumb: string;
  /** Full-resolution URL used when the owner applies the background — Supabase public bucket. */
  full: string;
  /**
   * Provenance block — never shown in the picker, surfaced in admin/debug
   * only. Guarantees we can audit where every catalogue entry came from.
   * `originalBucket` is a loose string because new source dirs (shop, …)
   * can be introduced without a types.ts change.
   */
  source: {
    originalFilename: string;
    originalBucket: string;
    sourceRelPath: string;
    sha256: string;
  };
  /**
   * Licence confirmation state. Anything other than 'nex-owned' / 'nex-licensed'
   * MUST be filtered out of the public catalogue by `publicCatalogue()`.
   */
  licence: LibraryBackgroundLicence;
  /**
   * Average luminance in [0, 1]. Drives the contrast resolver's scrim tier.
   * Null → treat as unknown and apply the medium-luminance scrim defensively.
   */
  avgLuminance: number | null;
}

/** Shape exposed to the picker — provenance + licence stripped. */
export interface PublicLibraryBackground {
  id: string;
  name: string;
  category: LibraryBackgroundCategory;
  thumb: string;
  full: string;
}

/** Rendered background — product of `resolveBackground`. */
export interface RenderedBackground {
  /** CSS-style properties applied to the page root. Empty object = palette fallback. */
  style: {
    backgroundImage?: string;
    backgroundPosition?: string;
    backgroundSize?: string;
    backgroundRepeat?: string;
    backgroundColor?: string;
  };
  /** Inline Tailwind class applied to the scrim overlay layer. Empty = no scrim. */
  scrimClass: string;
  /** Extra class added to link buttons to keep them readable over busy images. */
  buttonAdaptClass: string;
  /** True when the renderer fell back to the palette (no image applied). */
  usedPaletteFallback: boolean;
  /**
   * Video-background fields — populated only when `kind='video-upload'`
   * resolved successfully AND the Pro entitlement is present (resolver
   * caller enforces entitlement; here we only propagate whatever the
   * resolver was given). When any of these are set the renderer must
   * mount a <video> element on top of the `style.backgroundImage`
   * fallback, which doubles as the reduced-motion poster.
   */
  videoUrl?: string;
  videoMime?: 'video/mp4' | 'video/webm';
  /**
   * Poster URL — same bytes used by `style.backgroundImage`, but passed
   * separately so the <video poster> attribute can reference it without
   * reparsing the CSS url() wrapper.
   */
  posterUrl?: string;
}
