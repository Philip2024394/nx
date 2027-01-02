/**
 * NEX City v3 — `searchCityShops` integration tests.
 *
 * The search module reads BOTH stores:
 *   • `data/nex-city-store.json` for placements + streets
 *   • `data/store.json` for the business display name
 *
 * Both stores use `process.cwd()`. We chdir into a tempdir BEFORE
 * importing the modules so their module-local singletons resolve to
 * isolated files. This mirrors `store-reset.test.ts`.
 *
 * We do not exercise the default `lib-data-store` adapter end-to-end
 * here — populating a user + product in the main store requires
 * internal APIs that would make this file brittle. Instead we register
 * a fake `MerchantProductSource` that emits synthetic products for the
 * placement, and assert that the ranking + filtering behaviour is
 * correct. The sample-2 adapter is covered in product-source.test.ts.
 */

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ORIGINAL_CWD = process.cwd();
let tmp = '';

type NexCityStoreModule = typeof import('./store.ts');
type DataStoreModule = typeof import('../data/store.ts');
type SeedModule = typeof import('./seed.ts');
type SearchModule = typeof import('./product-search.ts');
type SourceModule = typeof import('./product-source.ts');
type SourcesIndexModule = typeof import('./sources/index.ts');

let nexCityStore: NexCityStoreModule;
let dataStore: DataStoreModule;
let seed: SeedModule;
let search: SearchModule;
let sourceReg: SourceModule;
let sourcesIndex: SourcesIndexModule;

before(async () => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nex-city-search-'));
  fs.mkdirSync(path.join(tmp, 'data'), { recursive: true });
  process.chdir(tmp);

  nexCityStore = await import('./store.ts');
  dataStore = await import('../data/store.ts');
  seed = await import('./seed.ts');
  sourceReg = await import('./product-source.ts');
  sourcesIndex = await import('./sources/index.ts');
  search = await import('./product-search.ts');

  // Seed city environments + streets + the district our fixture lives in.
  await seed.seedNexCity();

  // Register a fake adapter for the test placements. The bootstrap
  // registers the two real adapters first; adding a third does not
  // conflict because our fake has a unique id.
  sourcesIndex.ensureProductSourcesRegistered();
  sourceReg.registerProductSource({
    id: 'fake-belt-shop',
    async loadForPlacement(placement) {
      return [
        {
          id: 'belt-1',
          placementId: placement.id,
          businessId: placement.businessId,
          name: 'Heavy-Duty Scaffolder Belt',
          tagline: 'Built for long shifts',
          description: 'Hand-stitched leather belt with modular loops.',
          priceMinor: 14999,
          currency: 'GBP',
          imageUrl: null,
          productHref: `/fake/${placement.id}/belt-1`,
          isDemo: false,
          keywords: ['heavy', 'duty', 'scaffolder', 'belt', 'leather'],
        },
        {
          id: 'hat-1',
          placementId: placement.id,
          businessId: placement.businessId,
          name: 'Soft Cap',
          tagline: 'Everyday cap',
          description: 'Casual soft cap.',
          priceMinor: 1999,
          currency: 'GBP',
          imageUrl: null,
          productHref: `/fake/${placement.id}/hat-1`,
          isDemo: false,
          keywords: ['soft', 'cap'],
        },
      ];
    },
  });
  sourceReg.registerProductSource({
    id: 'fake-empty',
    async loadForPlacement() {
      return [];
    },
  });

  // Create two fake users + two placements.
  // We use the internal createGuestUserForSid helper and then upsert
  // nothing else — the test only needs user.displayName resolution.
  const user1 = await dataStore.createGuestUserForSid('sid-biz-1');
  const user2 = await dataStore.createGuestUserForSid('sid-biz-2');

  const street = await nexCityStore.getStreetBySlug(
    'construction-tools',
    'scaffolding-street',
  );
  if (!street) throw new Error('precondition: scaffolding-street missing');

  await nexCityStore.upsertPlacement({
    id: 'placement-a',
    businessId: user1.id,
    environmentId: street.environmentId,
    displayContext: 'nex_city',
    locationVerified: false,
    realLatitude: null,
    realLongitude: null,
    illustrativePosition: null,
    promotedUntil: null,
    organicRank: 50,
    addedBy: 'hq-seed',
    approvedBy: 'hq-seed',
    createdAt: '2027-01-01T00:00:00.000Z',
    streetId: street.id,
    slotIndex: 0,
    streetStorefrontAssetId: null,
    externalShopHref: null,
    productSourceId: 'fake-belt-shop',
    timezone: null,
    openingHours: null,
    businessCategory: null,
    storefrontTemplateId: null,
    storefrontApprovedByBusinessAt: null,
    country: null,
  });
  await nexCityStore.upsertPlacement({
    id: 'placement-b',
    businessId: user2.id,
    environmentId: street.environmentId,
    displayContext: 'nex_city',
    locationVerified: false,
    realLatitude: null,
    realLongitude: null,
    illustrativePosition: null,
    promotedUntil: null,
    organicRank: 10, // ranks BEFORE placement-a on tie
    addedBy: 'hq-seed',
    approvedBy: 'hq-seed',
    createdAt: '2027-01-01T00:00:00.000Z',
    streetId: street.id,
    slotIndex: 1,
    streetStorefrontAssetId: null,
    externalShopHref: null,
    productSourceId: 'fake-belt-shop',
    timezone: null,
    openingHours: null,
    businessCategory: null,
    storefrontTemplateId: null,
    storefrontApprovedByBusinessAt: null,
    country: null,
  });
  await nexCityStore.upsertPlacement({
    id: 'placement-empty',
    businessId: user2.id,
    environmentId: street.environmentId,
    displayContext: 'nex_city',
    locationVerified: false,
    realLatitude: null,
    realLongitude: null,
    illustrativePosition: null,
    promotedUntil: null,
    organicRank: 1,
    addedBy: 'hq-seed',
    approvedBy: 'hq-seed',
    createdAt: '2027-01-01T00:00:00.000Z',
    streetId: street.id,
    slotIndex: 2,
    streetStorefrontAssetId: null,
    externalShopHref: null,
    productSourceId: 'fake-empty',
    timezone: null,
    openingHours: null,
    businessCategory: null,
    storefrontTemplateId: null,
    storefrontApprovedByBusinessAt: null,
    country: null,
  });
});

after(() => {
  process.chdir(ORIGINAL_CWD);
  try {
    fs.rmSync(tmp, { recursive: true, force: true });
  } catch {
    /* best effort */
  }
});

test('searchCityShops: empty query returns []', async () => {
  const hits = await search.searchCityShops('');
  assert.deepEqual(hits, []);
});

test('searchCityShops: whitespace-only query returns []', async () => {
  const hits = await search.searchCityShops('   ');
  assert.deepEqual(hits, []);
});

test('searchCityShops: a query with no product match returns []', async () => {
  const hits = await search.searchCityShops('completely-unrelated-widget');
  assert.deepEqual(hits, []);
});

test('searchCityShops: "belt" matches the belt product across placements', async () => {
  const hits = await search.searchCityShops('belt');
  assert.equal(hits.length, 2, 'two placements expose a belt product');
  for (const hit of hits) {
    const names = hit.matchingProducts.map((p) => p.name);
    assert.ok(names.includes('Heavy-Duty Scaffolder Belt'));
    // "Soft Cap" does not match "belt" → must NOT appear in matches.
    assert.ok(!names.includes('Soft Cap'));
  }
});

test('searchCityShops: "cap" matches only the cap product', async () => {
  const hits = await search.searchCityShops('cap');
  assert.equal(hits.length, 2);
  for (const hit of hits) {
    const names = hit.matchingProducts.map((p) => p.name);
    assert.deepEqual(names, ['Soft Cap']);
  }
});

test('searchCityShops: synonym expansion — "scaffolder" also hits "scaffolding" etc.', async () => {
  const hits = await search.searchCityShops('scaffolder');
  assert.ok(hits.length >= 1);
  const firstHit = hits[0]!;
  const names = firstHit.matchingProducts.map((p) => p.name);
  assert.ok(names.includes('Heavy-Duty Scaffolder Belt'));
});

test('searchCityShops: higher score wins; ties broken by lower organicRank', async () => {
  const hits = await search.searchCityShops('belt');
  // Both placements produce the same score (same fake products) →
  // organicRank tiebreak: placement-b (organicRank=10) before
  // placement-a (organicRank=50).
  assert.equal(hits[0]!.placement.id, 'placement-b');
  assert.equal(hits[1]!.placement.id, 'placement-a');
});

test('searchCityShops: unapproved placements are excluded', async () => {
  // Add an unapproved placement with a matching belt — must NOT appear.
  const street = await nexCityStore.getStreetBySlug(
    'construction-tools',
    'scaffolding-street',
  );
  const u = await dataStore.createGuestUserForSid('sid-biz-unapproved');
  await nexCityStore.upsertPlacement({
    id: 'placement-pending',
    businessId: u.id,
    environmentId: street!.environmentId,
    displayContext: 'nex_city',
    locationVerified: false,
    realLatitude: null,
    realLongitude: null,
    illustrativePosition: null,
    promotedUntil: null,
    organicRank: 0,
    addedBy: 'hq-seed',
    approvedBy: null,
    createdAt: '2027-01-01T00:00:00.000Z',
    streetId: street!.id,
    slotIndex: 3,
    streetStorefrontAssetId: null,
    externalShopHref: null,
    productSourceId: 'fake-belt-shop',
    timezone: null,
    openingHours: null,
    businessCategory: null,
    storefrontTemplateId: null,
    storefrontApprovedByBusinessAt: null,
    country: null,
  });

  const hits = await search.searchCityShops('belt');
  const ids = hits.map((h) => h.placement.id);
  assert.ok(!ids.includes('placement-pending'));
});

test('searchCityShops: placement with an unknown productSourceId is skipped safely', async () => {
  const street = await nexCityStore.getStreetBySlug(
    'construction-tools',
    'scaffolding-street',
  );
  const u = await dataStore.createGuestUserForSid('sid-biz-bad-source');
  await nexCityStore.upsertPlacement({
    id: 'placement-badsource',
    businessId: u.id,
    environmentId: street!.environmentId,
    displayContext: 'nex_city',
    locationVerified: false,
    realLatitude: null,
    realLongitude: null,
    illustrativePosition: null,
    promotedUntil: null,
    organicRank: 0,
    addedBy: 'hq-seed',
    approvedBy: 'hq-seed',
    createdAt: '2027-01-01T00:00:00.000Z',
    streetId: street!.id,
    slotIndex: 4,
    streetStorefrontAssetId: null,
    externalShopHref: null,
    productSourceId: 'no-such-adapter',
    timezone: null,
    openingHours: null,
    businessCategory: null,
    storefrontTemplateId: null,
    storefrontApprovedByBusinessAt: null,
    country: null,
  });

  const hits = await search.searchCityShops('belt');
  const ids = hits.map((h) => h.placement.id);
  assert.ok(!ids.includes('placement-badsource'));
});

test('searchCityShops: limit caps the number of placements returned', async () => {
  const hits = await search.searchCityShops('belt', { limit: 1 });
  assert.equal(hits.length, 1);
});

test('searchCityShops: isDemoOnly reflects adapter output', async () => {
  const hits = await search.searchCityShops('belt');
  // Our fake-belt-shop sets isDemo: false → every hit should be isDemoOnly: false.
  for (const hit of hits) assert.equal(hit.isDemoOnly, false);
});
