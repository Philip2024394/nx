/**
 * NEX Link Page — link button layout catalogue.
 *
 * Owner directive 2026-12-26: introduce a Link Button Style system that
 * gives paid accounts additional *presentation* options for their link
 * list without changing the underlying link data.
 *
 *   - Link data (URL, title, category, order, enabled) lives on
 *     `LinkPage.links[]` — never touched by a layout change.
 *   - Layout lives on `LinkPage.linkLayout` — one of the sealed ids in
 *     `LINK_LAYOUTS` below. Null/absent = 'stack' (the free-tier
 *     default), so legacy pages render unchanged.
 *   - Entitlement is a second, independent capability check — owners
 *     who have a larger link quota do NOT automatically unlock paid
 *     layouts, and owners who unlock paid layouts do NOT automatically
 *     get a larger link quota. This matches the owner's directive that
 *     "the number of links and the visual styles [are] two separate
 *     package entitlements".
 *   - The renderer MUST call `resolveLinkLayout(stored, ownerTier)`
 *     and fall back to 'stack' for any owner below the required tier —
 *     we never leak a paid layout on a lapsed page.
 */
import type { LinkLayout } from './types.ts';
import type { LinkPageTier } from './themes.ts';

export interface LinkLayoutDefinition {
  /** Stable layout id — persisted on `LinkPage.linkLayout`. */
  id: LinkLayout;
  /** Human-readable label for the picker. */
  label: string;
  /** Short one-line description surfaced under the preview tile. */
  description: string;
  /** Minimum tier required to apply this layout. */
  tierRequired: LinkPageTier;
  /** Grid orientation — informs the editor's preview thumb only. */
  thumbShape: 'row' | 'two-col' | 'three-col';
}

/**
 * Sealed layout list. Order is the picker render order — simplest first,
 * paid layouts after. Keep the list small: more options = more decision
 * fatigue and a crowded picker. New layouts belong here, not scattered
 * through the renderer.
 */
export const LINK_LAYOUTS: readonly LinkLayoutDefinition[] = [
  {
    id: 'stack',
    label: 'Simple stack',
    description: 'Clean full-width buttons. One per row.',
    tierRequired: 'free',
    thumbShape: 'row',
  },
  {
    id: 'pill',
    label: 'Pill buttons',
    description: 'Rounded horizontal pills with an arrow accent.',
    tierRequired: 'creator',
    thumbShape: 'row',
  },
  {
    id: 'compact',
    label: 'Compact cards',
    description: 'Two-column compact icon + text cards.',
    tierRequired: 'creator',
    thumbShape: 'two-col',
  },
  {
    id: 'icon-grid',
    label: 'Icon grid',
    description: 'Round icon tiles, label below. Three columns.',
    tierRequired: 'business',
    thumbShape: 'three-col',
  },
  {
    id: 'card-grid',
    label: 'Square cards',
    description: 'Square link tiles in a two-column grid.',
    tierRequired: 'pro',
    thumbShape: 'two-col',
  },
  {
    id: 'living-glass',
    label: 'Living Glass',
    description: 'Premium visual touch panels on layered translucent glass.',
    tierRequired: 'free',
    thumbShape: 'two-col',
  },
];

/** The default layout for a page that has never been configured. */
export const DEFAULT_LINK_LAYOUT: LinkLayout = 'stack';

const LAYOUTS_BY_ID: Record<LinkLayout, LinkLayoutDefinition> = Object.fromEntries(
  LINK_LAYOUTS.map((l) => [l.id, l]),
) as Record<LinkLayout, LinkLayoutDefinition>;

/** Return the definition for a layout id, falling back to 'stack' if unknown. */
export function getLinkLayoutDefinition(id: LinkLayout | null | undefined): LinkLayoutDefinition {
  if (!id) return LAYOUTS_BY_ID[DEFAULT_LINK_LAYOUT];
  return LAYOUTS_BY_ID[id] ?? LAYOUTS_BY_ID[DEFAULT_LINK_LAYOUT];
}

function tierRank(t: LinkPageTier): number {
  switch (t) {
    case 'free': return 0;
    case 'creator': return 1;
    case 'business': return 2;
    case 'pro': return 3;
  }
}

/** True when a given owner tier may apply this layout. */
export function isLinkLayoutAllowed(id: LinkLayout, ownerTier: LinkPageTier): boolean {
  return tierRank(ownerTier) >= tierRank(getLinkLayoutDefinition(id).tierRequired);
}

/**
 * Collapse a stored layout to an *effective* layout for the caller's
 * tier. Below the required tier → falls back to 'stack' so a public
 * page never renders a layout the owner is no longer entitled to.
 * Returns the sealed id, never null.
 */
export function resolveLinkLayout(
  stored: LinkLayout | null | undefined,
  ownerTier: LinkPageTier,
): LinkLayout {
  const id = stored ?? DEFAULT_LINK_LAYOUT;
  if (!isLinkLayoutAllowed(id, ownerTier)) return DEFAULT_LINK_LAYOUT;
  return id;
}

/**
 * Layout-specific radius override.
 *
 * Owner directive 2026-12-28: the Square-cards layout must render as
 * genuinely square regardless of the owner's active theme. Other
 * layouts continue to inherit the theme's button radius.
 *
 * The helper is exported (and tested) so the editor preview, the public
 * renderer, and any future preview surface use the same geometry and we
 * can't accidentally drift between them.
 */
export function cardShapeClass(layout: LinkLayout, themeButtonRadius: string): string {
  if (layout === 'card-grid') return 'rounded-none';
  return themeButtonRadius;
}

/** Shape of a single enabled link row as the renderer needs it. */
export interface LayoutRenderInputs {
  /** Theme palette classes — the renderer composes button chrome from these. */
  buttonFilled: string;
  buttonOutlined: string;
  buttonSoft: string;
  buttonGlass: string;
  /** Extra class applied to every link to adapt contrast on busy images. */
  buttonAdaptClass: string;
  /** Design tokens from the active theme design. */
  buttonRadius: string;
  buttonPadding: string;
  buttonFontClasses: string;
  buttonShadow: string;
  linkGap: string;
  /** Default button style when a `LinkEntry.style` is absent. */
  defaultButtonStyle: 'filled' | 'outlined' | 'soft' | 'glass';
}
