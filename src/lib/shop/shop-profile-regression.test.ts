/**
 * Regression tests for the four owner corrections sealed 2026-12-29.
 *
 * Each test maps 1:1 to a specific correction and asserts the invariant
 * at the layer that enforces it (schema / migrator / normaliser). UI
 * behaviours are covered by end-to-end tests separately.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  EMPTY_SHOP_PROFILE,
  migrateLegacyShopProfile,
  normaliseShopProfile,
  isCurrentShopProfile,
} from './shop-profile-schema.ts';
import type { ShopProfile } from '../types.ts';

// ─── Correction 1 — profile existence must not depend on updatedAt
//                   or specific field values (currency etc.)
test('correction 1: an existing GBP profile stays identified as "existing" after migration', () => {
  // A legacy GBP record that happens to match the empty profile's default
  // currency MUST still migrate to a profile with baseCurrencyIsExplicit=true,
  // because migration knows it was an owner-saved record.
  const legacy = {
    baseCurrency: 'GBP',
    exportMode: 'local_only',
    homeCountry: 'GB',
    localScope: 'all_country',
    cityZones: [],
    exportCountries: [],
    pickupAvailable: false,
    pickupIsFree: true,
    updatedAt: '2024-01-01T00:00:00Z',
  };
  const migrated = migrateLegacyShopProfile(legacy);
  assert.equal(migrated.baseCurrencyIsExplicit, true,
    'existing legacy record must be treated as explicit currency');
});

test('correction 1: empty profile keeps baseCurrencyIsExplicit=false until owner picks', () => {
  // The schema default (used when no stored profile exists) must NOT
  // claim the currency is explicit — a fresh shop lets the country
  // suggest the currency.
  assert.equal(EMPTY_SHOP_PROFILE.baseCurrencyIsExplicit, false);
});

// ─── Correction 2 — disabling a delivery method must not delete saved settings.
test('correction 2: toggling offersLocalDelivery off preserves cityZones', () => {
  const withCities: ShopProfile = {
    ...EMPTY_SHOP_PROFILE,
    homeCountry: 'GB',
    baseCurrencyIsExplicit: true,
    offersLocalDelivery: false, // DISABLED
    cityZones: [
      { city: 'London', priceMajor: '4.50', deliveryDaysMin: 1, deliveryDaysMax: 2 },
      { city: 'Manchester', priceMajor: '5.00', deliveryDaysMin: 2, deliveryDaysMax: 3 },
    ],
  };
  const out = normaliseShopProfile(withCities);
  assert.equal(out.cityZones.length, 2);
  assert.equal(out.cityZones[0]?.city, 'London');
  assert.equal(out.cityZones[1]?.city, 'Manchester');
});

test('correction 2: toggling offersInternationalShipping off preserves exportCountries', () => {
  const withExports: ShopProfile = {
    ...EMPTY_SHOP_PROFILE,
    homeCountry: 'GB',
    baseCurrencyIsExplicit: true,
    offersInternationalShipping: false, // DISABLED
    exportCountries: [
      { iso: 'DE', priceMajor: '10.00', deliveryDaysMin: 2, deliveryDaysMax: 3 },
    ],
  };
  const out = normaliseShopProfile(withExports);
  assert.equal(out.exportCountries.length, 1);
});

test('correction 2: toggling offersPickup off preserves pickupNotes + pickupFeeMajor', () => {
  const withPickup: ShopProfile = {
    ...EMPTY_SHOP_PROFILE,
    homeCountry: 'GB',
    baseCurrencyIsExplicit: true,
    offersPickup: false, // DISABLED
    pickupIsFree: false,
    pickupFeeMajor: '1.00',
    pickupNotes: 'Collect Tue–Sat',
  };
  const out = normaliseShopProfile(withPickup);
  assert.equal(out.pickupFeeMajor, '1.00');
  assert.equal(out.pickupNotes, 'Collect Tue–Sat');
});

// ─── Correction 3 — legacy migration gate must be a full-shape check.
test('correction 3: isCurrentShopProfile rejects shapes with ANY legacy top-level key', () => {
  // All three legacy top-level keys must be absent for the shape to
  // be considered "current".
  const base = {
    baseCurrency: 'GBP',
    baseCurrencyIsExplicit: true,
    homeCountry: 'GB',
    offersLocalDelivery: true,
    offersInternationalShipping: false,
    offersPickup: false,
    localScope: 'all_country',
    localFlatPriceMajor: null,
    localFlatDeliveryDaysMin: null,
    localFlatDeliveryDaysMax: null,
    cityZones: [],
    exportCountries: [],
    pickupIsFree: true,
    pickupFeeMajor: null,
    pickupNotes: null,
    updatedAt: '2024-01-01T00:00:00Z',
  };
  assert.equal(isCurrentShopProfile(base), true);
  assert.equal(isCurrentShopProfile({ ...base, exportMode: 'export' }), false);
  assert.equal(isCurrentShopProfile({ ...base, pickupAvailable: false }), false);
  assert.equal(isCurrentShopProfile({ ...base, localFlatDeliveryDays: '1-2' }), false);
});

test('correction 3: migrator preserves unknown-but-not-legacy top-level keys', () => {
  // If a record carries an unknown field that is not one of the three
  // legacy fields, migration must preserve it under _legacy so we
  // never silently drop owner data.
  const legacy = {
    baseCurrency: 'GBP',
    exportMode: 'local_only',
    homeCountry: 'GB',
    cityZones: [],
    exportCountries: [],
    pickupAvailable: false,
    pickupIsFree: true,
    novel_field: 'important data',
  };
  const migrated = migrateLegacyShopProfile(legacy);
  assert.equal(migrated._legacy?.novel_field, 'important data');
});

test('correction 3: migrator is idempotent against its own output', () => {
  const legacy = {
    baseCurrency: 'GBP',
    exportMode: 'export',
    homeCountry: 'GB',
    localScope: 'cities',
    cityZones: [
      { city: 'London', priceMajor: '4.50', deliveryDays: '1-2' },
    ],
    exportCountries: [
      { iso: 'DE', priceMajor: '10.00', deliveryDays: '2-3' },
    ],
    pickupAvailable: true,
    pickupIsFree: false,
    pickupFeeMajor: '1.00',
    pickupNotes: null,
  };
  const once = migrateLegacyShopProfile(legacy);
  const twice = migrateLegacyShopProfile(once);
  // Idempotent: a second pass through the migrator is a no-op.
  assert.deepEqual(once, twice);
  assert.equal(isCurrentShopProfile(once), true);
});

// ─── Correction 4 — read-time migration must not persist.
// This is enforced by the fact that `migrateLegacyShopProfile` is a
// PURE function with no storage dependency. The test validates the
// contract at the module level.
test('correction 4: migrateLegacyShopProfile is pure — no side effects on input', () => {
  const legacy = Object.freeze({
    baseCurrency: 'GBP',
    exportMode: 'local_only',
    homeCountry: 'GB',
    cityZones: [],
    exportCountries: [],
    pickupAvailable: false,
    pickupIsFree: true,
  });
  // Freezing the input is the strongest guarantee of no in-place
  // mutation: Node will throw if the migrator tries to write.
  assert.doesNotThrow(() => migrateLegacyShopProfile(legacy));
});

test('correction 4: deepCloneCurrent returns distinct arrays so callers cannot leak state', () => {
  const current = {
    baseCurrency: 'GBP' as const,
    baseCurrencyIsExplicit: true,
    homeCountry: 'GB',
    offersLocalDelivery: true,
    offersInternationalShipping: false,
    offersPickup: false,
    localScope: 'cities' as const,
    localFlatPriceMajor: null,
    localFlatDeliveryDaysMin: null,
    localFlatDeliveryDaysMax: null,
    cityZones: [
      { city: 'London', priceMajor: '4.50', deliveryDaysMin: 1, deliveryDaysMax: 2 },
    ],
    exportCountries: [],
    pickupIsFree: true,
    pickupFeeMajor: null,
    pickupNotes: null,
    updatedAt: '2024-01-01T00:00:00Z',
  };
  const cloned = migrateLegacyShopProfile(current);
  // Mutating the clone's arrays must not alter the original.
  cloned.cityZones.push({
    city: 'Added',
    priceMajor: '1.00',
    deliveryDaysMin: 1,
    deliveryDaysMax: 1,
  });
  assert.equal(current.cityZones.length, 1);
});
