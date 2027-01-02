/**
 * NEX City — shared hit-row resolver.
 *
 * Sealed 2027-01-02. Both `/nex-city/search` and the three channel
 * homepages (`/retail`, `/wholesale`, `/source`) render the same
 * Experience-A product-grid card. They each need the same side data
 * attached to every `CitySearchHit` before the card can render:
 *
 *   • `shopFrontUrl` — HQ-owned street storefront asset if the
 *     placement has one; first matching-product image otherwise;
 *     null if neither exists (card paints a gradient).
 *   • `districtSlug` — resolved via the placement's street row.
 *     Null when the placement has no street assignment.
 *   • `openStatus` — computed from openingHours + timezone.
 *   • `entranceHref` — external shop href when the merchant has
 *     configured one, otherwise `/:slug` when the business has a
 *     public slug, otherwise `/nex-city`.
 *
 * Keeping this in one module guarantees the four channel surfaces
 * resolve identically — no "shop looks different in search vs. retail"
 * drift. No fabricated URLs, no fabricated coordinates — honesty §4.
 */
import { computeOpenStatus } from './opening-hours.ts';
import { getAsset, getStreet } from './store.ts';
import type { CitySearchHit } from './product-search.ts';

export interface CityHitRow {
  hit: CitySearchHit;
  shopFrontUrl: string | null;
  districtSlug: string | null;
  openStatus: 'open' | 'closed' | 'unknown';
  entranceHref: string;
}

/** Resolve a single hit into a ready-to-render row. */
export async function buildCityHitRow(
  hit: CitySearchHit,
): Promise<CityHitRow> {
  const districtSlug = await resolveDistrictSlug(hit);
  const shopFrontUrl = await resolveShopFrontUrl(hit);
  const openStatus = computeOpenStatus(
    hit.placement.openingHours,
    hit.placement.timezone,
  );
  const entranceHref =
    hit.placement.externalShopHref ??
    (hit.business?.slug ? `/${hit.business.slug}` : '/nex-city');
  return {
    hit,
    shopFrontUrl,
    districtSlug,
    openStatus,
    entranceHref,
  };
}

/** Resolve a batch of hits in order. */
export async function buildCityHitRows(
  hits: CitySearchHit[],
): Promise<CityHitRow[]> {
  const out: CityHitRow[] = [];
  for (const hit of hits) {
    out.push(await buildCityHitRow(hit));
  }
  return out;
}

/** Group resolved rows by district slug. `__other__` bucket holds
 *  placements with no street assignment. Used by the search results
 *  page; channel pages render a flat grid so they don't call this. */
export function groupRowsByDistrict(
  rows: CityHitRow[],
): Map<string, CityHitRow[]> {
  const out = new Map<string, CityHitRow[]>();
  for (const row of rows) {
    const bucketKey = row.districtSlug ?? '__other__';
    const bucket = out.get(bucketKey);
    if (bucket) bucket.push(row);
    else out.set(bucketKey, [row]);
  }
  return out;
}

async function resolveDistrictSlug(
  hit: CitySearchHit,
): Promise<string | null> {
  if (!hit.placement.streetId) return null;
  const street = await getStreet(hit.placement.streetId);
  return street?.districtSlug ?? null;
}

async function resolveShopFrontUrl(
  hit: CitySearchHit,
): Promise<string | null> {
  const storefrontAssetId = hit.placement.streetStorefrontAssetId;
  if (storefrontAssetId) {
    const asset = await getAsset(storefrontAssetId);
    if (asset?.url) return asset.url;
  }
  // Fallback — first matching product's image.
  const firstProductImage = hit.matchingProducts.find(
    (p) => p.imageUrl,
  )?.imageUrl;
  return firstProductImage ?? null;
}
