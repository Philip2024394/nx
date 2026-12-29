import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  EMPTY_SHOP_PROFILE,
  parseShopProfileBody,
  normaliseShopProfile,
  isCurrentShopProfile,
  extractProductDefaults,
} from './shop-profile-schema.ts';
import type { ShopProfile } from '../types.ts';

function makeCurrentProfile(overrides: Partial<ShopProfile> = {}): ShopProfile {
  return {
    ...EMPTY_SHOP_PROFILE,
    homeCountry: 'GB',
    baseCurrency: 'GBP',
    baseCurrencyIsExplicit: true,
    ...overrides,
  };
}

test('parseShopProfileBody accepts a minimal valid body', () => {
  const r = parseShopProfileBody(makeCurrentProfile());
  assert.equal(r.ok, true);
  assert.ok(r.data);
  assert.equal(r.data?.baseCurrency, 'GBP');
});

test('parseShopProfileBody rejects partial body (missing baseCurrency)', () => {
  const profile = makeCurrentProfile() as Partial<ShopProfile>;
  delete profile.baseCurrency;
  const r = parseShopProfileBody(profile);
  assert.equal(r.ok, false);
});

test('parseShopProfileBody rejects unknown ISO in homeCountry', () => {
  const r = parseShopProfileBody(makeCurrentProfile({ homeCountry: 'ZZ' }));
  assert.equal(r.ok, false);
});

test('parseShopProfileBody rejects duplicate export rows', () => {
  const r = parseShopProfileBody(
    makeCurrentProfile({
      offersInternationalShipping: true,
      exportCountries: [
        { iso: 'DE', priceMajor: '10.00', deliveryDaysMin: 2, deliveryDaysMax: 3 },
        { iso: 'DE', priceMajor: '11.00', deliveryDaysMin: 2, deliveryDaysMax: 3 },
      ],
    }),
  );
  assert.equal(r.ok, false);
});

test('parseShopProfileBody rejects export iso equal to home country', () => {
  const r = parseShopProfileBody(
    makeCurrentProfile({
      exportCountries: [
        { iso: 'GB', priceMajor: '10.00', deliveryDaysMin: 1, deliveryDaysMax: 2 },
      ],
    }),
  );
  assert.equal(r.ok, false);
});

test('parseShopProfileBody rejects IDR fractional price', () => {
  const r = parseShopProfileBody(
    makeCurrentProfile({
      baseCurrency: 'IDR',
      homeCountry: 'ID',
      offersLocalDelivery: true,
      localFlatPriceMajor: '10.50', // fractional not allowed for IDR
    }),
  );
  assert.equal(r.ok, false);
});

test('parseShopProfileBody accepts IDR whole price', () => {
  const r = parseShopProfileBody(
    makeCurrentProfile({
      baseCurrency: 'IDR',
      homeCountry: 'ID',
      offersLocalDelivery: true,
      localFlatPriceMajor: '10000',
      localFlatDeliveryDaysMin: 1,
      localFlatDeliveryDaysMax: 2,
    }),
  );
  assert.equal(r.ok, true);
});

test('parseShopProfileBody rejects min > max local delivery days', () => {
  const r = parseShopProfileBody(
    makeCurrentProfile({
      localFlatDeliveryDaysMin: 5,
      localFlatDeliveryDaysMax: 2,
    }),
  );
  assert.equal(r.ok, false);
});

test('normaliseShopProfile clears pickup fee when pickup is free', () => {
  const out = normaliseShopProfile(
    makeCurrentProfile({
      offersPickup: true,
      pickupIsFree: true,
      pickupFeeMajor: '1.00',
    }),
  );
  assert.equal(out.pickupFeeMajor, null);
});

test('normaliseShopProfile PRESERVES cityZones when offersLocalDelivery=false (correction 2)', () => {
  const out = normaliseShopProfile(
    makeCurrentProfile({
      offersLocalDelivery: false,
      cityZones: [
        { city: 'London', priceMajor: '4.50', deliveryDaysMin: 1, deliveryDaysMax: 2 },
      ],
    }),
  );
  assert.equal(out.cityZones.length, 1);
  assert.equal(out.cityZones[0]?.city, 'London');
});

test('normaliseShopProfile PRESERVES exportCountries when offersInternationalShipping=false', () => {
  const out = normaliseShopProfile(
    makeCurrentProfile({
      offersInternationalShipping: false,
      exportCountries: [
        { iso: 'DE', priceMajor: '10.00', deliveryDaysMin: 2, deliveryDaysMax: 3 },
      ],
    }),
  );
  assert.equal(out.exportCountries.length, 1);
});

test('normaliseShopProfile PRESERVES pickup fields when offersPickup=false', () => {
  const out = normaliseShopProfile(
    makeCurrentProfile({
      offersPickup: false,
      pickupIsFree: false,
      pickupFeeMajor: '1.00',
      pickupNotes: 'Collect Tue–Sat',
    }),
  );
  assert.equal(out.pickupNotes, 'Collect Tue–Sat');
  // pickupFeeMajor should be preserved — only pickupIsFree=true clears it
  assert.equal(out.pickupFeeMajor, '1.00');
});

test('normaliseShopProfile drops deliveryDaysRaw once min+max are set', () => {
  const out = normaliseShopProfile(
    makeCurrentProfile({
      cityZones: [
        {
          city: 'London',
          priceMajor: '4.50',
          deliveryDaysMin: 1,
          deliveryDaysMax: 2,
          deliveryDaysRaw: '1-2',
        },
      ],
    }),
  );
  assert.equal(out.cityZones[0]?.deliveryDaysRaw, undefined);
});

test('isCurrentShopProfile returns true for current shape', () => {
  assert.equal(isCurrentShopProfile(makeCurrentProfile()), true);
});

test('isCurrentShopProfile rejects legacy shape with exportMode', () => {
  const legacy = {
    ...makeCurrentProfile(),
    exportMode: 'local_only',
  };
  assert.equal(isCurrentShopProfile(legacy), false);
});

test('isCurrentShopProfile rejects shape with pickupAvailable (legacy)', () => {
  const legacy = { ...makeCurrentProfile(), pickupAvailable: true };
  assert.equal(isCurrentShopProfile(legacy), false);
});

test('isCurrentShopProfile rejects missing boolean flag', () => {
  const partial: Record<string, unknown> = { ...makeCurrentProfile() };
  delete partial.offersInternationalShipping;
  assert.equal(isCurrentShopProfile(partial), false);
});

test('extractProductDefaults: null profile → null', () => {
  assert.equal(extractProductDefaults(null), null);
});

test('extractProductDefaults: strips local flat when offersLocalDelivery=false', () => {
  const d = extractProductDefaults(
    makeCurrentProfile({
      offersLocalDelivery: false,
      localFlatPriceMajor: '4.50',
      localFlatDeliveryDaysMin: 1,
      localFlatDeliveryDaysMax: 2,
    }),
  );
  assert.ok(d);
  assert.equal(d.localFlatPriceMajor, null);
  assert.equal(d.localFlatDeliveryDaysMin, null);
});

test('extractProductDefaults: passes through baseCurrency', () => {
  const d = extractProductDefaults(makeCurrentProfile({ baseCurrency: 'EUR' }));
  assert.equal(d?.baseCurrency, 'EUR');
});
