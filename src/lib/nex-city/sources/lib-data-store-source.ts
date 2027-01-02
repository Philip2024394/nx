/**
 * NEX City v3 — default product source, reading the canonical NEX shop
 * records out of `data/store.json` via `listProductsByShop`.
 *
 * Contract:
 *
 *   • Only PUBLISHED products (`published: true`) are surfaced. Drafts
 *     and paused products remain invisible to the city.
 *   • `productHref` resolves to the merchant's canonical slug route
 *     `/<slug>/p/<productId>`. When the merchant has no slug yet, we
 *     safely fall back to the placement entrance — we never invent a URL.
 *   • `isDemo: false` on every record — real catalogue entries only.
 *
 * This adapter does NOT read placement-specific settings beyond
 * `placement.businessId`. Future per-placement filters (e.g. hide one
 * product from the city but keep it on the real shop) would live on
 * the placement row, not inside this adapter — keeping the adapter
 * boundary stable.
 */

import type { CityMerchantPlacement } from '../types.ts';
import { getUser, listProductsByShop } from '../../data/store.ts';
import {
  buildKeywordIndex,
  type CityIndexedProduct,
  type MerchantProductSource,
} from '../product-source.ts';

export const LIB_DATA_STORE_SOURCE_ID = 'lib-data-store' as const;

export const libDataStoreProductSource: MerchantProductSource = {
  id: LIB_DATA_STORE_SOURCE_ID,
  async loadForPlacement(
    placement: CityMerchantPlacement,
  ): Promise<CityIndexedProduct[]> {
    const products = await listProductsByShop(placement.businessId, {
      onlyPublished: true,
    });
    if (products.length === 0) return [];

    const user = await getUser(placement.businessId);
    const slug = user?.slug ?? null;
    const entranceHref =
      `/nex-city/shop/${placement.businessId}` +
      `?placementId=${encodeURIComponent(placement.id)}`;

    return products.map((p): CityIndexedProduct => {
      const productHref = slug
        ? `/${encodeURIComponent(slug)}/p/${encodeURIComponent(p.id)}`
        : entranceHref;
      return {
        id: p.id,
        placementId: placement.id,
        businessId: placement.businessId,
        name: p.name,
        tagline: '',
        description: p.description ?? '',
        priceMinor: p.priceMinor,
        currency: p.currency ?? 'GBP',
        imageUrl: p.images?.[0] ?? null,
        productHref,
        isDemo: false,
        keywords: buildKeywordIndex(p.name, p.description, p.sku ?? ''),
        // Channel plumbing (sealed 2027-01-02) — forward the merchant's
        // declared commercial modes unchanged so the city layer can
        // render per-channel facets (price / MOQ / dropship destinations)
        // without a second read of the product store. Null = not set,
        // which the eligibility library treats as retail-only.
        commercialModes: p.commercialModes ?? null,
        stockStatus: p.stockStatus ?? null,
      };
    });
  },
};
