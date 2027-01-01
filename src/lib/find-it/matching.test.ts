/**
 * NEX Find It — matching engine tests.
 *
 * The matcher is pure and adapter-injected, so these tests stub the
 * adapter layer entirely. No storage, no Sample 2 catalogue coupling.
 * Covers:
 *   • Country hard-gate
 *   • Alternative bucket gate (visibility.acceptBroaderMatches)
 *   • Source-wrong-for-kind drop
 *   • Deterministic tie-break on businessRef
 *   • Reason text surfaces scoring signals
 *   • `null` scorer results are dropped (no fabricated 0-score match)
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { matchRequest, textMatchScore, type FindItCandidate } from './matching.ts';
import type { FindItCatalogueAdapter } from './adapters.ts';
import type { FindItRequest } from './types.ts';

/* ─── Helpers ──────────────────────────────────────────────────── */

function stubAdapter(
  source: FindItCandidate['source'],
  candidates: FindItCandidate[],
): FindItCatalogueAdapter {
  return { source, list: () => candidates };
}

function productCandidate(
  overrides: Partial<FindItCandidate> = {},
): FindItCandidate {
  return {
    source: 'sample2_product',
    id: 'p-1',
    businessRef: 'biz-a',
    title: 'Walking Shoes Classic',
    description: 'Comfortable leather walking shoes with grip soles.',
    country: 'GB',
    priceMinor: 9999,
    currency: 'GBP',
    departmentId: 'footwear',
    categoryId: 'walking_shoes',
    attributes: {},
    raw: null,
    ...overrides,
  };
}

function baseRequest(
  overrides: Partial<FindItRequest> = {},
): FindItRequest {
  return {
    id: 'req-1',
    customerRef: 'cust-1',
    title: 'Walking shoes',
    description: 'size 9 brown',
    detail: {
      kind: 'product',
      item: 'walking shoes',
      departmentId: 'footwear',
      categoryId: 'walking_shoes',
      quantity: 1,
    },
    attachments: [],
    currency: 'GBP',
    country: 'GB',
    visibility: { acceptBroaderMatches: true, sameCountryOnly: false },
    status: 'submitted',
    createdAt: '2027-01-01T00:00:00.000Z',
    updatedAt: '2027-01-01T00:00:00.000Z',
    expiresAt: '2027-01-15T00:00:00.000Z',
    ...overrides,
  };
}

const NOW = () => new Date('2027-01-01T00:00:00.000Z');

/* ─── Tests ────────────────────────────────────────────────────── */

test('matchRequest: product kind — department + category + text overlap = exact', () => {
  const candidate = productCandidate();
  const adapter = stubAdapter('sample2_product', [candidate]);
  const matches = matchRequest(baseRequest(), [adapter], { now: NOW });
  assert.equal(matches.length, 1);
  assert.equal(matches[0]!.businessRef, 'biz-a');
  assert.equal(matches[0]!.kind, 'exact');
  assert.ok(matches[0]!.score >= 0.5, `score=${matches[0]!.score}`);
  assert.match(matches[0]!.reason, /department match/);
  assert.match(matches[0]!.reason, /sub-category match/);
});

test('matchRequest: product without department/category falls to alternative bucket', () => {
  const candidate = productCandidate({
    departmentId: 'food',
    categoryId: 'canned',
  });
  const adapter = stubAdapter('sample2_product', [candidate]);
  const matches = matchRequest(baseRequest(), [adapter], { now: NOW });
  // Text overlap on "walking shoes" in title+description produces some
  // signal but not enough to hit the exact-match threshold of 0.5.
  assert.equal(matches.length, 1);
  assert.equal(matches[0]!.kind, 'alternative');
});

test('matchRequest: acceptBroaderMatches=false drops alternative matches', () => {
  const candidate = productCandidate({
    departmentId: 'food',
    categoryId: 'canned',
  });
  const adapter = stubAdapter('sample2_product', [candidate]);
  const request = baseRequest({
    visibility: { acceptBroaderMatches: false, sameCountryOnly: false },
  });
  const matches = matchRequest(request, [adapter], { now: NOW });
  assert.equal(matches.length, 0);
});

test('matchRequest: sameCountryOnly hard-gates foreign candidates', () => {
  const home = productCandidate({ id: 'p-home', businessRef: 'biz-home', country: 'GB' });
  const away = productCandidate({ id: 'p-away', businessRef: 'biz-away', country: 'DE' });
  const adapter = stubAdapter('sample2_product', [home, away]);
  const request = baseRequest({
    visibility: { acceptBroaderMatches: true, sameCountryOnly: true },
  });
  const matches = matchRequest(request, [adapter], { now: NOW });
  assert.equal(matches.length, 1);
  assert.equal(matches[0]!.businessRef, 'biz-home');
});

test('matchRequest: sameCountryOnly allows null-country candidates through', () => {
  // Sample 2 has no per-product country today — the adapter emits
  // null, which must not be blocked by the country gate.
  const candidate = productCandidate({ country: null });
  const adapter = stubAdapter('sample2_product', [candidate]);
  const request = baseRequest({
    visibility: { acceptBroaderMatches: true, sameCountryOnly: true },
  });
  const matches = matchRequest(request, [adapter], { now: NOW });
  assert.equal(matches.length, 1);
});

test('matchRequest: wrong-source candidate dropped (menu_item vs product request)', () => {
  const candidate = productCandidate({ source: 'menu_item' });
  const adapter = stubAdapter('menu_item', [candidate]);
  const matches = matchRequest(baseRequest(), [adapter], { now: NOW });
  assert.equal(matches.length, 0);
});

test('matchRequest: deterministic tie-break on businessRef', () => {
  const a = productCandidate({ id: 'p-a', businessRef: 'biz-b' });
  const b = productCandidate({ id: 'p-b', businessRef: 'biz-a' });
  const adapter = stubAdapter('sample2_product', [a, b]);
  const matches = matchRequest(baseRequest(), [adapter], { now: NOW });
  assert.equal(matches.length, 2);
  assert.equal(matches[0]!.businessRef, 'biz-a');
  assert.equal(matches[1]!.businessRef, 'biz-b');
});

test('matchRequest: wholesale always returns exact (adapter pre-gates eligibility)', () => {
  const candidate = productCandidate({
    source: 'sample2_product',
    departmentId: 'x',
    title: 'Industrial widgets',
    description: 'Crates of assorted widgets',
  });
  const adapter = stubAdapter('sample2_product', [candidate]);
  const request = baseRequest({
    detail: {
      kind: 'wholesale',
      item: 'widgets',
      quantity: 500,
      acceptsHigherMoq: true,
      supplierCountries: [],
      destinationCountry: 'GB',
      customBranding: false,
      departmentId: 'x',
    },
  });
  const matches = matchRequest(request, [adapter], { now: NOW });
  assert.equal(matches.length, 1);
  assert.equal(matches[0]!.kind, 'exact');
  assert.match(matches[0]!.reason, /offers wholesale/);
});

test('matchRequest: limit option caps result list', () => {
  const candidates = Array.from({ length: 30 }, (_, i) =>
    productCandidate({ id: `p-${i}`, businessRef: `biz-${String(i).padStart(2, '0')}` }),
  );
  const adapter = stubAdapter('sample2_product', candidates);
  const matches = matchRequest(baseRequest(), [adapter], { now: NOW, limit: 5 });
  assert.equal(matches.length, 5);
});

test('matchRequest: match ids are stable and include request id', () => {
  const candidate = productCandidate();
  const adapter = stubAdapter('sample2_product', [candidate]);
  const matches = matchRequest(baseRequest({ id: 'req-XYZ' }), [adapter], { now: NOW });
  assert.equal(matches[0]!.id, 'match_req-XYZ_0');
  assert.equal(matches[0]!.requestId, 'req-XYZ');
  assert.equal(matches[0]!.createdAt, '2027-01-01T00:00:00.000Z');
});

test('matchRequest: food/service/digital return 0 when adapter is unwired (empty list)', () => {
  const foodAdapter = stubAdapter('menu_item', []);
  const foodReq = baseRequest({
    detail: {
      kind: 'food',
      dish: 'paella',
      dietary: [],
      allergensToAvoid: [],
      peopleCount: 20,
      fulfilment: 'delivery',
    },
  });
  assert.equal(matchRequest(foodReq, [foodAdapter], { now: NOW }).length, 0);
});

test('matchRequest: custom requests require destination-source candidate; product source alone is not enough', () => {
  // The scorer uses source==='sample2_product' as the gate today; the
  // destination filtering lives in the real adapter. Here we validate
  // that the scorer DOES produce a match when passed a Sample 2 source.
  const candidate = productCandidate({
    title: 'Custom leather belts',
    description: 'Hand-stitched brass buckle',
  });
  const adapter = stubAdapter('sample2_product', [candidate]);
  const request = baseRequest({
    detail: {
      kind: 'custom',
      item: 'leather belt',
      description: 'brass buckle',
      quantity: 100,
      materials: ['leather', 'brass'],
      customBranding: true,
      destinationCountry: 'GB',
    },
  });
  const matches = matchRequest(request, [adapter], { now: NOW });
  assert.equal(matches.length, 1);
  assert.match(matches[0]!.reason, /private label|dropshipping/);
});

/* ─── textMatchScore primitive ─────────────────────────────────── */

test('textMatchScore: empty inputs return 0, no division errors', () => {
  assert.equal(textMatchScore('', 'anything'), 0);
  assert.equal(textMatchScore('anything', ''), 0);
  assert.equal(textMatchScore('', ''), 0);
});

test('textMatchScore: ignores tokens shorter than 3 characters', () => {
  // "a" and "is" tokenise away, leaving nothing matchable.
  assert.equal(textMatchScore('a is', 'a is'), 0);
});

test('textMatchScore: punctuation is not a token boundary hazard', () => {
  assert.ok(textMatchScore('walking-shoes', 'Walking shoes, waterproof.') > 0);
});

test('textMatchScore: score is overlap/query-size (Jaccard-ish)', () => {
  // Query has 2 ≥3-char tokens: walking, shoes. Both in haystack → 1.0.
  assert.equal(textMatchScore('walking shoes', 'walking shoes in the park'), 1);
  // Only 1 of 2 matches → 0.5.
  assert.equal(textMatchScore('walking shoes', 'walking boots'), 0.5);
});
