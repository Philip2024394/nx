/**
 * NEX Link Page — button colour + effect catalogue.
 *
 * Owner directive 2026-12-26: "activate button color so user can change
 * their button color. Give basic colors free with more 3D effect on paid."
 *
 * Two orthogonal axes:
 *
 *   • `buttonColor`  — a sealed palette-token id persisted on
 *     `LinkPage.buttonColor`. Replaces the theme's built-in button
 *     chrome for each of the four style variants (filled / outlined /
 *     soft / glass). ALL colours are available on the free tier.
 *     Null/absent = keep the theme's own palette.
 *
 *   • `buttonEffect` — a sealed depth-token id persisted on
 *     `LinkPage.buttonEffect`. An *additive* set of Tailwind utility
 *     classes applied on top of the button chrome. 'flat' is free;
 *     the 3D variants require Creator+ tier.
 *
 * Both fields are optional and independent. Legacy pages that have
 * never touched either continue to render identically (null → theme
 * default). Entitlement is a second, independent capability check: a
 * larger link quota does NOT automatically unlock the 3D effects, and
 * vice versa — matching the sealed "visual styles are a separate
 * package entitlement" rule from the owner directives.
 *
 * Renderer contract: BOTH the editor preview and the public page MUST
 * call `resolveButtonEffect(stored, tier)` so that a lapsed owner
 * never leaks a paid 3D effect on their public URL. Colour has no
 * entitlement gate — the resolver returns the stored colour (or null)
 * as-is.
 *
 * Only Tailwind utility class strings are emitted — no inline styles,
 * no runtime stylesheet, no raw hex on the wire (keeps the public
 * renderer's XSS surface at exactly zero).
 */
import type { LinkButtonStyle, LinkPageTheme } from './types.ts';
import type { LinkPageTier } from './themes.ts';
import { getThemeDefinition } from './themes.ts';

/* ---------------------------------------------------------------- *
 *  Colour catalogue
 * ---------------------------------------------------------------- */

export type LinkPageButtonColor =
  | 'slate'
  | 'black'
  | 'red'
  | 'orange'
  | 'amber'
  | 'emerald'
  | 'teal'
  | 'cyan'
  | 'blue'
  | 'indigo'
  | 'purple'
  | 'pink'
  | 'rose'
  | 'white';

/**
 * Per-colour chrome. One record per button style variant so the
 * renderer composes class strings without any string munging.
 */
export interface ButtonColorChrome {
  filled: string;
  outlined: string;
  soft: string;
  glass: string;
}

export interface LinkPageButtonColorDefinition {
  id: LinkPageButtonColor;
  label: string;
  /** Preview swatch background utility for the editor picker. */
  swatch: string;
  /** Tailwind class set per style variant. */
  chrome: ButtonColorChrome;
}

/**
 * Sealed colour catalogue. Order is the picker render order; keep it
 * stable so saved pages don't drift when new colours are added.
 *
 * Every chrome entry is a hand-verified Tailwind class string — if a
 * class is not emitted somewhere in this file or in a sibling
 * src/lib/link-page module, the JIT won't generate it. Do not build
 * these strings dynamically.
 */
export const LINK_PAGE_BUTTON_COLORS: readonly LinkPageButtonColorDefinition[] = [
  {
    id: 'slate',
    label: 'Slate',
    swatch: 'bg-slate-600',
    chrome: {
      filled: 'bg-slate-700 text-white hover:bg-slate-800',
      outlined: 'border border-slate-400 text-slate-800 hover:bg-slate-50',
      soft: 'bg-slate-200 text-slate-900 hover:bg-slate-300',
      glass: 'bg-slate-500/20 backdrop-blur text-white border border-slate-300/40',
    },
  },
  {
    id: 'black',
    label: 'Black',
    swatch: 'bg-neutral-900',
    chrome: {
      filled: 'bg-neutral-900 text-white hover:bg-neutral-800',
      outlined: 'border border-neutral-400 text-neutral-900 hover:bg-neutral-50',
      soft: 'bg-neutral-200 text-neutral-900 hover:bg-neutral-300',
      glass: 'bg-neutral-900/20 backdrop-blur text-white border border-neutral-300/40',
    },
  },
  {
    id: 'red',
    label: 'Red',
    swatch: 'bg-red-600',
    chrome: {
      filled: 'bg-red-600 text-white hover:bg-red-700',
      outlined: 'border border-red-500 text-red-700 hover:bg-red-50',
      soft: 'bg-red-100 text-red-900 hover:bg-red-200',
      glass: 'bg-red-500/20 backdrop-blur text-white border border-red-300/40',
    },
  },
  {
    id: 'orange',
    label: 'Orange',
    swatch: 'bg-orange-500',
    chrome: {
      filled: 'bg-orange-500 text-white hover:bg-orange-600',
      outlined: 'border border-orange-500 text-orange-700 hover:bg-orange-50',
      soft: 'bg-orange-100 text-orange-900 hover:bg-orange-200',
      glass: 'bg-orange-500/20 backdrop-blur text-white border border-orange-300/40',
    },
  },
  {
    id: 'amber',
    label: 'Amber',
    swatch: 'bg-amber-500',
    chrome: {
      filled: 'bg-amber-500 text-amber-950 hover:bg-amber-600',
      outlined: 'border border-amber-500 text-amber-800 hover:bg-amber-50',
      soft: 'bg-amber-100 text-amber-900 hover:bg-amber-200',
      glass: 'bg-amber-400/20 backdrop-blur text-white border border-amber-300/40',
    },
  },
  {
    id: 'emerald',
    label: 'Emerald',
    swatch: 'bg-emerald-600',
    chrome: {
      filled: 'bg-emerald-600 text-white hover:bg-emerald-700',
      outlined: 'border border-emerald-500 text-emerald-700 hover:bg-emerald-50',
      soft: 'bg-emerald-100 text-emerald-900 hover:bg-emerald-200',
      glass: 'bg-emerald-500/20 backdrop-blur text-white border border-emerald-300/40',
    },
  },
  {
    id: 'teal',
    label: 'Teal',
    swatch: 'bg-teal-600',
    chrome: {
      filled: 'bg-teal-600 text-white hover:bg-teal-700',
      outlined: 'border border-teal-500 text-teal-700 hover:bg-teal-50',
      soft: 'bg-teal-100 text-teal-900 hover:bg-teal-200',
      glass: 'bg-teal-500/20 backdrop-blur text-white border border-teal-300/40',
    },
  },
  {
    id: 'cyan',
    label: 'Cyan',
    swatch: 'bg-cyan-500',
    chrome: {
      filled: 'bg-cyan-500 text-white hover:bg-cyan-600',
      outlined: 'border border-cyan-500 text-cyan-700 hover:bg-cyan-50',
      soft: 'bg-cyan-100 text-cyan-900 hover:bg-cyan-200',
      glass: 'bg-cyan-500/20 backdrop-blur text-white border border-cyan-300/40',
    },
  },
  {
    id: 'blue',
    label: 'Blue',
    swatch: 'bg-blue-600',
    chrome: {
      filled: 'bg-blue-600 text-white hover:bg-blue-700',
      outlined: 'border border-blue-500 text-blue-700 hover:bg-blue-50',
      soft: 'bg-blue-100 text-blue-900 hover:bg-blue-200',
      glass: 'bg-blue-500/20 backdrop-blur text-white border border-blue-300/40',
    },
  },
  {
    id: 'indigo',
    label: 'Indigo',
    swatch: 'bg-indigo-600',
    chrome: {
      filled: 'bg-indigo-600 text-white hover:bg-indigo-700',
      outlined: 'border border-indigo-500 text-indigo-700 hover:bg-indigo-50',
      soft: 'bg-indigo-100 text-indigo-900 hover:bg-indigo-200',
      glass: 'bg-indigo-500/20 backdrop-blur text-white border border-indigo-300/40',
    },
  },
  {
    id: 'purple',
    label: 'Purple',
    swatch: 'bg-purple-600',
    chrome: {
      filled: 'bg-purple-600 text-white hover:bg-purple-700',
      outlined: 'border border-purple-500 text-purple-700 hover:bg-purple-50',
      soft: 'bg-purple-100 text-purple-900 hover:bg-purple-200',
      glass: 'bg-purple-500/20 backdrop-blur text-white border border-purple-300/40',
    },
  },
  {
    id: 'pink',
    label: 'Pink',
    swatch: 'bg-pink-500',
    chrome: {
      filled: 'bg-pink-500 text-white hover:bg-pink-600',
      outlined: 'border border-pink-500 text-pink-700 hover:bg-pink-50',
      soft: 'bg-pink-100 text-pink-900 hover:bg-pink-200',
      glass: 'bg-pink-500/20 backdrop-blur text-white border border-pink-300/40',
    },
  },
  {
    id: 'rose',
    label: 'Rose',
    swatch: 'bg-rose-500',
    chrome: {
      filled: 'bg-rose-500 text-white hover:bg-rose-600',
      outlined: 'border border-rose-500 text-rose-700 hover:bg-rose-50',
      soft: 'bg-rose-100 text-rose-900 hover:bg-rose-200',
      glass: 'bg-rose-500/20 backdrop-blur text-white border border-rose-300/40',
    },
  },
  {
    id: 'white',
    label: 'White',
    swatch: 'bg-white border border-ink-200',
    chrome: {
      filled: 'bg-white text-ink-900 hover:bg-ink-50 border border-ink-200',
      outlined: 'border border-white text-white hover:bg-white/10',
      soft: 'bg-white/90 text-ink-900 hover:bg-white',
      glass: 'bg-white/30 backdrop-blur text-white border border-white/60',
    },
  },
];

const COLORS_BY_ID: Record<LinkPageButtonColor, LinkPageButtonColorDefinition> =
  Object.fromEntries(LINK_PAGE_BUTTON_COLORS.map((c) => [c.id, c])) as Record<
    LinkPageButtonColor,
    LinkPageButtonColorDefinition
  >;

/**
 * Return the chrome strings a given colour token produces, or null if
 * the token is absent/unknown (renderer then falls back to the theme
 * palette). Keeps the renderer branch-free.
 */
export function getButtonColorChrome(
  id: LinkPageButtonColor | null | undefined,
): ButtonColorChrome | null {
  if (!id) return null;
  return COLORS_BY_ID[id]?.chrome ?? null;
}

/* ---------------------------------------------------------------- *
 *  Effect catalogue
 * ---------------------------------------------------------------- */

export type LinkPageButtonEffect =
  | 'flat'
  | 'raised'
  | 'deep'
  | 'glow';

export interface LinkPageButtonEffectDefinition {
  id: LinkPageButtonEffect;
  label: string;
  /** One-line hint rendered under the preview tile. */
  description: string;
  tierRequired: LinkPageTier;
  /** Additive Tailwind utility classes applied on top of the chrome. */
  classes: string;
}

/**
 * Sealed effect catalogue. 'flat' is free (no extra depth); the three
 * 3D variants require Creator+. New effects belong here, not scattered
 * through the renderer.
 *
 * All three paid effects are additive shadow/ring treatments — they
 * overlay the chrome instead of replacing it, so a colour choice +
 * effect combine predictably.
 */
export const LINK_PAGE_BUTTON_EFFECTS: readonly LinkPageButtonEffectDefinition[] = [
  {
    id: 'flat',
    label: 'Flat',
    description: 'Clean, no extra depth. The default.',
    tierRequired: 'free',
    classes: '',
  },
  {
    id: 'raised',
    label: 'Raised 3D',
    description: 'Soft drop shadow lifts the button off the page.',
    tierRequired: 'creator',
    classes: 'shadow-lg hover:shadow-xl ring-1 ring-black/5',
  },
  {
    id: 'deep',
    label: 'Deep 3D',
    description: 'Heavier shadow — prominent, tactile buttons.',
    tierRequired: 'creator',
    classes: 'shadow-2xl hover:shadow-[0_18px_40px_-10px_rgba(0,0,0,0.45)] ring-1 ring-black/10',
  },
  {
    id: 'glow',
    label: 'Neon glow',
    description: 'Soft coloured halo around the button edge.',
    tierRequired: 'creator',
    classes: 'shadow-[0_0_24px_rgba(255,255,255,0.35)] hover:shadow-[0_0_32px_rgba(255,255,255,0.55)] ring-1 ring-white/30',
  },
];

export const DEFAULT_BUTTON_EFFECT: LinkPageButtonEffect = 'flat';

const EFFECTS_BY_ID: Record<LinkPageButtonEffect, LinkPageButtonEffectDefinition> =
  Object.fromEntries(LINK_PAGE_BUTTON_EFFECTS.map((e) => [e.id, e])) as Record<
    LinkPageButtonEffect,
    LinkPageButtonEffectDefinition
  >;

export function getButtonEffectDefinition(
  id: LinkPageButtonEffect | null | undefined,
): LinkPageButtonEffectDefinition {
  if (!id) return EFFECTS_BY_ID[DEFAULT_BUTTON_EFFECT];
  return EFFECTS_BY_ID[id] ?? EFFECTS_BY_ID[DEFAULT_BUTTON_EFFECT];
}

function tierRank(t: LinkPageTier): number {
  switch (t) {
    case 'free': return 0;
    case 'creator': return 1;
    case 'business': return 2;
    case 'pro': return 3;
  }
}

/** True when a given owner tier may apply this effect. */
export function isButtonEffectAllowed(
  id: LinkPageButtonEffect,
  ownerTier: LinkPageTier,
): boolean {
  return tierRank(ownerTier) >= tierRank(getButtonEffectDefinition(id).tierRequired);
}

/**
 * Collapse a stored effect to the effect the renderer should actually
 * use for `ownerTier`. Below the required tier → 'flat' so a public
 * page never leaks a paid effect from a lapsed owner. Returns a sealed
 * id, never null.
 */
export function resolveButtonEffect(
  stored: LinkPageButtonEffect | null | undefined,
  ownerTier: LinkPageTier,
): LinkPageButtonEffect {
  const id = stored ?? DEFAULT_BUTTON_EFFECT;
  if (!isButtonEffectAllowed(id, ownerTier)) return DEFAULT_BUTTON_EFFECT;
  return id;
}

/* ---------------------------------------------------------------- *
 *  Brightness shade — lighter / darker adjustment on the chrome.
 *
 *  Owner directive 2026-12-30: the button-colour picker gains a
 *  lighter/darker scale bar so an owner can nudge a sealed palette
 *  colour without expanding the catalogue to every HSL variant. The
 *  value is a signed integer in [-50, +50] stored on
 *  `LinkPage.buttonColorShade`. Rendering applies it as a CSS
 *  `filter: brightness()` — the chrome class set is never mutated, so
 *  the sealed Tailwind-token surface stays intact.
 *
 *  Why a filter instead of a new palette: it preserves gradient /
 *  ring / shadow interactions on the existing chrome without
 *  introducing per-colour variants, and it inherits onto nested
 *  elements (icons, text) so the whole button lightens / darkens
 *  together. The filter is clamped at 50–150% so the extremes stay
 *  legible on any theme.
 * ---------------------------------------------------------------- */

export const BUTTON_SHADE_MIN = -50;
export const BUTTON_SHADE_MAX = 50;
export const DEFAULT_BUTTON_SHADE = 0;

/** Normalise an owner-stored shade into the clamp range. Non-numbers
 *  and null collapse to 0 so the renderer never emits a broken filter. */
export function normaliseButtonShade(stored: number | null | undefined): number {
  if (stored == null || !Number.isFinite(stored)) return 0;
  const n = Math.round(stored);
  if (n < BUTTON_SHADE_MIN) return BUTTON_SHADE_MIN;
  if (n > BUTTON_SHADE_MAX) return BUTTON_SHADE_MAX;
  return n;
}

/** CSS `filter` string for an owner shade value. Shade 0 returns ''
 *  so the renderer can skip the style attribute entirely. */
export function buttonShadeFilter(shade: number): string {
  if (shade === 0) return '';
  // Map -50..+50 → 0.5..1.5 brightness.
  const brightness = (100 + shade) / 100;
  return `brightness(${brightness.toFixed(2)})`;
}

/* ---------------------------------------------------------------- *
 *  Animation catalogue
 *
 *  Owner directive 2026-12-30: "dropdown for button animations — like
 *  floating buttons, dancing buttons, and any other animation effects
 *  we can add for the buttons." Subtle motions ('float', 'pulse',
 *  'bounce') are free on every tier; attention-grabbing motions
 *  ('dance', 'wiggle', 'shake') are Creator+ so a free page cannot
 *  overwhelm visitors with movement. 'none' is the free default.
 *
 *  The renderer applies a single utility class per animation plus a
 *  stylesheet (defined once in LivePreview / LinkPageView) that
 *  declares the matching keyframes. Classes are stable sealed tokens so
 *  the Tailwind JIT emits them.
 * ---------------------------------------------------------------- */

export type LinkPageButtonAnimation =
  | 'none'
  | 'float'
  | 'pulse'
  | 'bounce'
  | 'dance'
  | 'wiggle'
  | 'shake';

export interface LinkPageButtonAnimationDefinition {
  id: LinkPageButtonAnimation;
  label: string;
  description: string;
  tierRequired: LinkPageTier;
  /** Utility class name applied to each button. The keyframes behind
   *  these class names live inline on the preview surface so Tailwind
   *  purge never drops them. */
  className: string;
}

export const LINK_PAGE_BUTTON_ANIMATIONS: readonly LinkPageButtonAnimationDefinition[] = [
  {
    id: 'none',
    label: 'None',
    description: 'No motion — the default.',
    tierRequired: 'free',
    className: '',
  },
  {
    id: 'float',
    label: 'Floating',
    description: 'A gentle vertical drift, like the buttons are breathing.',
    tierRequired: 'free',
    className: 'nex-anim-float',
  },
  {
    id: 'pulse',
    label: 'Pulse',
    description: 'A slow soft heartbeat scale.',
    tierRequired: 'free',
    className: 'nex-anim-pulse',
  },
  {
    id: 'bounce',
    label: 'Bounce',
    description: 'A short hop every few seconds.',
    tierRequired: 'free',
    className: 'nex-anim-bounce',
  },
  {
    id: 'dance',
    label: 'Dance',
    description: 'Playful horizontal sway.',
    tierRequired: 'creator',
    className: 'nex-anim-dance',
  },
  {
    id: 'wiggle',
    label: 'Wiggle',
    description: 'Small continuous rotation jiggle.',
    tierRequired: 'creator',
    className: 'nex-anim-wiggle',
  },
  {
    id: 'shake',
    label: 'Shake',
    description: 'Sharp side-to-side shimmy — attention-grabbing.',
    tierRequired: 'creator',
    className: 'nex-anim-shake',
  },
];

export const DEFAULT_BUTTON_ANIMATION: LinkPageButtonAnimation = 'none';

const ANIMATIONS_BY_ID: Record<LinkPageButtonAnimation, LinkPageButtonAnimationDefinition> =
  Object.fromEntries(LINK_PAGE_BUTTON_ANIMATIONS.map((a) => [a.id, a])) as Record<
    LinkPageButtonAnimation,
    LinkPageButtonAnimationDefinition
  >;

export function getButtonAnimationDefinition(
  id: LinkPageButtonAnimation | null | undefined,
): LinkPageButtonAnimationDefinition {
  if (!id) return ANIMATIONS_BY_ID[DEFAULT_BUTTON_ANIMATION];
  return ANIMATIONS_BY_ID[id] ?? ANIMATIONS_BY_ID[DEFAULT_BUTTON_ANIMATION];
}

/** True when a given owner tier may apply this animation. */
export function isButtonAnimationAllowed(
  id: LinkPageButtonAnimation,
  ownerTier: LinkPageTier,
): boolean {
  return tierRank(ownerTier) >= tierRank(getButtonAnimationDefinition(id).tierRequired);
}

/** Collapse to 'none' for lapsed owners. Mirror of `resolveButtonEffect`. */
export function resolveButtonAnimation(
  stored: LinkPageButtonAnimation | null | undefined,
  ownerTier: LinkPageTier,
): LinkPageButtonAnimation {
  const id = stored ?? DEFAULT_BUTTON_ANIMATION;
  if (!isButtonAnimationAllowed(id, ownerTier)) return DEFAULT_BUTTON_ANIMATION;
  return id;
}

/* ---------------------------------------------------------------- *
 *  Compose helper — single source of truth for the renderer.
 * ---------------------------------------------------------------- */

/**
 * Return the full class string the renderer should apply to one link
 * button, composing (in order):
 *
 *   1. theme/palette chrome for the chosen button style variant
 *      (overridden by `buttonColor` when set)
 *   2. effect classes (downgraded to 'flat' if `ownerTier` is below
 *      the effect's `tierRequired`)
 *
 * Caller passes the *resolved* button style (fallback to
 * `theme.design.defaultButtonStyle` done in the calling renderer, as
 * today). The returned string never contains inline styles or raw
 * hex — it is always composed from sealed Tailwind tokens.
 */
export function composeButtonChromeClass(args: {
  themeId: LinkPageTheme['id'] | string;
  buttonStyle: LinkButtonStyle;
  buttonColor: LinkPageButtonColor | null | undefined;
  buttonEffect: LinkPageButtonEffect | null | undefined;
  ownerTier: LinkPageTier;
}): string {
  const theme = getThemeDefinition(args.themeId);
  const overrideChrome = getButtonColorChrome(args.buttonColor);
  const chrome = overrideChrome
    ? overrideChrome[args.buttonStyle]
    : themePaletteFor(theme.palette, args.buttonStyle);
  const effect = resolveButtonEffect(args.buttonEffect, args.ownerTier);
  const effectClasses = getButtonEffectDefinition(effect).classes;
  return effectClasses ? `${chrome} ${effectClasses}` : chrome;
}

function themePaletteFor(
  palette: {
    buttonFilled: string;
    buttonOutlined: string;
    buttonSoft: string;
    buttonGlass: string;
  },
  style: LinkButtonStyle,
): string {
  switch (style) {
    case 'outlined': return palette.buttonOutlined;
    case 'soft':     return palette.buttonSoft;
    case 'glass':    return palette.buttonGlass;
    case 'filled':
    default:         return palette.buttonFilled;
  }
}
