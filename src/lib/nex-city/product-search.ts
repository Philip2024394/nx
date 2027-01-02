/**
 * NEX City v3 — keyword search over city placements + their products.
 *
 * Replaces the homepage mock composer (src/app/(chassis)/nex-city/
 * page.tsx) with real search results backed by the merchant product
 * source registry.
 *
 * Ranking (deterministic, transparent — §4 doctrine):
 *   • +3 per term that appears in the product name.
 *   • +2 per term that appears in the keyword index.
 *   • +1 per term that appears in the business display name.
 *   • Per-placement score = sum over its matching products.
 *   • Placements sort by score desc; within the same score, by
 *     `organicRank` ascending (lower number = higher shelf slot —
 *     preserving small-business fairness §4).
 *
 * No score boosting for paid placements. Promotional visibility, when
 * it lands, will be rendered as a clearly-flagged separate strip, not
 * as a thumb on the organic scale (see doctrine §4 — transparent).
 */

import type { CityMerchantPlacement } from './types.ts';
import { listPlacements } from './store.ts';
import { getUser } from '../data/store.ts';
import { expandQuery } from './synonyms.ts';
import {
  getProductSource,
  type CityIndexedProduct,
} from './product-source.ts';
import { ensureProductSourcesRegistered } from './sources/index.ts';
import {
  filterByDestination,
  type CommercialDestination,
} from '../commerce/eligibility.ts';

export interface CitySearchBusiness {
  id: string;
  /** Null when the business has not claimed a public slug yet — UI must
   *  not fabricate one. Callers link to the entrance instead. */
  slug: string | null;
  displayName: string;
}

export interface CitySearchHit {
  placement: CityMerchantPlacement;
  business: CitySearchBusiness | null;
  matchingProducts: CityIndexedProduct[];
  score: number;
  /** True if every matching product is a demo catalogue entry. UI can
   *  surface the honest "Demo" marker at the placement level too. */
  isDemoOnly: boolean;
}

export interface CitySearchOptions {
  /** When set, restrict results to placements on streets belonging to
   *  this district slug. Null-street placements are excluded. */
  districtSlug?: string | null;
  /** Hard cap on the number of placements returned. Defaults to 24. */
  limit?: number;
  /** ISO-2 country filter — forwarded to `listPlacements` so the city
   *  search honours the header country flag. Null/undefined = all. */
  country?: string;
  /**
   * Commercial-channel filter. When set, only products eligible for the
   * named channel are scored; a placement with zero channel-eligible
   * products drops out of the hit list. When absent, every eligible
   * product is considered (the doctrine "one marketplace, two
   * experiences" default).
   */
  channel?: CommercialDestination;
  /**
   * Allow a blank query. Sealed 2027-01-02 so the channel-homepages
   * (`/nex-city/retail`, `/wholesale`, `/source`) can render every
   * channel-eligible placement without typing. Default `false` preserves
   * the classic "don't show everything" behaviour for the search box.
   */
  allowEmptyQuery?: boolean;
}

/**
 * Execute a full city search for a free-text query.
 *
 * Empty / whitespace-only queries return []. Queries with tokens that
 * no product matches also return [] — we never "show everything" as a
 * fallback, because that would hide the fact that nothing matched.
 */
export async function searchCityShops(
  query: string,
  opts: CitySearchOptions = {},
): Promise<CitySearchHit[]> {
  ensureProductSourcesRegistered();

  const terms = expandQuery(query);
  const emptyQuery = terms.length === 0;
  if (emptyQuery && !opts.allowEmptyQuery) return [];

  const placements = await listPlacements({
    approvedOnly: true,
    country: opts.country,
  });
  const limit = Math.max(1, Math.floor(opts.limit ?? 24));
  const channelFilter = opts.channel
    ? filterByDestination(opts.channel)
    : null;

  const hits: CitySearchHit[] = [];
  for (const placement of placements) {
    if (opts.districtSlug && !placement.streetId) continue;
    // Note: district filtering proper requires the street → district
    // join. We approximate at the adapter layer by excluding unbound
    // placements when a district is requested; the caller may want to
    // post-filter via listStreets for stricter scoping.

    const source = getProductSource(placement.productSourceId);
    if (!source) continue; // unknown source id → skip, never throw

    const allProducts = await source.loadForPlacement(placement);
    // Channel gate — drop products that aren't eligible for the named
    // commercial destination. The eligibility library is pure so this is
    // safe inside a hot loop.
    const products = channelFilter
      ? allProducts.filter(channelFilter)
      : allProducts;
    if (products.length === 0) continue;

    const user = await getUser(placement.businessId);
    const businessName = user?.displayName.toLowerCase() ?? '';

    let placementScore = 0;
    const matching: Array<{ product: CityIndexedProduct; score: number }> = [];
    for (const product of products) {
      // Empty-query mode (channel-homepages) keeps every channel-eligible
      // product so the page can render the catalogue flat. We give each a
      // token score of 1 so the sort-by-score tiebreak still works.
      const score = emptyQuery
        ? 1
        : scoreProduct(product, terms, businessName);
      if (score > 0) {
        matching.push({ product, score });
        placementScore += score;
      }
    }
    if (matching.length === 0) continue;

    matching.sort((a, b) => b.score - a.score);

    hits.push({
      placement,
      business: user
        ? { id: user.id, slug: user.slug, displayName: user.displayName }
        : null,
      matchingProducts: matching.map((m) => m.product),
      score: placementScore,
      isDemoOnly: matching.every((m) => m.product.isDemo),
    });
  }

  hits.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.placement.organicRank - b.placement.organicRank;
  });

  return hits.slice(0, limit);
}

function scoreProduct(
  product: CityIndexedProduct,
  terms: readonly string[],
  businessNameLower: string,
): number {
  const nameLower = product.name.toLowerCase();
  let score = 0;
  for (const term of terms) {
    if (nameLower.includes(term)) score += 3;
    if (product.keywords.some((k) => k.includes(term))) score += 2;
    if (businessNameLower && businessNameLower.includes(term)) score += 1;
  }
  return score;
}
