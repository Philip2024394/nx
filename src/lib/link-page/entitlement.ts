/**
 * NEX Link Page — entitlement adapter.
 *
 * The app's canonical entitlement resolver (src/lib/billing/entitlement.ts)
 * is explicitly provisional and always returns the Free plan with
 * `billingActive: false`. Link Page therefore ships with every signed-in
 * owner at tier 'free'. Premium themes still render in the gallery but
 * `isThemeAllowed()` falls back to the default theme on render for any
 * owner below the theme's tierRequired — the renderer never leaks a
 * premium theme on a lapsed page.
 *
 * When the entitlement model is wired to Stripe-confirmed capability
 * grants (separate owner-authorised workstream), this adapter is the
 * single point that needs to change — swap the implementation to read
 * `byCapability['link_page_pro' | 'link_page_business' | 'link_page_creator']`
 * from the entitlement snapshot.
 */
import type { LinkPageTier } from './themes.ts';
import { tierFromCapabilities } from './themes.ts';

/** Predicate the Link Page module uses to resolve the owner's tier. */
export type LinkPageCapabilityPredicate = (
  cap: 'link_page_pro' | 'link_page_business' | 'link_page_creator',
) => boolean;

/**
 * Current build: every owner is Free. Returned predicate always returns
 * false for every Link Page capability. Replace this function body once
 * the entitlement resolver reads confirmed grants.
 */
export function linkPageCapabilityPredicateForOwner(_ownerUserId: string): LinkPageCapabilityPredicate {
  return () => false;
}

/** Convenience wrapper — returns the owner's Link Page tier. */
export function linkPageTierForOwner(ownerUserId: string): LinkPageTier {
  return tierFromCapabilities(linkPageCapabilityPredicateForOwner(ownerUserId));
}

/**
 * Per-tier soft cap on the number of links an owner may keep on their
 * Link Page. Enforced server-side on POST /api/link-page/links; the
 * hard safety ceiling (LINK_PAGE_LIMITS.MAX_LINKS_PER_PAGE = 50) still
 * applies to every tier.
 */
export function maxLinksForTier(tier: LinkPageTier): number {
  switch (tier) {
    case 'free': return 5;
    case 'creator': return 25;
    case 'business': return 50;
    case 'pro': return 50;
  }
}
