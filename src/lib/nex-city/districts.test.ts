/**
 * NEX City Phase 7 — districts registry + keyword router tests.
 *
 * Doctrine invariants covered:
 *   • Exactly 7 districts (sealed).
 *   • Every district has a unique slug (URL stability).
 *   • `routeQueryToDistrict` sends "scaffolding belts" to construction-tools
 *     (the worked example from the owner's sealed spec).
 *   • Empty query returns null (no random fallback).
 *   • Unknown query returns null (no invented routing).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  CITY_DISTRICTS,
  DISTRICT_KEYWORDS,
  getDistrictBySlug,
  getDistrictByDepartmentId,
  routeQueryToDistrict,
} from './districts.ts';

test('CITY_DISTRICTS: exactly 7 sealed districts', () => {
  assert.equal(CITY_DISTRICTS.length, 7);
});

test('CITY_DISTRICTS: slugs are unique', () => {
  const slugs = CITY_DISTRICTS.map((d) => d.slug);
  assert.equal(new Set(slugs).size, slugs.length);
});

test('CITY_DISTRICTS: ids are unique', () => {
  const ids = CITY_DISTRICTS.map((d) => d.id);
  assert.equal(new Set(ids).size, ids.length);
});

test('getDistrictBySlug: known slug resolves', () => {
  const d = getDistrictBySlug('construction-tools');
  assert.ok(d);
  assert.equal(d!.label, 'Construction & Tools');
});

test('getDistrictBySlug: unknown slug returns null (never falls back)', () => {
  assert.equal(getDistrictBySlug('not-a-real-district'), null);
});

test('getDistrictByDepartmentId: primary department id resolves', () => {
  const d = getDistrictByDepartmentId('tools_diy_construction');
  assert.ok(d);
  assert.equal(d!.slug, 'construction-tools');
});

test('getDistrictByDepartmentId: secondary department id resolves', () => {
  const d = getDistrictByDepartmentId('food_delivery_restaurants');
  assert.ok(d);
  assert.equal(d!.slug, 'food-cafes');
});

test('DISTRICT_KEYWORDS: every key matches a CITY_DISTRICTS slug', () => {
  for (const key of Object.keys(DISTRICT_KEYWORDS)) {
    const d = getDistrictBySlug(key);
    assert.ok(d, `keyword table key '${key}' has no matching district`);
  }
});

test('routeQueryToDistrict: worked example — "scaffolding belts" → construction-tools', () => {
  assert.equal(routeQueryToDistrict('scaffolding belts'), 'construction-tools');
});

test('routeQueryToDistrict: "haircut" → beauty-barber', () => {
  assert.equal(routeQueryToDistrict('haircut'), 'beauty-barber');
});

test('routeQueryToDistrict: "laptop" → electronics', () => {
  assert.equal(routeQueryToDistrict('laptop'), 'electronics');
});

test('routeQueryToDistrict: empty query → null (no random district)', () => {
  assert.equal(routeQueryToDistrict(''), null);
  assert.equal(routeQueryToDistrict('   '), null);
});

test('routeQueryToDistrict: unknown query → null (no invented routing)', () => {
  assert.equal(routeQueryToDistrict('asdjkfljsadf'), null);
});
