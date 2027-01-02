/**
 * NEX City — themed-street integrity helpers (sealed 2027-01-02).
 *
 * Option A enforcement — owner-confirmed. The themed-streets system
 * operates purely at the discovery surface: when a visitor browses
 * through a themed zone ("Cake Street", "Handbag Row"), only products
 * that match the zone's theme are surfaced. Off-theme products still
 * exist on the merchant's own shop page — they are not hidden from the
 * merchant — but they never appear under a themed-street listing.
 *
 * Doctrine:
 *   • Matching is by sealed taxonomy id only — never by keyword or
 *     fuzzy text. A product is on-theme only when its sealed
 *     `departmentId` matches the zone's `departmentId`, with an
 *     optional tighter check on `categoryId` when the zone carries a
 *     `dominantCategoryId`.
 *   • Unknown → off-theme. A product whose `departmentId` is
 *     undefined (legacy pre-taxonomy row) does NOT qualify. Better to
 *     under-surface than to mis-label a merchant's stock.
 *   • No keyword matching. "handbag" in a product description does not
 *     place it on Handbag Row — only the sealed `bags_luggage`
 *     category does.
 *
 * Nothing here mutates data; these functions are pure so they can run
 * on both the server (snapshot build) and the client (popup zone
 * context).
 */
import type { ThemedZone } from './themed-zones.ts';
import type { CityMapMarker, CityMapMarkerProduct } from '@/components/nex-city/verified-markers';

/**
 * Does a product belong on this themed zone's listing?
 *
 *   • Zone carries a `dominantCategoryId` (e.g. `bakery` → Cake Street):
 *     the product must match that exact categoryId. A generic biscuit
 *     listed under `dairy_eggs` is off-theme for Cake Street even
 *     though both sit under `food_grocery_beverages`.
 *   • Zone carries only a `departmentId` (e.g. `fashion_clothing` →
 *     Fashion Street): the product's `departmentId` must match. Any
 *     sub-category inside that department counts.
 */
export function isProductOnThemeForZone(
  product: Pick<CityMapMarkerProduct, 'departmentId' | 'categoryId'>,
  zone: Pick<ThemedZone, 'departmentId' | 'dominantCategoryId'>,
): boolean {
  if (zone.dominantCategoryId) {
    return product.categoryId === zone.dominantCategoryId;
  }
  return !!product.departmentId && product.departmentId === zone.departmentId;
}

/**
 * Count the merchant's on-theme products for this zone.
 *
 * Reads the merchant's FULL-catalogue taxonomy signatures
 * (`catalogueCategoryCounts` / `catalogueDepartmentCounts` — built in
 * `map-markers.ts` from every published product, not just the 3-item
 * preview). Using the preview would misrepresent a merchant with 50
 * on-theme items as "3 on-theme listings" whenever the preview only
 * surfaces 3 rows; the full-catalogue signature tells the honest
 * story that the zone panel ranks by.
 *
 * Zone carries a `dominantCategoryId` → exact sub-category count.
 * Zone carries only a `departmentId` → any product in that department
 * counts.
 *
 * Returns 0 when the signature is missing (legacy marker without the
 * v4 catalogue counts) — unknown → off-theme, same as the single-
 * product check above.
 */
export function countOnThemeProducts(
  marker: Pick<CityMapMarker, 'catalogueDepartmentCounts' | 'catalogueCategoryCounts'>,
  zone: Pick<ThemedZone, 'departmentId' | 'dominantCategoryId'>,
): number {
  if (zone.dominantCategoryId) {
    return marker.catalogueCategoryCounts?.[zone.dominantCategoryId] ?? 0;
  }
  return marker.catalogueDepartmentCounts?.[zone.departmentId] ?? 0;
}

/**
 * Narrow a marker's `topProducts` to the zone-on-theme subset. Used
 * by the popup when it opens inside a themed-zone browse context so
 * the visitor sees only the products that justify this merchant's
 * presence on this street — the central Option A enforcement.
 */
export function onThemeProducts(
  marker: Pick<CityMapMarker, 'topProducts'>,
  zone: Pick<ThemedZone, 'departmentId' | 'dominantCategoryId'>,
): readonly CityMapMarkerProduct[] {
  if (!marker.topProducts) return [];
  return marker.topProducts.filter((p) => isProductOnThemeForZone(p, zone));
}

/**
 * Narrow a marker list to the zone's actual members. Defensive — the
 * clustering module already constrains membership by geography, but
 * the popup's browse path also needs the list for the zone panel.
 */
export function zoneMembers(
  markers: readonly CityMapMarker[],
  zone: Pick<ThemedZone, 'memberPlacementIds'>,
): CityMapMarker[] {
  const allowed = new Set(zone.memberPlacementIds);
  return markers.filter((m) => allowed.has(m.placementId));
}
