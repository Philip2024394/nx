/**
 * NEX City — advanced map marker builder.
 *
 * Sealed 2027-01-02. Joins the HQ-verified placement set with the real
 * business + product records so `/nex-city/map` can paint a living
 * shopping discovery map: pins carry the merchant's actual name,
 * storefront image, first products, opening status, and commercial
 * channels, all honest — never fabricated.
 *
 * Doctrine:
 *   • Only placements with `locationVerified === true`, non-null
 *     real coordinates, and an `approvedBy` signature pin on the map.
 *     `toVerifiedMarkers` in `components/nex-city/verified-markers.ts`
 *     enforces the same invariants for legacy callers.
 *   • NEVER invents anything. Missing tagline → undefined. Missing
 *     product image → preview card paints a gradient. Missing hours →
 *     status 'unknown'. Missing coordinates → marker dropped.
 *   • `channels` reflects the merchant's actual commercial modes (via
 *     `filterByDestination`) so the client-side filter pills tell the
 *     truth — a retail-only merchant never shows under a "Wholesale"
 *     filter.
 */
import type {
  CityEnvironment,
  CityMerchantPlacement,
} from './types.ts';
import { getUser, listProductsByShop } from '../data/store.ts';
import { getAsset, getEnvironment } from './store.ts';
import { computeOpenStatus } from './opening-hours.ts';
import {
  filterByDestination,
  type CommercialDestination,
} from '../commerce/eligibility.ts';
import { displayPriceForChannel } from './channel-display.ts';
import type {
  CityMapMarker,
  CityMapMarkerProduct,
  MarkerChannel,
} from '@/components/nex-city/verified-markers';
import type { Product } from '../types.ts';

/** Human-readable environment category labels — used on the preview card. */
const CATEGORY_LABEL: Record<string, string> = {
  city_street: 'City street',
  shopping_district: 'Shopping district',
  shopping_mall: 'Shopping mall',
  neighbourhood: 'Neighbourhood',
  special_district: 'Special district',
};

const CHANNEL_CANDIDATES: readonly MarkerChannel[] = [
  'retail',
  'wholesale',
  'source',
];

/**
 * Build the enriched `CityMapMarker[]` for the advanced map. Returns
 * only HQ-verified placements with resolvable environment + business.
 * Environments are cached within the call so a shared backdrop is
 * resolved once.
 */
export async function toCityMapMarkers(
  placements: CityMerchantPlacement[],
): Promise<CityMapMarker[]> {
  const envCache = new Map<string, CityEnvironment | null>();
  async function cachedEnv(id: string): Promise<CityEnvironment | null> {
    if (envCache.has(id)) return envCache.get(id) ?? null;
    const e = await getEnvironment(id);
    envCache.set(id, e ?? null);
    return e ?? null;
  }

  const out: CityMapMarker[] = [];

  for (const p of placements) {
    // Invariants — doctrine §4/§5. Drop silently; never invent.
    if (!p.locationVerified) continue;
    if (p.realLatitude == null || p.realLongitude == null) continue;
    if (p.approvedBy == null) continue;

    const env = await cachedEnv(p.environmentId);
    if (!env || !env.isPublished) continue;

    const user = await getUser(p.businessId);
    if (!user) continue;

    // Storefront image priority: HQ-owned asset → first product image → null.
    let shopFrontUrl: string | undefined;
    if (p.streetStorefrontAssetId) {
      const asset = await getAsset(p.streetStorefrontAssetId);
      if (asset?.url) shopFrontUrl = asset.url;
    }

    const products = await listProductsByShop(p.businessId);
    const published = products.filter((prod) => prod.published);

    if (!shopFrontUrl) {
      const firstImage = published.find((prod) => prod.images?.[0])?.images?.[0];
      if (firstImage) shopFrontUrl = firstImage;
    }
    if (!shopFrontUrl && user.profileImage) {
      shopFrontUrl = user.profileImage;
    }

    // Commercial channels derived from the merchant's published
    // product set. A channel joins the list only when ≥1 product is
    // actually eligible for that channel — never fabricated.
    const channels: MarkerChannel[] = [];
    for (const channel of CHANNEL_CANDIDATES) {
      if (published.some(filterByDestination(channel))) {
        channels.push(channel);
      }
    }

    const topProducts: CityMapMarkerProduct[] = published
      .slice(0, 3)
      .map((prod) => toPreviewProduct(prod));

    // "Prices from" — honest lowest numeric retail price across this
    // merchant's published catalogue. Products without a positive
    // `priceMinor` are skipped (wholesale/RFQ/reseller-only lines never
    // invent a retail number). Undefined when nothing qualifies.
    let priceFromMinor: number | undefined;
    let priceFromCurrency: string | undefined;
    // Catalogue signature — used by `buildThemedZones` to gate themed
    // street eligibility and by `themed-integrity` to count real
    // on-theme listings. Computed from ALL published products, not
    // just the 3-product preview, so a thinly-previewed catalogue
    // doesn't misrepresent what the merchant actually stocks.
    const catalogueDepartmentCounts: Record<string, number> = {};
    const catalogueCategoryCounts: Record<string, number> = {};
    for (const prod of published) {
      if (prod.priceMinor && prod.priceMinor > 0) {
        if (priceFromMinor === undefined || prod.priceMinor < priceFromMinor) {
          priceFromMinor = prod.priceMinor;
          priceFromCurrency = prod.currency ?? undefined;
        }
      }
      if (prod.departmentId) {
        catalogueDepartmentCounts[prod.departmentId] =
          (catalogueDepartmentCounts[prod.departmentId] ?? 0) + 1;
      }
      if (prod.categoryId) {
        catalogueCategoryCounts[prod.categoryId] =
          (catalogueCategoryCounts[prod.categoryId] ?? 0) + 1;
      }
    }

    const openStatus = computeOpenStatus(p.openingHours, p.timezone);

    // Entrance priority: merchant's configured external href → public
    // slug → NEX City shop adapter (which renders the same data
    // inside the city chrome). Never a guess.
    const entranceHref =
      p.externalShopHref ??
      (user.slug ? `/${user.slug}` : `/nex-city/shop/${p.businessId}`);

    const categorySlug: string = env.category;
    const categoryLabel = CATEGORY_LABEL[categorySlug] ?? categorySlug;

    out.push({
      placementId: p.id,
      businessId: p.businessId,
      environmentSlug: env.slug,
      lat: p.realLatitude,
      lng: p.realLongitude,
      name: user.displayName,
      tagline: user.tagline ?? undefined,
      envName: env.name,
      categorySlug,
      categoryLabel,
      shopFrontUrl,
      entranceHref,
      openStatus,
      channels,
      topProducts,
      businessCategory: p.businessCategory ?? undefined,
      priceFromMinor,
      priceFromCurrency,
      catalogueDepartmentCounts,
      catalogueCategoryCounts,
    });
  }

  return out;
}

function toPreviewProduct(prod: Product): CityMapMarkerProduct {
  // The channel-display helper is typed against CityIndexedProduct but
  // only reads `commercialModes`, `currency`, `priceMinor`, `stockStatus`
  // — all present on `Product`. Structural compatibility — safe.
  const priceCopy = displayPriceForChannel(
    prod as unknown as Parameters<typeof displayPriceForChannel>[0],
    undefined as CommercialDestination | undefined,
  );
  // departmentId + categoryId are the integrity hooks for themed-street
  // filtering in `lib/nex-city/themed-integrity.ts`. Undefined when the
  // product predates the 30-department taxonomy — the filter treats
  // unknown as "off-theme" rather than invented on-theme, which is the
  // honest default.
  return {
    id: prod.id,
    name: prod.name,
    imageUrl: prod.images?.[0],
    priceCopy,
    departmentId: prod.departmentId ?? undefined,
    categoryId: prod.categoryId ?? undefined,
  };
}
