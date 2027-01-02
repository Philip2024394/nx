/**
 * NEX City — "Explore Nearby" proximity query.
 *
 * Sealed 2027-01-02 (owner directive: "Explore Nearby is up to 25km
 * with nearest sellers showing first").
 *
 * Returns approved placements inside the given country whose verified
 * coordinates fall within `radiusKm` of the visitor's position, sorted
 * nearest first. A placement with no verified coordinate is excluded
 * entirely — the NEX City §5 doctrine forbids inventing a coordinate,
 * so a location-mode seller list simply does not contain merchants we
 * can't honestly place.
 *
 * Shape is kept small on purpose: the card UI only needs distance +
 * enough merchant identity to route the visitor to the shop entrance.
 */
import type { CityMerchantPlacement } from './types.ts';
import { listPlacements } from './store.ts';
import { getUser } from '../data/store.ts';
import { haversineKm, type LatLon } from './distance.ts';

export interface NearbyBusiness {
  id: string;
  slug: string | null;
  displayName: string;
}

export interface NearbyShop {
  placement: CityMerchantPlacement;
  business: NearbyBusiness;
  distanceKm: number;
  /** Absolute path the card's primary action should link to. Prefers the
   *  placement's sealed `externalShopHref`; falls back to `/[slug]` when
   *  a public slug exists; otherwise `null` — caller must decide whether
   *  to render the card as a read-only tile. */
  shopHref: string | null;
}

export interface NearbyOptions {
  /** ISO-2 country filter — forwarded to `listPlacements` so the
   *  "Nearby" list honours the same country gate as the home screen. */
  country?: string;
  /** Radius in kilometres. Defaults to 25. */
  radiusKm?: number;
  /** Hard cap on the number of results returned. Defaults to 40. */
  limit?: number;
}

export const DEFAULT_NEARBY_RADIUS_KM = 25;

export async function listNearbyApprovedShops(
  origin: LatLon,
  opts: NearbyOptions = {},
): Promise<NearbyShop[]> {
  const radius = Math.max(0.1, opts.radiusKm ?? DEFAULT_NEARBY_RADIUS_KM);
  const limit = Math.max(1, Math.floor(opts.limit ?? 40));

  if (!isFinite(origin.lat) || !isFinite(origin.lon)) return [];

  const placements = await listPlacements({
    approvedOnly: true,
    country: opts.country,
  });

  const out: NearbyShop[] = [];
  for (const placement of placements) {
    const lat = placement.realLatitude;
    const lon = placement.realLongitude;
    if (lat == null || lon == null) continue; // §5 honesty — skip unlocated
    const distanceKm = haversineKm(origin, { lat, lon });
    if (!isFinite(distanceKm)) continue;
    if (distanceKm > radius) continue;

    const user = await getUser(placement.businessId);
    if (!user) continue;

    const shopHref =
      placement.externalShopHref ?? (user.slug ? `/${user.slug}` : null);

    out.push({
      placement,
      business: {
        id: user.id,
        slug: user.slug,
        displayName: user.displayName,
      },
      distanceKm,
      shopHref,
    });
  }

  out.sort((a, b) => a.distanceKm - b.distanceKm);
  return out.slice(0, limit);
}
