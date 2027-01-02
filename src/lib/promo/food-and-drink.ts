/**
 * Controlled food-and-drink whitelist for the Nearby Offers feature.
 *
 * Owner decision B, sealed 2027-01-02: "controlled food/drink category
 * whitelist from existing product and business category system".
 *
 * The two departments below cover the food & drink surface area in the
 * canonical NEX product catalogue (src/lib/products/catalogue/
 * departments.ts):
 *
 *   • food_grocery_beverages — bakery, fish_seafood, speciality_foods,
 *     food_prep_supplies, etc.
 *   • food_delivery_restaurants — restaurants, food_types, food_services.
 *
 * We whitelist the two departments rather than every leaf category so
 * the list stays stable when the catalogue adds new food/drink leaves.
 * A product whose `departmentId` matches either value is in scope for
 * the Nearby Offers carousel; everything else is filtered out when
 * the client requests `categories=food-and-drink`.
 *
 * This module is read-only data: importing it has no side effects, no
 * network calls, and it does not mutate any product record.
 */

export const FOOD_AND_DRINK_DEPARTMENT_IDS: ReadonlyArray<string> = [
  'food_grocery_beverages',
  'food_delivery_restaurants',
] as const;

export function isFoodAndDrinkDepartment(departmentId: string | null | undefined): boolean {
  if (!departmentId) return false;
  return FOOD_AND_DRINK_DEPARTMENT_IDS.includes(departmentId);
}
