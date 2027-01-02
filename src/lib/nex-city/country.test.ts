/**
 * NEX City country resolver — tests.
 *
 * Invariants:
 *   • `canonicaliseCountry` rejects junk and unknown codes, returns
 *     uppercase ISO-2 for known codes.
 *   • `resolveCityCountry` picks query > cookie > default, and never
 *     throws.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  DEFAULT_CITY_COUNTRY,
  canonicaliseCountry,
  resolveCityCountry,
} from './country.ts';

test('canonicaliseCountry returns uppercase ISO-2 for known codes', () => {
  assert.equal(canonicaliseCountry('id'), 'ID');
  assert.equal(canonicaliseCountry('GB'), 'GB');
  assert.equal(canonicaliseCountry(' us '), 'US');
});

test('canonicaliseCountry returns null for unknown / junk input', () => {
  assert.equal(canonicaliseCountry(null), null);
  assert.equal(canonicaliseCountry(undefined), null);
  assert.equal(canonicaliseCountry(''), null);
  assert.equal(canonicaliseCountry('ZZZ'), null);
  assert.equal(canonicaliseCountry('XX'), null); // valid shape, not in table
  assert.equal(canonicaliseCountry('1'), null);
});

test('resolveCityCountry prefers query string over cookie over default', () => {
  assert.equal(resolveCityCountry('GB', 'ID'), 'GB');
  assert.equal(resolveCityCountry(undefined, 'ID'), 'ID');
  assert.equal(resolveCityCountry(undefined, undefined), DEFAULT_CITY_COUNTRY);
});

test('resolveCityCountry handles string[] query param (Next 15 shape)', () => {
  assert.equal(resolveCityCountry(['US', 'ZZ'], undefined), 'US');
  assert.equal(resolveCityCountry([], undefined), DEFAULT_CITY_COUNTRY);
});

test('resolveCityCountry ignores unknown codes and falls back', () => {
  assert.equal(resolveCityCountry('ZZ', 'ID'), 'ID');
  assert.equal(resolveCityCountry('ZZ', 'XX'), DEFAULT_CITY_COUNTRY);
});
