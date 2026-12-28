/**
 * NEX Link Page — server-only entitlement loader.
 *
 * Runs on route entry; hydrates the per-owner tier memo that the
 * client-safe `./entitlement.ts` accessors read from. Deny-defaults on
 * any error so a missing env var / unapplied migration cannot leak Pro.
 */
import 'server-only';
import type { LinkPageTier } from './themes.ts';
import { tierFromCapabilities } from './themes.ts';
import { writeCachedTier } from './entitlement-cache.ts';
import { capabilityPredicateForOwner } from '@/lib/server/entitlement-reader';
import {
  predicateFromGrants,
} from '@/lib/server/entitlement-reader-pure';
import type { EntitlementGrantRow } from '@/lib/server/entitlement-reader-pure';
import type { CapabilityCode } from '@/lib/billing/capabilities';
import type { LinkPageCapabilityPredicate } from './entitlement.ts';

if (typeof window !== 'undefined') {
  throw new Error('server_only_module_imported_in_browser');
}

/**
 * Hydrate the tier memo for one owner. Call at route entry. Returns the
 * tier so the caller can use it directly. Deny-defaults on failure.
 */
export async function loadLinkPageTierForOwner(ownerUserId: string): Promise<LinkPageTier> {
  try {
    const pred = await capabilityPredicateForOwner(ownerUserId);
    const tier = tierFromCapabilities(adaptPredicate(pred));
    writeCachedTier(ownerUserId, tier);
    return tier;
  } catch {
    writeCachedTier(ownerUserId, 'free');
    return 'free';
  }
}

/**
 * Pure helper — build the Link Page tier for a known grant set. Used by
 * tests and by the universal entitlement resolver when it already has
 * the rows in hand.
 */
export function linkPageTierFromGrants(
  grants: Pick<EntitlementGrantRow, 'capability_code' | 'state' | 'active_until'>[],
): LinkPageTier {
  const pred = predicateFromGrants(grants);
  return tierFromCapabilities(adaptPredicate(pred));
}

/** Build a Link Page predicate for a known grant set. */
export function linkPagePredicateFromGrants(
  grants: Pick<EntitlementGrantRow, 'capability_code' | 'state' | 'active_until'>[],
): LinkPageCapabilityPredicate {
  const pred = predicateFromGrants(grants);
  return adaptPredicate(pred);
}

function adaptPredicate(
  pred: (cap: CapabilityCode) => boolean,
): LinkPageCapabilityPredicate {
  // Link Page caps ('link_page_pro' | '_business' | '_creator') are a
  // subset of CapabilityCode, so the inbound predicate already accepts
  // every value this adapter will pass to it.
  return (cap) => pred(cap);
}
