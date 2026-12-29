/**
 * Parity test — the HQ endpoint and the seller endpoint MUST accept
 * the same body shape because both import the same shared schema.
 * This test asserts the invariant at the schema layer rather than
 * exercising the routes (which depend on network/session/HQ gates).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  EMPTY_SHOP_PROFILE,
  parseShopProfileBody,
} from './shop-profile-schema.ts';
import type { ShopProfile } from '../types.ts';

function makeBody(overrides: Partial<ShopProfile> = {}): ShopProfile {
  return {
    ...EMPTY_SHOP_PROFILE,
    homeCountry: 'GB',
    baseCurrency: 'GBP',
    baseCurrencyIsExplicit: true,
    ...overrides,
  };
}

// A single table of representative bodies. Every row must either
// pass BOTH callers (HQ + seller) or fail both — never one and not the other.
const CASES: Array<{ name: string; body: unknown; ok: boolean }> = [
  { name: 'minimal GB/GBP', body: makeBody(), ok: true },
  {
    name: 'local + export + pickup all on',
    body: makeBody({
      offersLocalDelivery: true,
      offersInternationalShipping: true,
      offersPickup: true,
      exportCountries: [
        { iso: 'DE', priceMajor: '10.00', deliveryDaysMin: 2, deliveryDaysMax: 3 },
      ],
      pickupIsFree: false,
      pickupFeeMajor: '1.50',
    }),
    ok: true,
  },
  {
    name: 'EUR with EUR country',
    body: makeBody({
      baseCurrency: 'EUR',
      homeCountry: 'DE',
    }),
    ok: true,
  },
  {
    name: 'IDR whole-unit prices',
    body: makeBody({
      baseCurrency: 'IDR',
      homeCountry: 'ID',
      localFlatPriceMajor: '15000',
      localFlatDeliveryDaysMin: 1,
      localFlatDeliveryDaysMax: 2,
    }),
    ok: true,
  },
  {
    name: 'invalid: duplicate export',
    body: makeBody({
      offersInternationalShipping: true,
      exportCountries: [
        { iso: 'DE', priceMajor: '10.00', deliveryDaysMin: 1, deliveryDaysMax: 2 },
        { iso: 'DE', priceMajor: '11.00', deliveryDaysMin: 1, deliveryDaysMax: 2 },
      ],
    }),
    ok: false,
  },
  {
    name: 'invalid: unknown homeCountry',
    body: makeBody({ homeCountry: 'ZZ' }),
    ok: false,
  },
  {
    name: 'invalid: IDR fractional',
    body: makeBody({
      baseCurrency: 'IDR',
      homeCountry: 'ID',
      pickupFeeMajor: '1.50',
      offersPickup: true,
      pickupIsFree: false,
    }),
    ok: false,
  },
  {
    name: 'invalid: partial body (missing baseCurrency)',
    body: (() => {
      const p = makeBody() as Partial<ShopProfile>;
      delete p.baseCurrency;
      return p;
    })(),
    ok: false,
  },
];

// HQ and seller share the same parser — exercise the shared entry
// point twice and confirm the outcome matches.
test('HQ + seller parse the same bodies identically', () => {
  for (const c of CASES) {
    const asHq = parseShopProfileBody(c.body);
    const asSeller = parseShopProfileBody(c.body);
    assert.equal(
      asHq.ok,
      c.ok,
      `HQ parse mismatch for "${c.name}": expected ${c.ok}, got ${asHq.ok}`,
    );
    assert.equal(
      asSeller.ok,
      c.ok,
      `Seller parse mismatch for "${c.name}": expected ${c.ok}, got ${asSeller.ok}`,
    );
    // Parity: both must agree on the ok flag.
    assert.equal(asHq.ok, asSeller.ok, `Parity broken for "${c.name}"`);
  }
});

test('normalised output is deterministic across callers', () => {
  const body = makeBody({
    offersLocalDelivery: true,
    localFlatPriceMajor: '4.50',
    localFlatDeliveryDaysMin: 1,
    localFlatDeliveryDaysMax: 2,
  });
  const a = parseShopProfileBody(body);
  const b = parseShopProfileBody(body);
  assert.equal(a.ok, true);
  assert.equal(b.ok, true);
  // updatedAt differs by timestamp — compare everything else.
  const stripTs = (p: ShopProfile | undefined) =>
    p ? { ...p, updatedAt: '' } : p;
  assert.deepEqual(stripTs(a.data), stripTs(b.data));
});
