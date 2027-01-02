/**
 * NEX City v3 — product-source registry + Sample 2 demo adapter tests.
 *
 * Intentionally scoped: these tests exercise the pure registry + the
 * sample-2 adapter, which reads ONLY from the static Sample 2
 * catalogue and does NOT touch `data/store.json`. Tests for the default
 * `lib-data-store` adapter + `searchCityShops` live in
 * `product-search.test.ts`, which sets up a temp cwd.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  buildKeywordIndex,
  clearProductSourceRegistryForTesting,
  getProductSource,
  listRegisteredProductSourceIds,
  registerProductSource,
  type MerchantProductSource,
} from './product-source.ts';
import {
  sample2ProductSource,
  SAMPLE_2_SOURCE_ID,
  XRATED_BOSS_BUSINESS_ID,
} from './sources/sample-2-source.ts';
import type { CityMerchantPlacement } from './types.ts';

function placement(overrides: Partial<CityMerchantPlacement> = {}): CityMerchantPlacement {
  return {
    id: 'placement-xrated-scaffolding',
    businessId: XRATED_BOSS_BUSINESS_ID,
    environmentId: 'env-district-construction',
    displayContext: 'nex_city',
    locationVerified: false,
    realLatitude: -7.7956,
    realLongitude: 110.3695,
    illustrativePosition: null,
    promotedUntil: null,
    organicRank: 0,
    addedBy: 'hq-seed',
    approvedBy: 'hq-seed',
    createdAt: '2027-01-01T00:00:00.000Z',
    streetId: 'street-scaffolding',
    slotIndex: 0,
    streetStorefrontAssetId: 'asset-storefront-xrated-boss',
    externalShopHref: null,
    productSourceId: SAMPLE_2_SOURCE_ID,
    timezone: 'Asia/Jakarta',
    openingHours: null,
    businessCategory: null,
    storefrontTemplateId: null,
    storefrontApprovedByBusinessAt: null,
    country: null,
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// buildKeywordIndex
// ---------------------------------------------------------------------------

test('buildKeywordIndex: lowercases + tokenises + dedups', () => {
  const out = buildKeywordIndex('Premium Belt', 'premium belt chassis', null);
  assert.deepEqual(out, ['premium', 'belt', 'chassis']);
});

test('buildKeywordIndex: drops tokens shorter than 2 chars', () => {
  // "a" and stray single characters should not pollute the index.
  const out = buildKeywordIndex('a b cc ddd');
  assert.deepEqual(out, ['cc', 'ddd']);
});

test('buildKeywordIndex: handles null/undefined fields without throwing', () => {
  const out = buildKeywordIndex(null, undefined, 'only');
  assert.deepEqual(out, ['only']);
});

test('buildKeywordIndex: splits on any non-alphanumeric', () => {
  const out = buildKeywordIndex('heavy-duty 50mm rig!');
  assert.deepEqual(out, ['heavy', 'duty', '50mm', 'rig']);
});

// ---------------------------------------------------------------------------
// Registry
// ---------------------------------------------------------------------------

test('registry: register + get + list roundtrip', () => {
  clearProductSourceRegistryForTesting();
  const fake: MerchantProductSource = {
    id: 'fake-source-1',
    async loadForPlacement() {
      return [];
    },
  };
  registerProductSource(fake);
  assert.equal(getProductSource('fake-source-1'), fake);
  assert.deepEqual(listRegisteredProductSourceIds(), ['fake-source-1']);
  clearProductSourceRegistryForTesting();
});

test('registry: duplicate registration throws', () => {
  clearProductSourceRegistryForTesting();
  registerProductSource({
    id: 'dup',
    async loadForPlacement() {
      return [];
    },
  });
  assert.throws(
    () =>
      registerProductSource({
        id: 'dup',
        async loadForPlacement() {
          return [];
        },
      }),
    /duplicate id/,
  );
  clearProductSourceRegistryForTesting();
});

test('registry: getProductSource for unknown id returns null (never throws)', () => {
  clearProductSourceRegistryForTesting();
  assert.equal(getProductSource('nope'), null);
});

// ---------------------------------------------------------------------------
// Sample 2 source
// ---------------------------------------------------------------------------

test('sample-2: returns empty array when businessId does NOT match X-Rated Boss', async () => {
  const out = await sample2ProductSource.loadForPlacement(
    placement({ businessId: 'someone-else' }),
  );
  assert.deepEqual(out, []);
});

test('sample-2: returns the full demo catalogue for X-Rated Boss', async () => {
  const out = await sample2ProductSource.loadForPlacement(placement());
  assert.equal(out.length, 8);
  for (const p of out) {
    assert.equal(p.businessId, XRATED_BOSS_BUSINESS_ID);
    assert.equal(p.placementId, 'placement-xrated-scaffolding');
    assert.equal(p.isDemo, true, 'every sample-2 product must be flagged demo');
    assert.equal(p.currency, 'GBP');
  }
});

test('sample-2: productHref routes to the entrance, not a product page', async () => {
  const out = await sample2ProductSource.loadForPlacement(placement());
  // Safe-href doctrine: clicking a demo product MUST take the visitor
  // to the placement entrance, not to a non-existent /x-rated-boss/p/<slug>.
  const expected = `/nex-city/shop/${XRATED_BOSS_BUSINESS_ID}?placementId=placement-xrated-scaffolding`;
  for (const p of out) {
    assert.equal(p.productHref, expected);
  }
});

test('sample-2: keyword index covers name + tagline + description + features', async () => {
  const out = await sample2ProductSource.loadForPlacement(placement());
  const premium = out.find((p) => p.id === 'premium-belt');
  assert.ok(premium);
  // A few sanity tokens — "premium" (name), "performance" (tagline),
  // "chassis" (features), "flagship" (description).
  for (const term of ['premium', 'performance', 'chassis', 'flagship']) {
    assert.ok(
      premium!.keywords.includes(term),
      `keyword index must include "${term}"`,
    );
  }
});

test('sample-2: keyword index entries are all lowercased', async () => {
  const out = await sample2ProductSource.loadForPlacement(placement());
  for (const p of out) {
    for (const k of p.keywords) {
      assert.equal(k, k.toLowerCase());
    }
  }
});
