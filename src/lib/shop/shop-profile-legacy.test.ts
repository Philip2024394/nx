import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  migrateLegacyShopProfile,
  parseLegacyDayString,
  isCurrentShopProfile,
} from './shop-profile-schema.ts';

test('parseLegacyDayString: bare integer', () => {
  assert.deepEqual(parseLegacyDayString('3'), { min: 3, max: 3 });
});

test('parseLegacyDayString: hyphen range', () => {
  assert.deepEqual(parseLegacyDayString('2-5'), { min: 2, max: 5 });
});

test('parseLegacyDayString: en-dash range', () => {
  assert.deepEqual(parseLegacyDayString('2–5'), { min: 2, max: 5 });
});

test('parseLegacyDayString: em-dash range', () => {
  assert.deepEqual(parseLegacyDayString('2—5'), { min: 2, max: 5 });
});

test('parseLegacyDayString: "to" range', () => {
  assert.deepEqual(parseLegacyDayString('2 to 5'), { min: 2, max: 5 });
});

test('parseLegacyDayString: dots range', () => {
  assert.deepEqual(parseLegacyDayString('2..5'), { min: 2, max: 5 });
});

test('parseLegacyDayString: empty and null', () => {
  assert.deepEqual(parseLegacyDayString(''), { min: null, max: null });
  assert.deepEqual(parseLegacyDayString(null), { min: null, max: null });
  assert.deepEqual(parseLegacyDayString(undefined), { min: null, max: null });
});

test('parseLegacyDayString: unparseable preserves raw', () => {
  const r = parseLegacyDayString('next business week');
  assert.equal(r.min, null);
  assert.equal(r.max, null);
  assert.equal(r.raw, 'next business week');
});

test('migrate: exportMode=local_only → three-flag form', () => {
  const legacy = {
    baseCurrency: 'GBP',
    exportMode: 'local_only',
    homeCountry: 'GB',
    localScope: 'all_country',
    localFlatPriceMajor: '4.50',
    localFlatDeliveryDays: '2-3',
    cityZones: [],
    exportCountries: [],
    pickupAvailable: false,
    pickupIsFree: true,
    pickupFeeMajor: null,
    pickupNotes: null,
    updatedAt: '2024-01-01T00:00:00Z',
  };
  const migrated = migrateLegacyShopProfile(legacy);
  assert.equal(migrated.offersLocalDelivery, true);
  assert.equal(migrated.offersInternationalShipping, false);
  assert.equal(migrated.offersPickup, false);
  assert.equal(migrated.localFlatDeliveryDaysMin, 2);
  assert.equal(migrated.localFlatDeliveryDaysMax, 3);
});

test('migrate: exportMode=export → local + international', () => {
  const legacy = {
    baseCurrency: 'GBP',
    exportMode: 'export',
    homeCountry: 'GB',
    pickupAvailable: true,
    pickupIsFree: true,
    cityZones: [],
    exportCountries: [],
  };
  const migrated = migrateLegacyShopProfile(legacy);
  assert.equal(migrated.offersLocalDelivery, true);
  assert.equal(migrated.offersInternationalShipping, true);
  assert.equal(migrated.offersPickup, true);
});

test('migrate: exportMode=pickup_only → pickup-only three-flag form', () => {
  const legacy = {
    baseCurrency: 'GBP',
    exportMode: 'pickup_only',
    homeCountry: 'GB',
    cityZones: [],
    exportCountries: [],
    pickupAvailable: true,
    pickupIsFree: true,
  };
  const migrated = migrateLegacyShopProfile(legacy);
  assert.equal(migrated.offersLocalDelivery, false);
  assert.equal(migrated.offersInternationalShipping, false);
  assert.equal(migrated.offersPickup, true);
});

test('migrate: unknown top-level keys preserved under _legacy', () => {
  const legacy = {
    baseCurrency: 'GBP',
    exportMode: 'local_only',
    homeCountry: 'GB',
    cityZones: [],
    exportCountries: [],
    pickupAvailable: false,
    pickupIsFree: true,
    unknown_field: 'preserved',
    another_random_key: { nested: 42 },
  };
  const migrated = migrateLegacyShopProfile(legacy);
  assert.ok(migrated._legacy);
  assert.equal(migrated._legacy?.unknown_field, 'preserved');
  assert.deepEqual(migrated._legacy?.another_random_key, { nested: 42 });
});

test('migrate: existing _legacy bucket is carried forward', () => {
  const legacy = {
    baseCurrency: 'GBP',
    exportMode: 'local_only',
    homeCountry: 'GB',
    cityZones: [],
    exportCountries: [],
    pickupAvailable: false,
    pickupIsFree: true,
    _legacy: { preserved: 'value' },
  };
  const migrated = migrateLegacyShopProfile(legacy);
  assert.equal(migrated._legacy?.preserved, 'value');
});

test('migrate: unparseable local flat day string preserved under raw', () => {
  const legacy = {
    baseCurrency: 'GBP',
    exportMode: 'local_only',
    homeCountry: 'GB',
    localScope: 'all_country',
    localFlatDeliveryDays: 'next week',
    cityZones: [],
    exportCountries: [],
    pickupAvailable: false,
    pickupIsFree: true,
  };
  const migrated = migrateLegacyShopProfile(legacy);
  assert.equal(migrated.localFlatDeliveryDaysMin, null);
  assert.equal(migrated.localFlatDeliveryDaysMax, null);
  assert.equal(migrated.localFlatDeliveryDaysRaw, 'next week');
});

test('migrate: idempotent — current-shape input unchanged', () => {
  const current = {
    baseCurrency: 'GBP' as const,
    baseCurrencyIsExplicit: true,
    homeCountry: 'GB',
    offersLocalDelivery: true,
    offersInternationalShipping: false,
    offersPickup: false,
    localScope: 'all_country' as const,
    localFlatPriceMajor: '4.50',
    localFlatDeliveryDaysMin: 2,
    localFlatDeliveryDaysMax: 3,
    cityZones: [],
    exportCountries: [],
    pickupIsFree: true,
    pickupFeeMajor: null,
    pickupNotes: null,
    updatedAt: '2024-01-01T00:00:00Z',
  };
  const once = migrateLegacyShopProfile(current);
  const twice = migrateLegacyShopProfile(once);
  assert.deepEqual(once, twice);
  assert.equal(isCurrentShopProfile(once), true);
});

test('migrate: legacy record has baseCurrencyIsExplicit=true (owner already configured)', () => {
  const legacy = {
    baseCurrency: 'EUR',
    exportMode: 'local_only',
    homeCountry: 'DE',
    cityZones: [],
    exportCountries: [],
    pickupAvailable: false,
    pickupIsFree: true,
  };
  const migrated = migrateLegacyShopProfile(legacy);
  assert.equal(migrated.baseCurrencyIsExplicit, true);
});

test('migrate: non-object input returns empty profile', () => {
  const migrated = migrateLegacyShopProfile(null);
  assert.equal(migrated.baseCurrency, 'GBP');
  assert.equal(migrated.offersLocalDelivery, true);
  assert.equal(migrated.updatedAt, '');
});

test('migrate: city zones with legacy deliveryDays string get parsed', () => {
  const legacy = {
    baseCurrency: 'GBP',
    exportMode: 'local_only',
    homeCountry: 'GB',
    localScope: 'cities',
    cityZones: [
      { city: 'London', priceMajor: '4.50', deliveryDays: '1-2' },
      { city: 'Manchester', priceMajor: '5.00', deliveryDays: 'next week' },
    ],
    exportCountries: [],
    pickupAvailable: false,
    pickupIsFree: true,
  };
  const migrated = migrateLegacyShopProfile(legacy);
  assert.equal(migrated.cityZones[0]?.deliveryDaysMin, 1);
  assert.equal(migrated.cityZones[0]?.deliveryDaysMax, 2);
  assert.equal(migrated.cityZones[1]?.deliveryDaysRaw, 'next week');
});
