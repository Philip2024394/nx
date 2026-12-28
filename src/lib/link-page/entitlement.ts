/**
 * NEX Link Page — entitlement adapter (client-safe surface).
 *
 * Pure utility functions callable from client components. The DB-backed
 * grant loading lives in `./entitlement.server.ts` so client bundles do
 * not import `@/lib/server/supabase-admin`.
 *
 * Owner directive 2026-12-28: wire this to the DB-backed grant reader so
 * a Pro-tier subscription from Stripe's confirmed webhook actually
 * unlocks Pro features. The hydration happens server-side; per-request
 * memo in `./entitlement.server.ts`. The sync accessors below read from
 * that memo and deny-default to Free when no hydration has run — a
 * missed hydration NEVER leaks Pro features.
 */
import type { LinkPageTier } from './themes.ts';
import {
  readCachedTier as _readCachedTier,
} from './entitlement-cache.ts';

/** Predicate the Link Page module uses to resolve the owner's tier. */
export type LinkPageCapabilityPredicate = (
  cap: 'link_page_pro' | 'link_page_business' | 'link_page_creator',
) => boolean;

/**
 * Synchronous accessor — reads from the per-owner tier cache populated
 * by `loadLinkPageTierForOwner` in `./entitlement.server.ts`. If no
 * hydration ran, deny-defaults to Free. Callers in hot server paths
 * should hydrate first.
 */
export function linkPageCapabilityPredicateForOwner(
  ownerUserId: string,
): LinkPageCapabilityPredicate {
  const tier = _readCachedTier(ownerUserId);
  return (cap) => {
    switch (cap) {
      case 'link_page_pro': return tier === 'pro';
      case 'link_page_business': return tier === 'pro' || tier === 'business';
      case 'link_page_creator': return tier === 'pro' || tier === 'business' || tier === 'creator';
    }
  };
}

/** Convenience wrapper — reads the cached tier. */
export function linkPageTierForOwner(ownerUserId: string): LinkPageTier {
  return _readCachedTier(ownerUserId);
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
