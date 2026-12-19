import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COUNTRIES } from '../countries.ts';
import {
  DOOR_KNOCKER_SUPPORTED_COUNTRIES,
  isDoorKnockerSupportedCountry,
} from './countries.ts';

test('whitelist covers every country in the platform countries table', () => {
  assert.equal(
    DOOR_KNOCKER_SUPPORTED_COUNTRIES.length,
    COUNTRIES.length,
    'length should match COUNTRIES',
  );
  for (const c of COUNTRIES) {
    assert.ok(
      DOOR_KNOCKER_SUPPORTED_COUNTRIES.includes(c.code),
      `missing: ${c.code}`,
    );
  }
});

test('isDoorKnockerSupportedCountry accepts every platform country', () => {
  for (const c of COUNTRIES) {
    assert.equal(
      isDoorKnockerSupportedCountry(c.code),
      true,
      `should accept ${c.code}`,
    );
  }
});

test('isDoorKnockerSupportedCountry rejects codes not in the platform list', () => {
  for (const c of ['ZZ', 'XX', 'QQ']) {
    assert.equal(isDoorKnockerSupportedCountry(c), false, c);
  }
});

test('isDoorKnockerSupportedCountry is case-strict (uppercase required)', () => {
  assert.equal(isDoorKnockerSupportedCountry('id'), false);
  assert.equal(isDoorKnockerSupportedCountry('Id'), false);
});

test('isDoorKnockerSupportedCountry rejects non-strings', () => {
  assert.equal(isDoorKnockerSupportedCountry(null), false);
  assert.equal(isDoorKnockerSupportedCountry(undefined), false);
  assert.equal(isDoorKnockerSupportedCountry(0), false);
  assert.equal(isDoorKnockerSupportedCountry({}), false);
  assert.equal(isDoorKnockerSupportedCountry(['ID']), false);
});

test('isDoorKnockerSupportedCountry rejects empty string', () => {
  assert.equal(isDoorKnockerSupportedCountry(''), false);
});
