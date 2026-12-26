/**
 * NEX Link Page — background subsystem types.
 *
 * Deliberately separated from the theme palette (src/lib/link-page/themes.ts):
 *   - Theme palette = button colour, text accent, ring, chrome (per-theme).
 *   - Background    = photograph or wallpaper behind the page (per-page).
 *   - Content       = profile, links, description, avatar (per-page).
 *
 * A background is one of four kinds:
 *   - 'none'   → no custom background. Renderer falls back to the theme's
 *                palette.background class (existing behaviour preserved).
 *   - 'library'→ a curated catalogue asset. `ref` is the catalogue id.
 *   - 'upload' → an owner-uploaded personal image. `ref` is the upload row id.
 *   - 'color'  → a flat solid colour. `ref` is 6 lowercase hex chars
 *                (no `#` prefix, to satisfy the alphanumeric ref pattern).
 *                Owner directive 2026-12-26 — "user must have option
 *                backgrounds just standard color option".
 *
 * Positioning uses a focal-point percentage (background-size: cover +
 * background-position: X% Y%). No crop box, no zoom — simple by design.
 */

export type LinkPageBackgroundKind = 'none' | 'library' | 'upload' | 'color';

export interface LinkPageBackground {
  /** Which background shape is stored. */
  kind: LinkPageBackgroundKind;
  /** Catalogue id (kind='library') OR upload row id (kind='upload'). Null when kind='none'. */
  ref: string | null;
  /** Horizontal focal point (0..100). 50 = centred. */
  positionX: number;
  /** Vertical focal point (0..100). 50 = centred. */
  positionY: number;
}

/** Default background on a fresh page — none; existing palette rendering. */
export const DEFAULT_BACKGROUND: LinkPageBackground = {
  kind: 'none',
  ref: null,
  positionX: 50,
  positionY: 50,
};

/** Catalogue row — one per visually distinct library asset. */
export type LibraryBackgroundCategory =
  | 'nature'
  | 'city'
  | 'abstract'
  | 'lifestyle'
  | 'business'
  | 'seasonal';

export type LibraryBackgroundLicence =
  | 'nex-owned'
  | 'nex-licensed'
  | 'pending';

export interface LibraryBackground {
  /** Stable slug used as `LinkPageBackground.ref` when kind='library'. */
  id: string;
  /** Human-readable name shown in the picker. */
  name: string;
  /** Picker category chip. */
  category: LibraryBackgroundCategory;
  /** Thumbnail URL for the picker grid — Supabase public bucket. */
  thumb: string;
  /** Full-resolution URL used when the owner applies the background — Supabase public bucket. */
  full: string;
  /**
   * Provenance block — never shown in the picker, surfaced in admin/debug
   * only. Guarantees we can audit where every catalogue entry came from.
   */
  source: {
    originalFilename: string;
    originalBucket: 'library' | 'ireland' | 'wallpapers';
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
}
