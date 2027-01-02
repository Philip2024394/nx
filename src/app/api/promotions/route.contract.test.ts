/**
 * Structural contract test for GET /api/promotions.
 *
 * Mirrors `src/app/api/health/route.test.ts` — the route imports
 * `next/server` and `@/` path aliases that the Node test runner cannot
 * resolve without a Next build. Instead of booting a runtime, we read
 * the route source and pin the invariants that make the owner decisions
 * A–C (sealed 2027-01-02) structurally unavoidable.
 *
 * Pinned invariants:
 *
 *   A1. Geo cap is a hard 5 km constant `NEARBY_OFFERS_MAX_KM = 5`.
 *   A2. Coordinates are never echoed back. The `PromoListEntry` shape
 *       exposes only the DERIVED `distanceKm` — never a raw lat/lng,
 *       no device id. The response builder must not include the input
 *       `lat` or `lng` query params in the JSON body.
 *   A3. Shops without stored coords are excluded when geo is in play
 *       (cannot be proven to be within 5 km → do not qualify).
 *   A4. The haversine calculation is only performed when lat/lng are
 *       both finite and within valid ranges.
 *   B1. The food-and-drink filter reads from
 *       FOOD_AND_DRINK_DEPARTMENT_IDS — the single source of truth in
 *       `src/lib/promo/food-and-drink.ts`. No inline re-declaration of
 *       department ids in the route body.
 *   B2. The filter is only applied when the client sends
 *       `categories=food-and-drink`; unknown tokens are ignored (no
 *       breaking change).
 *   C1. Availability filter excludes paused status.
 *   C2. Availability filter excludes soft-deleted or purged products.
 *   C3. Availability filter excludes `stockStatus === 'sold_out'`.
 *   C4. Availability filter does NOT gate on open/closed hours (owner
 *       decision C explicitly ruled out "currently-open").
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const ROUTE_SRC = readFileSync(
  path.join(process.cwd(), 'src/app/api/promotions/route.ts'),
  'utf8',
);

test('A1: geo cap is a hard 5 km constant', () => {
  assert.match(
    ROUTE_SRC,
    /const\s+NEARBY_OFFERS_MAX_KM\s*=\s*5\b/,
    'route must declare NEARBY_OFFERS_MAX_KM = 5 as a module-level constant',
  );
  assert.match(
    ROUTE_SRC,
    />\s*NEARBY_OFFERS_MAX_KM/,
    'route must reject distances greater than NEARBY_OFFERS_MAX_KM',
  );
});

test('A2: response body never echoes raw lat/lng or device id', () => {
  // The PromoListEntry type must not contain a `lat`/`lng`/`latitude`/
  // `longitude`/`deviceId` field. We scope the check to the exported
  // interface block.
  const ifaceMatch = ROUTE_SRC.match(
    /export\s+interface\s+PromoListEntry\s*\{([\s\S]*?)\n\}/,
  );
  assert.ok(ifaceMatch, 'PromoListEntry interface must exist');
  // Strip comments — the privacy-rationale JSDoc deliberately mentions
  // "lat/lng" in prose. We want to assert against *fields only*.
  const iface = ifaceMatch![1]!
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '');
  assert.doesNotMatch(iface, /\blat\b/, 'PromoListEntry must not expose lat');
  assert.doesNotMatch(iface, /\blng\b/, 'PromoListEntry must not expose lng');
  assert.doesNotMatch(
    iface,
    /\blatitude\b/i,
    'PromoListEntry must not expose latitude',
  );
  assert.doesNotMatch(
    iface,
    /\blongitude\b/i,
    'PromoListEntry must not expose longitude',
  );
  assert.doesNotMatch(
    iface,
    /\bdeviceId\b/i,
    'PromoListEntry must not expose deviceId',
  );

  // And the NextResponse.json body must not assign the input lat/lng
  // (user-controlled) back into the response.
  assert.doesNotMatch(
    ROUTE_SRC,
    /NextResponse\.json\(\s*\{[^}]*\b(?:lat|lng)\s*:/s,
    'response body must never echo the input lat/lng',
  );
});

test('A3: shops without coords are excluded when geo is in play', () => {
  // Inside the `if (useGeo) { ... }` block, when shopCoordsOf returns
  // null the loop must `continue` rather than push the entry.
  assert.match(
    ROUTE_SRC,
    /if\s*\(useGeo\)\s*\{[\s\S]*?if\s*\(!coords\)\s*continue;/,
    'geo path must skip shops with no stored coords',
  );
});

test('A4: haversine only runs when lat/lng are finite + in range', () => {
  // The useGeo guard must enforce Number.isFinite on both sides and
  // range-check lat ≤ 90, lng ≤ 180.
  assert.match(
    ROUTE_SRC,
    /useGeo\s*=[\s\S]*?Number\.isFinite\(lat\)[\s\S]*?Number\.isFinite\(lng\)[\s\S]*?Math\.abs\(lat\)\s*<=\s*90[\s\S]*?Math\.abs\(lng\)\s*<=\s*180/,
    'useGeo must require finite coords within valid geographic range',
  );
});

test('B1: food-and-drink filter reads from single-source whitelist', () => {
  assert.match(
    ROUTE_SRC,
    /import\s*\{[^}]*FOOD_AND_DRINK_DEPARTMENT_IDS[^}]*\}\s*from\s*['"]@\/lib\/promo\/food-and-drink['"]/,
    'route must import the whitelist from src/lib/promo/food-and-drink',
  );
  assert.match(
    ROUTE_SRC,
    /FOOD_AND_DRINK_DEPARTMENT_IDS\.includes/,
    'route must consult the imported whitelist, not an inline list',
  );
  // Defence-in-depth: neither canonical id should appear as a bare
  // string literal in the route source (would indicate duplication).
  assert.doesNotMatch(
    ROUTE_SRC,
    /['"]food_grocery_beverages['"]/,
    'route must not duplicate the food_grocery_beverages id inline',
  );
  assert.doesNotMatch(
    ROUTE_SRC,
    /['"]food_delivery_restaurants['"]/,
    'route must not duplicate the food_delivery_restaurants id inline',
  );
});

test('B2: food-and-drink filter only fires when client opts in', () => {
  // The filter body must be gated on `useFoodAndDrinkFilter` which is
  // derived from the `categories` query param including the token
  // `food-and-drink`.
  assert.match(
    ROUTE_SRC,
    /categoriesToken\s*=\s*url\.searchParams\.get\(\s*['"]categories['"]\s*\)/,
    'route must read the categories query param',
  );
  assert.match(
    ROUTE_SRC,
    /\.includes\(\s*['"]food-and-drink['"]\s*\)/,
    'route must key the filter on the food-and-drink token',
  );
  assert.match(
    ROUTE_SRC,
    /if\s*\(useFoodAndDrinkFilter\)\s*\{/,
    'route must gate the filter on useFoodAndDrinkFilter',
  );
});

test('C1: availability filter excludes paused products', () => {
  assert.match(
    ROUTE_SRC,
    /if\s*\(\s*p\.status\s*===\s*['"]paused['"]\s*\)\s*continue;/,
    'route must skip products with status === "paused"',
  );
});

test('C2: availability filter excludes soft-deleted + purged products', () => {
  assert.match(
    ROUTE_SRC,
    /if\s*\(\s*p\.softDeletedAt\s*\|\|\s*p\.purgedAt\s*\)\s*continue;/,
    'route must skip soft-deleted or purged products',
  );
});

test('C3: availability filter excludes sold-out stock', () => {
  assert.match(
    ROUTE_SRC,
    /if\s*\(\s*p\.stockStatus\s*===\s*['"]sold_out['"]\s*\)\s*continue;/,
    'route must skip products with stockStatus === "sold_out"',
  );
});

test('C4: availability filter does NOT enforce currently-open hours', () => {
  // Owner decision C explicitly ruled out a live open/closed gate.
  // The route source must not consult opening-hours state.
  assert.doesNotMatch(
    ROUTE_SRC,
    /\bopeningHours\b/,
    'availability filter must not gate on openingHours (owner decision C)',
  );
  assert.doesNotMatch(
    ROUTE_SRC,
    /\bisOpenNow\b/i,
    'availability filter must not gate on isOpenNow (owner decision C)',
  );
});
