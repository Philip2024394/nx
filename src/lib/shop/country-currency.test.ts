import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  suggestCurrencyForCountry,
  suggestCurrencyForCountryRow,
  DEFAULT_CURRENCY,
} from './country-currency.ts';

test('GB → GBP', () => {
  assert.equal(suggestCurrencyForCountry('GB'), 'GBP');
});

test('US → USD', () => {
  assert.equal(suggestCurrencyForCountry('US'), 'USD');
});

test('ID → IDR', () => {
  assert.equal(suggestCurrencyForCountry('ID'), 'IDR');
});

test('DE → EUR (euro area)', () => {
  assert.equal(suggestCurrencyForCountry('DE'), 'EUR');
});

test('FR → EUR (euro area)', () => {
  assert.equal(suggestCurrencyForCountry('FR'), 'EUR');
});

test('unknown country → DEFAULT_CURRENCY (GBP)', () => {
  assert.equal(suggestCurrencyForCountry('ZZ'), DEFAULT_CURRENCY);
  assert.equal(suggestCurrencyForCountry('ZZ'), 'GBP');
});

test('null / undefined / empty → DEFAULT_CURRENCY', () => {
  assert.equal(suggestCurrencyForCountry(null), DEFAULT_CURRENCY);
  assert.equal(suggestCurrencyForCountry(undefined), DEFAULT_CURRENCY);
  assert.equal(suggestCurrencyForCountry(''), DEFAULT_CURRENCY);
});

test('lowercase ISO is uppercased defensively', () => {
  assert.equal(suggestCurrencyForCountry('gb'), 'GBP');
  assert.equal(suggestCurrencyForCountry('de'), 'EUR');
});

test('row helper: null row → DEFAULT_CURRENCY', () => {
  assert.equal(suggestCurrencyForCountryRow(null), DEFAULT_CURRENCY);
});

test('row helper: proper Country row routes through code', () => {
  assert.equal(
    suggestCurrencyForCountryRow({ code: 'DE', name: 'Germany', dial: '+49' }),
    'EUR',
  );
});
