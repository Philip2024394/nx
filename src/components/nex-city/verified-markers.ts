/**
 * Server-safe helpers for the NEX City real map.
 *
 * Lives outside `RealMapMode.tsx` because that file is a `'use client'`
 * module — every export from a client module becomes a client reference,
 * so calling `toVerifiedMarkers()` directly from a server component
 * (e.g. `/nex-city/find-local`, `/nex-city/map`) throws
 *   "Attempted to call toVerifiedMarkers() from the server but
 *    toVerifiedMarkers is on the client."
 *
 * Keeping the narrowing helper here means server pages can import it
 * without pulling Leaflet / React client chunks into the server graph,
 * and `RealMapMode` re-uses the same `VerifiedMarker` shape for its
 * prop type.
 *
 * 2027-01-02 widening — the advanced NEX City map (`/nex-city/map`)
 * needs extra per-marker context (display name, category, first
 * products, entrance link, open status) so pins can open a shop-front
 * preview card. The richer record, `CityMapMarker`, is built by
 * `src/lib/nex-city/map-markers.ts`. `VerifiedMarker` remains the
 * *minimum* shape: every `CityMapMarker` is a valid `VerifiedMarker`,
 * which keeps `find-local`'s simpler marker path working without change.
 */
import type { CityMerchantPlacement } from '@/lib/nex-city/types';

/** Commercial channel slug carried on a marker, for the client-side
 *  filter pills. Mirrors the retail / wholesale / source trio used
 *  across the channel-aware marketplace work. */
export type MarkerChannel = 'retail' | 'wholesale' | 'source';

/** One product preview shown inside the selected-pin card. */
export interface CityMapMarkerProduct {
  id: string;
  name: string;
  imageUrl?: string;
  priceCopy: string;
  /** v4 2027-01-02 — product's sealed department id. Used by the
   *  themed-street integrity filter so Cake Street never lists a
   *  scaffolding pole — even if a bakery listed one against their own
   *  shop. Undefined when the product predates the taxonomy. */
  departmentId?: string;
  /** v4 2027-01-02 — product's sealed sub-category id inside
   *  `departmentId`. Same role as the field above — used for
   *  finer-grained theme matching (`bakery`, `haircare`, `shoes`,
   *  `bags_luggage`). */
  categoryId?: string;
}

export interface VerifiedMarker {
  placementId: string;
  businessId: string;
  environmentSlug: string;
  lat: number;
  lng: number;
  /** Optional business display name — shown in the marker tooltip. */
  name?: string;
}

/**
 * Richer marker record consumed by the advanced NEX City map. Every
 * optional field is purely additive — an object that satisfies
 * `VerifiedMarker` (minimum required fields only) is still a valid
 * `CityMapMarker` by structural typing. That lets find-local keep its
 * simpler upgrade path while `/nex-city/map` can supply everything.
 *
 * Doctrine: nothing here is fabricated. Every value is pulled from an
 * existing NEX record or computed from real data; absent data stays
 * absent — the client renders gracefully without inventing.
 */
export interface CityMapMarker extends VerifiedMarker {
  /** Short merchant tagline, when set on the NEX user row. */
  tagline?: string;
  /** Environment display name, for the preview card second line. */
  envName?: string;
  /** Environment category slug (e.g. 'city_street'). */
  categorySlug?: string;
  /** Human-readable category label. */
  categoryLabel?: string;
  /** Storefront image, preferring the HQ-owned street storefront asset
   *  and falling back to the merchant's own first product image. Null
   *  when neither exists — the card paints a gradient. */
  shopFrontUrl?: string;
  /** Canonical entrance URL — external shop href when the merchant has
   *  configured one, `/[slug]` when the business has a public slug,
   *  otherwise `/nex-city/shop/[businessId]` so the visitor lands on
   *  the city chrome adapter. */
  entranceHref?: string;
  /** Opening-hours derived status. Never lies — 'unknown' when the
   *  placement has no timezone or no configured hours. */
  openStatus?: 'open' | 'closed' | 'unknown';
  /** Commercial channels this merchant actually offers products in.
   *  A marker with none of these channels still pins, but the channel
   *  filter pills will hide it when a filter is active. */
  channels?: readonly MarkerChannel[];
  /** Up to three product previews used by the selected-pin card. */
  topProducts?: readonly CityMapMarkerProduct[];
  /** v4 2027-01-02 — merchant's sealed primary business-category slug
   *  (from `CityMerchantPlacement.businessCategory`). Drives themed
   *  street assignment — a merchant without a category still pins but
   *  does not contribute to any themed street cluster. NEVER inferred
   *  from product mix: product-derived categorisation misbrands
   *  multi-line merchants. */
  businessCategory?: string;
  /** v4 2027-01-02 — lowest published price across this merchant's
   *  catalogue, in the merchant's currency minor units. Undefined when
   *  no published product carries a numeric price — in that case the
   *  popup shows no "from" pill rather than inventing 0. */
  priceFromMinor?: number;
  /** v4 2027-01-02 — ISO-4217 currency code for `priceFromMinor`. Kept
   *  alongside so the popup renders the right symbol without looking up
   *  a separate source of truth. */
  priceFromCurrency?: string;
  /** v4 2027-01-02 — catalogue taxonomy signature: count of published
   *  products per sealed departmentId. Populated from the merchant's
   *  FULL published catalogue (not just the 3-product preview) so the
   *  themed-street eligibility check and the zone panel's on-theme
   *  count are honest — a merchant with 50 fashion items doesn't fail
   *  the check because the preview surfaced three ancillary items. */
  catalogueDepartmentCounts?: Readonly<Record<string, number>>;
  /** v4 2027-01-02 — same idea at the sub-category level. Drives the
   *  sub-category themed-name overrides (e.g. Cake Street requires the
   *  `bakery` category, not just any `food_grocery_beverages` item). */
  catalogueCategoryCounts?: Readonly<Record<string, number>>;
}

/**
 * Narrow a list of placements to the map-ready, HQ-verified subset.
 *
 * Doctrine §4/§5: a placement pins ONLY when
 *   • `locationVerified === true`, AND
 *   • real latitude + longitude are both non-null, AND
 *   • `approvedBy` is set (HQ has reviewed).
 *
 * NEVER invents coordinates — placements failing any check are dropped.
 *
 * The richer `CityMapMarker[]` shape is built by
 * `src/lib/nex-city/map-markers.ts#toCityMapMarkers`, which applies
 * these same invariants and then attaches per-marker display data
 * joined from the real business + product records.
 */
export function toVerifiedMarkers(
  placements: CityMerchantPlacement[],
  nameFor: (businessId: string) => string | undefined,
  environmentSlugFor: (environmentId: string) => string | undefined,
): VerifiedMarker[] {
  const out: VerifiedMarker[] = [];
  for (const p of placements) {
    if (!p.locationVerified) continue;
    if (p.realLatitude == null || p.realLongitude == null) continue;
    if (p.approvedBy == null) continue;
    const slug = environmentSlugFor(p.environmentId);
    if (!slug) continue;
    out.push({
      placementId: p.id,
      businessId: p.businessId,
      environmentSlug: slug,
      lat: p.realLatitude,
      lng: p.realLongitude,
      name: nameFor(p.businessId),
    });
  }
  return out;
}
