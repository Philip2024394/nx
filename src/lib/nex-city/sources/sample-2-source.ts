/**
 * NEX City v3 — Sample 2 demo product source.
 *
 * Owner-authorised (2027-01-01) under these conditions:
 *
 *   • Fires ONLY for the X-Rated Boss businessId
 *     `f2390bfd72c12642eecd6cd6abb68f5f`. Any other placement that
 *     somehow names this source gets an empty list — we do not loan the
 *     Sample 2 catalogue to other merchants.
 *   • Flags every product as `isDemo: true`.
 *   • `productHref` routes back to the placement entrance — NOT to a
 *     non-existent `/x-rated-boss/p/<slug>` page. When X-Rated Boss adds
 *     real products and the placement is re-pointed at the default
 *     adapter, the demo links vanish automatically.
 *   • Reads `src/lib/sample-2/catalogue.ts` unchanged. We do not mutate
 *     or extend the Sample 2 mock here.
 */

import type { CityMerchantPlacement } from '../types.ts';
import {
  SAMPLE_2_PRODUCTS,
  SAMPLE_2_CURRENCY,
} from '../../sample-2/catalogue.ts';
import {
  buildKeywordIndex,
  type CityIndexedProduct,
  type MerchantProductSource,
} from '../product-source.ts';

/**
 * X-Rated Boss — the ONLY merchant authorised to use the Sample 2
 * catalogue as demo product source inside NEX City. Sealed primary key
 * from `data/store.json`.
 */
export const XRATED_BOSS_BUSINESS_ID =
  'f2390bfd72c12642eecd6cd6abb68f5f' as const;

export const SAMPLE_2_SOURCE_ID = 'sample-2' as const;

export const sample2ProductSource: MerchantProductSource = {
  id: SAMPLE_2_SOURCE_ID,
  async loadForPlacement(
    placement: CityMerchantPlacement,
  ): Promise<CityIndexedProduct[]> {
    if (placement.businessId !== XRATED_BOSS_BUSINESS_ID) return [];

    // Safe entrance href — carries placementId so multi-street
    // disambiguation still works.
    const entranceHref =
      `/nex-city/shop/${placement.businessId}` +
      `?placementId=${encodeURIComponent(placement.id)}`;

    return SAMPLE_2_PRODUCTS.map((p) => ({
      id: p.slug,
      placementId: placement.id,
      businessId: placement.businessId,
      name: p.name,
      tagline: p.tagline,
      description: p.description,
      priceMinor: p.priceMinor,
      currency: SAMPLE_2_CURRENCY,
      imageUrl: p.imageDataUrl ?? null,
      productHref: entranceHref,
      isDemo: true,
      keywords: buildKeywordIndex(
        p.name,
        p.tagline,
        p.description,
        ...p.features,
      ),
    }));
  },
};
