/**
 * NEX Link Page — sealed theme catalogue.
 *
 * Themes are tokens, not stylesheets. The renderer converts a theme
 * id into Tailwind classes at render time. Keeping the catalogue as
 * data (not CSS) means a new theme ships without a stylesheet change,
 * and preview + public render use the same source of truth.
 *
 * Tier gating:
 *   - 'free'     — available to every signed-in owner.
 *   - 'creator'  — requires the Creator+ Link Page capability.
 *   - 'business' — requires the Business+ Link Page capability.
 *   - 'pro'      — requires the Pro Link Page capability.
 *
 * The renderer MUST call `isThemeAllowed(themeId, tierOf(has))` and
 * fall back to the default theme when a locked theme is rendered —
 * we never leak a premium theme on a page whose owner has lapsed.
 */
import type { LinkPage, LinkPageFontFamily, LinkPageFontScale, LinkPageTheme } from './types.ts';

export type LinkPageTier = 'free' | 'creator' | 'business' | 'pro';

/**
 * Visual design tokens — the shape, spacing and typography of the
 * page. Palette is colour; design is form. Together they make each
 * theme a distinct visual identity, not merely a palette swap.
 *
 * All fields are Tailwind utility classes so the renderer only has to
 * compose strings — no inline style objects, no runtime style sheet.
 */
export interface LinkPageThemeDesign {
  /** Font-family utility applied to the whole page. */
  fontBody: string;
  /** Font-family utility for the big header name. */
  fontHeader: string;
  /** Avatar container shape. */
  avatarShape: string;
  /** Avatar container size on the public page. */
  avatarSize: string;
  /** Button border-radius utility applied to every link. */
  buttonRadius: string;
  /** Default button style when a LinkEntry has no explicit style. */
  defaultButtonStyle: 'filled' | 'outlined' | 'soft' | 'glass';
  /** Header text alignment. */
  headerAlign: 'center' | 'left';
  /** Vertical gap between link buttons. */
  linkGap: string;
  /** Padding density on each link button. */
  buttonPadding: string;
  /** Font-size and weight on each link button label. */
  buttonFontClasses: string;
  /** Shadow treatment for buttons. */
  buttonShadow: string;
  /** Header padding-top. */
  headerPadTop: string;
  /** Display-name font size and weight. */
  headerFontClasses: string;
  /** Intro/body text size. */
  introFontClasses: string;
  /** Location label font classes. */
  locationFontClasses: string;
  /** Extra tracking/leading flavour on the display name. */
  headerExtraClasses: string;
  /** Optional decorative class applied to the whole page (e.g. subtle
   *  grain overlay, gradient wash). Empty string = none. */
  pageOverlayClasses: string;
}

export interface LinkPageThemeDefinition {
  id: string;
  label: string;
  description: string;
  tierRequired: LinkPageTier;
  /** Tailwind palette classes used by the renderer. */
  palette: {
    /** Page background. */
    background: string;
    /** Header text. */
    headerText: string;
    /** Secondary text (intro, description, location). */
    subtleText: string;
    /** Default button filled style. */
    buttonFilled: string;
    /** Default button outlined style. */
    buttonOutlined: string;
    /** Soft button style. */
    buttonSoft: string;
    /** Glass button style. */
    buttonGlass: string;
    /** Avatar ring colour. */
    avatarRing: string;
  };
  /** Visual design tokens — shape, typography, spacing. Optional so
   *  pre-existing themes continue to work; the renderer substitutes
   *  `DEFAULT_DESIGN` when absent. */
  design?: LinkPageThemeDesign;
}

/**
 * Fallback design — "Minimal"-style neutral tokens. Used by the
 * renderer whenever a theme omits `design`, so no theme ever renders
 * without a complete token set. Keeping a single default also means
 * future themes can opt in incrementally.
 */
export const DEFAULT_DESIGN: LinkPageThemeDesign = {
  fontBody: 'font-sans',
  fontHeader: 'font-sans',
  avatarShape: 'rounded-full',
  avatarSize: 'w-28 h-28',
  buttonRadius: 'rounded-2xl',
  defaultButtonStyle: 'filled',
  headerAlign: 'center',
  linkGap: 'gap-3',
  buttonPadding: 'px-4 py-3.5',
  buttonFontClasses: 'text-sm font-semibold',
  buttonShadow: 'shadow-sm hover:shadow-md',
  headerPadTop: 'pt-10',
  headerFontClasses: 'text-2xl font-black',
  introFontClasses: 'text-sm leading-relaxed',
  locationFontClasses: 'text-xs font-medium tracking-wide',
  headerExtraClasses: 'tracking-tight',
  pageOverlayClasses: '',
};

/** Return the resolved design tokens for a theme — never undefined. */
export function getThemeDesign(id: string): LinkPageThemeDesign {
  return getThemeDefinition(id).design ?? DEFAULT_DESIGN;
}

/**
 * Apply owner-chosen overrides (`page.fontFamily` and `page.fontScale`) on
 * top of a theme's design tokens. Null / undefined overrides leave the
 * theme's own tokens untouched, so a page that has never used the font
 * picker renders identically to how it did before this feature shipped.
 *
 * Owner directive 2026-12-26 — "user has the option to select font and
 * size". Editor preview and public page both call this so the owner sees
 * exactly what the visitor will see.
 */
const FONT_FAMILY_CLASS: Record<LinkPageFontFamily, string> = {
  sans:    'font-sans',
  serif:   'font-serif',
  mono:    'font-mono',
  // 'display' is a sealed alias we keep pointing at the sans stack until
  // a dedicated display face is wired in; keeping the enum stable means
  // existing pages don't need to migrate when that happens.
  display: 'font-sans',
};

const FONT_SCALE_TOKENS: Record<LinkPageFontScale, {
  headerFontClasses: string;
  introFontClasses: string;
  buttonFontClasses: string;
  locationFontClasses: string;
}> = {
  xs: {
    headerFontClasses:   'text-lg font-black',
    introFontClasses:    'text-[11px] leading-relaxed',
    buttonFontClasses:   'text-[11px] font-semibold',
    locationFontClasses: 'text-[10px] font-medium tracking-wide',
  },
  sm: {
    headerFontClasses:   'text-xl font-black',
    introFontClasses:    'text-xs leading-relaxed',
    buttonFontClasses:   'text-xs font-semibold',
    locationFontClasses: 'text-[11px] font-medium tracking-wide',
  },
  md: {
    headerFontClasses:   'text-2xl font-black',
    introFontClasses:    'text-sm leading-relaxed',
    buttonFontClasses:   'text-sm font-semibold',
    locationFontClasses: 'text-xs font-medium tracking-wide',
  },
  lg: {
    headerFontClasses:   'text-3xl font-black',
    introFontClasses:    'text-base leading-relaxed',
    buttonFontClasses:   'text-base font-semibold',
    locationFontClasses: 'text-sm font-medium tracking-wide',
  },
  xl: {
    headerFontClasses:   'text-4xl font-black',
    introFontClasses:    'text-lg leading-relaxed',
    buttonFontClasses:   'text-lg font-semibold',
    locationFontClasses: 'text-base font-medium tracking-wide',
  },
};

export function applyPageDesignOverrides(
  base: LinkPageThemeDesign,
  page: Pick<LinkPage, 'fontFamily' | 'fontScale'>,
): LinkPageThemeDesign {
  const fam = page.fontFamily ?? null;
  const scale = page.fontScale ?? null;
  if (!fam && !scale) return base;
  const famClass = fam ? FONT_FAMILY_CLASS[fam] : null;
  const scaleTokens = scale ? FONT_SCALE_TOKENS[scale] : null;
  return {
    ...base,
    fontBody:   famClass   ?? base.fontBody,
    fontHeader: famClass   ?? base.fontHeader,
    headerFontClasses:   scaleTokens?.headerFontClasses   ?? base.headerFontClasses,
    introFontClasses:    scaleTokens?.introFontClasses    ?? base.introFontClasses,
    buttonFontClasses:   scaleTokens?.buttonFontClasses   ?? base.buttonFontClasses,
    locationFontClasses: scaleTokens?.locationFontClasses ?? base.locationFontClasses,
  };
}

/** Sealed list of selectable font families — keyed by `LinkPageFontFamily`. */
export const LINK_PAGE_FONT_FAMILY_OPTIONS: ReadonlyArray<{
  id: LinkPageFontFamily;
  label: string;
}> = [
  { id: 'sans',    label: 'Sans' },
  { id: 'serif',   label: 'Serif' },
  { id: 'mono',    label: 'Mono' },
  { id: 'display', label: 'Display' },
];

/** Sealed list of selectable font sizes — keyed by `LinkPageFontScale`. */
export const LINK_PAGE_FONT_SCALE_OPTIONS: ReadonlyArray<{
  id: LinkPageFontScale;
  label: string;
}> = [
  { id: 'xs', label: 'XS' },
  { id: 'sm', label: 'S' },
  { id: 'md', label: 'M' },
  { id: 'lg', label: 'L' },
  { id: 'xl', label: 'XL' },
];

/** Sealed theme list. Order is the gallery render order.
 *
 *  Each theme carries BOTH a palette (colour) and a design (form) so
 *  selecting a theme produces a genuinely different-looking page, not
 *  merely a recolouring. The design tokens are Tailwind utility
 *  strings — the renderer only composes them, no runtime stylesheet.
 */
export const LINK_PAGE_THEMES: readonly LinkPageThemeDefinition[] = [
  {
    id: 'minimal',
    label: 'Minimal',
    description: 'Clean, light, highly readable. The safe default.',
    tierRequired: 'free',
    palette: {
      background: 'bg-white',
      headerText: 'text-ink-900',
      subtleText: 'text-ink-500',
      buttonFilled: 'bg-ink-900 text-white hover:bg-ink-800',
      buttonOutlined: 'border border-ink-300 text-ink-800 hover:bg-ink-50',
      buttonSoft: 'bg-ink-100 text-ink-800 hover:bg-ink-200',
      buttonGlass: 'bg-white/70 backdrop-blur text-ink-800 border border-white/50',
      avatarRing: 'ring-ink-200',
    },
    design: {
      fontBody: 'font-sans',
      fontHeader: 'font-sans',
      avatarShape: 'rounded-full',
      avatarSize: 'w-24 h-24',
      buttonRadius: 'rounded-full',
      defaultButtonStyle: 'outlined',
      headerAlign: 'center',
      linkGap: 'gap-2',
      buttonPadding: 'px-5 py-3',
      buttonFontClasses: 'text-sm font-medium',
      buttonShadow: 'shadow-none hover:shadow-sm',
      headerPadTop: 'pt-10',
      headerFontClasses: 'text-xl font-semibold',
      introFontClasses: 'text-xs leading-relaxed',
      locationFontClasses: 'text-[10px] font-medium tracking-wide',
      headerExtraClasses: 'tracking-tight',
      pageOverlayClasses: '',
    },
  },
  {
    id: 'modern',
    label: 'Modern',
    description: 'Neutral slate with a confident accent.',
    tierRequired: 'free',
    palette: {
      background: 'bg-slate-50',
      headerText: 'text-slate-900',
      subtleText: 'text-slate-500',
      buttonFilled: 'bg-slate-900 text-white hover:bg-slate-800',
      buttonOutlined: 'border border-slate-300 text-slate-800 hover:bg-white',
      buttonSoft: 'bg-slate-200 text-slate-900 hover:bg-slate-300',
      buttonGlass: 'bg-white/60 backdrop-blur text-slate-800 border border-white/50',
      avatarRing: 'ring-slate-300',
    },
    design: {
      fontBody: 'font-sans',
      fontHeader: 'font-sans',
      avatarShape: 'rounded-2xl',
      avatarSize: 'w-28 h-28',
      buttonRadius: 'rounded-lg',
      defaultButtonStyle: 'filled',
      headerAlign: 'left',
      linkGap: 'gap-2.5',
      buttonPadding: 'px-4 py-3',
      buttonFontClasses: 'text-sm font-semibold',
      buttonShadow: 'shadow-sm hover:shadow-md',
      headerPadTop: 'pt-8',
      headerFontClasses: 'text-2xl font-black',
      introFontClasses: 'text-sm leading-relaxed',
      locationFontClasses: 'text-xs font-semibold uppercase tracking-wider',
      headerExtraClasses: 'tracking-tight',
      pageOverlayClasses: '',
    },
  },
  {
    id: 'dark',
    label: 'Dark',
    description: 'High-contrast dark surface for after-hours brands.',
    tierRequired: 'free',
    palette: {
      background: 'bg-neutral-950',
      headerText: 'text-neutral-50',
      subtleText: 'text-neutral-400',
      buttonFilled: 'bg-neutral-50 text-neutral-900 hover:bg-neutral-200',
      buttonOutlined: 'border border-neutral-700 text-neutral-100 hover:bg-neutral-900',
      buttonSoft: 'bg-neutral-800 text-neutral-100 hover:bg-neutral-700',
      buttonGlass: 'bg-neutral-50/10 backdrop-blur text-neutral-100 border border-neutral-50/20',
      avatarRing: 'ring-neutral-800',
    },
    design: {
      fontBody: 'font-sans',
      fontHeader: 'font-sans',
      avatarShape: 'rounded-full',
      avatarSize: 'w-28 h-28',
      buttonRadius: 'rounded-full',
      defaultButtonStyle: 'soft',
      headerAlign: 'center',
      linkGap: 'gap-3',
      buttonPadding: 'px-5 py-3.5',
      buttonFontClasses: 'text-sm font-bold uppercase tracking-wider',
      buttonShadow: 'shadow-lg hover:shadow-xl',
      headerPadTop: 'pt-12',
      headerFontClasses: 'text-3xl font-black',
      introFontClasses: 'text-sm leading-relaxed',
      locationFontClasses: 'text-xs font-bold uppercase tracking-widest',
      headerExtraClasses: 'tracking-tight',
      pageOverlayClasses: '',
    },
  },
  {
    id: 'elegant',
    label: 'Elegant',
    description: 'Warm cream and gold accents — editorial feel.',
    tierRequired: 'creator',
    palette: {
      background: 'bg-amber-50',
      headerText: 'text-amber-950',
      subtleText: 'text-amber-800/70',
      buttonFilled: 'bg-amber-900 text-amber-50 hover:bg-amber-800',
      buttonOutlined: 'border border-amber-300 text-amber-900 hover:bg-amber-100',
      buttonSoft: 'bg-amber-100 text-amber-900 hover:bg-amber-200',
      buttonGlass: 'bg-white/60 backdrop-blur text-amber-900 border border-white/50',
      avatarRing: 'ring-amber-300',
    },
    design: {
      fontBody: 'font-serif',
      fontHeader: 'font-serif',
      avatarShape: 'rounded-full',
      avatarSize: 'w-28 h-28',
      buttonRadius: 'rounded-none',
      defaultButtonStyle: 'outlined',
      headerAlign: 'center',
      linkGap: 'gap-3',
      buttonPadding: 'px-5 py-3.5',
      buttonFontClasses: 'text-sm font-medium italic',
      buttonShadow: 'shadow-none',
      headerPadTop: 'pt-12',
      headerFontClasses: 'text-3xl font-normal italic',
      introFontClasses: 'text-sm italic leading-relaxed',
      locationFontClasses: 'text-xs italic tracking-wide',
      headerExtraClasses: 'tracking-wide',
      pageOverlayClasses: '',
    },
  },
  {
    id: 'colourful',
    label: 'Colourful',
    description: 'Vivid gradient background — a playful creator look.',
    tierRequired: 'creator',
    palette: {
      background: 'bg-gradient-to-br from-fuchsia-500 via-pink-500 to-amber-400',
      headerText: 'text-white',
      subtleText: 'text-white/80',
      buttonFilled: 'bg-white text-fuchsia-700 hover:bg-white/90',
      buttonOutlined: 'border border-white/60 text-white hover:bg-white/10',
      buttonSoft: 'bg-white/20 text-white hover:bg-white/30',
      buttonGlass: 'bg-white/20 backdrop-blur text-white border border-white/40',
      avatarRing: 'ring-white/60',
    },
    design: {
      fontBody: 'font-sans',
      fontHeader: 'font-sans',
      avatarShape: 'rounded-full',
      avatarSize: 'w-28 h-28',
      buttonRadius: 'rounded-full',
      defaultButtonStyle: 'glass',
      headerAlign: 'center',
      linkGap: 'gap-3',
      buttonPadding: 'px-5 py-3.5',
      buttonFontClasses: 'text-sm font-black',
      buttonShadow: 'shadow-xl hover:shadow-2xl',
      headerPadTop: 'pt-10',
      headerFontClasses: 'text-3xl font-black',
      introFontClasses: 'text-sm font-semibold leading-relaxed',
      locationFontClasses: 'text-xs font-bold tracking-wide',
      headerExtraClasses: 'tracking-tight drop-shadow-lg',
      pageOverlayClasses: '',
    },
  },
  {
    id: 'creator',
    label: 'Creator',
    description: 'Deep purple with neon accent — studio-grade feel.',
    tierRequired: 'creator',
    palette: {
      background: 'bg-gradient-to-b from-indigo-950 to-purple-950',
      headerText: 'text-indigo-50',
      subtleText: 'text-indigo-200/70',
      buttonFilled: 'bg-fuchsia-500 text-white hover:bg-fuchsia-400',
      buttonOutlined: 'border border-indigo-300/50 text-indigo-100 hover:bg-indigo-900/40',
      buttonSoft: 'bg-indigo-900/50 text-indigo-100 hover:bg-indigo-900/70',
      buttonGlass: 'bg-indigo-50/10 backdrop-blur text-indigo-100 border border-indigo-50/20',
      avatarRing: 'ring-fuchsia-500/60',
    },
    design: {
      fontBody: 'font-sans',
      fontHeader: 'font-sans',
      avatarShape: 'rounded-full',
      avatarSize: 'w-28 h-28',
      buttonRadius: 'rounded-2xl',
      defaultButtonStyle: 'filled',
      headerAlign: 'center',
      linkGap: 'gap-3',
      buttonPadding: 'px-4 py-3.5',
      buttonFontClasses: 'text-sm font-bold',
      buttonShadow: 'shadow-[0_8px_24px_-6px_rgba(217,70,239,0.35)] hover:shadow-[0_12px_32px_-6px_rgba(217,70,239,0.55)]',
      headerPadTop: 'pt-10',
      headerFontClasses: 'text-3xl font-black',
      introFontClasses: 'text-sm leading-relaxed',
      locationFontClasses: 'text-[10px] font-bold uppercase tracking-[0.25em]',
      headerExtraClasses: 'tracking-tight',
      pageOverlayClasses: '',
    },
  },
  {
    id: 'music',
    label: 'Music / DJ',
    description: 'Moody black with hot magenta pulses.',
    tierRequired: 'creator',
    palette: {
      background: 'bg-black',
      headerText: 'text-white',
      subtleText: 'text-pink-200/70',
      buttonFilled: 'bg-pink-500 text-white hover:bg-pink-400',
      buttonOutlined: 'border border-pink-500/60 text-pink-100 hover:bg-pink-500/10',
      buttonSoft: 'bg-pink-500/15 text-pink-100 hover:bg-pink-500/25',
      buttonGlass: 'bg-white/10 backdrop-blur text-white border border-white/20',
      avatarRing: 'ring-pink-500/70',
    },
    design: {
      fontBody: 'font-mono',
      fontHeader: 'font-mono',
      avatarShape: 'rounded-none',
      avatarSize: 'w-24 h-24',
      buttonRadius: 'rounded-none',
      defaultButtonStyle: 'outlined',
      headerAlign: 'left',
      linkGap: 'gap-2',
      buttonPadding: 'px-4 py-3.5',
      buttonFontClasses: 'text-xs font-bold uppercase tracking-[0.25em]',
      buttonShadow: 'shadow-[0_0_20px_-4px_rgba(236,72,153,0.5)]',
      headerPadTop: 'pt-10',
      headerFontClasses: 'text-2xl font-black uppercase',
      introFontClasses: 'text-xs leading-relaxed',
      locationFontClasses: 'text-[10px] font-bold uppercase tracking-[0.3em]',
      headerExtraClasses: 'tracking-[0.15em]',
      pageOverlayClasses: '',
    },
  },
  {
    id: 'business',
    label: 'Business',
    description: 'Navy + ivory — trusted, polished, corporate-friendly.',
    tierRequired: 'business',
    palette: {
      background: 'bg-stone-50',
      headerText: 'text-blue-950',
      subtleText: 'text-blue-900/60',
      buttonFilled: 'bg-blue-900 text-white hover:bg-blue-800',
      buttonOutlined: 'border border-blue-300 text-blue-900 hover:bg-blue-50',
      buttonSoft: 'bg-blue-100 text-blue-900 hover:bg-blue-200',
      buttonGlass: 'bg-white/70 backdrop-blur text-blue-900 border border-white/50',
      avatarRing: 'ring-blue-200',
    },
    design: {
      fontBody: 'font-serif',
      fontHeader: 'font-serif',
      avatarShape: 'rounded-lg',
      avatarSize: 'w-28 h-28',
      buttonRadius: 'rounded-md',
      defaultButtonStyle: 'filled',
      headerAlign: 'left',
      linkGap: 'gap-2.5',
      buttonPadding: 'px-4 py-3',
      buttonFontClasses: 'text-sm font-semibold',
      buttonShadow: 'shadow-sm hover:shadow-md',
      headerPadTop: 'pt-10',
      headerFontClasses: 'text-2xl font-bold',
      introFontClasses: 'text-sm leading-relaxed',
      locationFontClasses: 'text-xs font-semibold uppercase tracking-wider',
      headerExtraClasses: 'tracking-tight',
      pageOverlayClasses: '',
    },
  },
  {
    id: 'luxury',
    label: 'Luxury',
    description: 'Charcoal + gold leaf — flagship brands only.',
    tierRequired: 'pro',
    palette: {
      background: 'bg-zinc-900',
      headerText: 'text-amber-200',
      subtleText: 'text-amber-200/60',
      buttonFilled: 'bg-amber-300 text-zinc-900 hover:bg-amber-200',
      buttonOutlined: 'border border-amber-300/60 text-amber-200 hover:bg-amber-300/10',
      buttonSoft: 'bg-amber-300/10 text-amber-200 hover:bg-amber-300/20',
      buttonGlass: 'bg-amber-200/10 backdrop-blur text-amber-100 border border-amber-200/30',
      avatarRing: 'ring-amber-300/60',
    },
    design: {
      fontBody: 'font-serif',
      fontHeader: 'font-serif',
      avatarShape: 'rounded-full',
      avatarSize: 'w-28 h-28',
      buttonRadius: 'rounded-none',
      defaultButtonStyle: 'outlined',
      headerAlign: 'center',
      linkGap: 'gap-3.5',
      buttonPadding: 'px-6 py-4',
      buttonFontClasses: 'text-[11px] font-semibold uppercase tracking-[0.35em]',
      buttonShadow: 'shadow-none',
      headerPadTop: 'pt-14',
      headerFontClasses: 'text-3xl font-light',
      introFontClasses: 'text-xs italic leading-relaxed',
      locationFontClasses: 'text-[10px] uppercase tracking-[0.4em]',
      headerExtraClasses: 'tracking-[0.2em]',
      pageOverlayClasses: '',
    },
  },
];

/** The default theme id — used whenever a stored id is unknown or locked. */
export const DEFAULT_LINK_PAGE_THEME_ID = 'minimal';

const THEMES_BY_ID: Record<string, LinkPageThemeDefinition> = Object.fromEntries(
  LINK_PAGE_THEMES.map((t) => [t.id, t]),
);

/** Return a theme definition, falling back to the default if unknown. */
export function getThemeDefinition(id: string): LinkPageThemeDefinition {
  return THEMES_BY_ID[id] ?? THEMES_BY_ID[DEFAULT_LINK_PAGE_THEME_ID]!;
}

/** Return the tierRequired stored on a theme, or 'free' when unknown. */
export function themeTier(id: string): LinkPageTier {
  return THEMES_BY_ID[id]?.tierRequired ?? 'free';
}

/**
 * Should the renderer honour this theme id for a viewer whose owner
 * is at the given tier? If false, the renderer falls back to the
 * default theme — never leaks a premium theme on a lapsed page.
 */
export function isThemeAllowed(id: string, ownerTier: LinkPageTier): boolean {
  const required = themeTier(id);
  return tierRank(ownerTier) >= tierRank(required);
}

/** Derive a Link Page tier from a capability predicate.
 *  Ordered highest → lowest; the first matching cap wins. */
export function tierFromCapabilities(
  has: (cap: 'link_page_pro' | 'link_page_business' | 'link_page_creator') => boolean,
): LinkPageTier {
  if (has('link_page_pro')) return 'pro';
  if (has('link_page_business')) return 'business';
  if (has('link_page_creator')) return 'creator';
  return 'free';
}

function tierRank(t: LinkPageTier): number {
  switch (t) {
    case 'free': return 0;
    case 'creator': return 1;
    case 'business': return 2;
    case 'pro': return 3;
  }
}

export function toStoredTheme(id: string): LinkPageTheme {
  const def = getThemeDefinition(id);
  return { id: def.id, tierRequired: def.tierRequired };
}
