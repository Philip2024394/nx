import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseProductCard, serializeProductCard, PRODUCT_CARD_PREFIX } from './productCard.ts';

test('parseProductCard returns null payload for non-prefixed bodies', () => {
  const { payload, text } = parseProductCard('just a chat message');
  assert.equal(payload, null);
  assert.equal(text, 'just a chat message');
});

test('parseProductCard extracts a well-formed payload and the trailing text', () => {
  const body = `${PRODUCT_CARD_PREFIX}{"id":"p1","title":"Walnut chair","priceMinor":12500,"currency":"gbp"}\nStill available?`;
  const { payload, text } = parseProductCard(body);
  assert.ok(payload);
  assert.equal(payload!.id, 'p1');
  assert.equal(payload!.title, 'Walnut chair');
  assert.equal(payload!.priceMinor, 12500);
  // currency is uppercased + clipped by the parser
  assert.equal(payload!.currency, 'GBP');
  assert.equal(text, 'Still available?');
});

test('parseProductCard rejects a payload with missing required fields', () => {
  // Missing priceMinor → the parser falls back to the raw body.
  const body = `${PRODUCT_CARD_PREFIX}{"id":"p1","title":"Walnut chair","currency":"gbp"}\nStill available?`;
  const { payload } = parseProductCard(body);
  assert.equal(payload, null);
});

test('parseProductCard tolerates missing trailing text', () => {
  const body = `${PRODUCT_CARD_PREFIX}{"id":"p1","title":"T","priceMinor":10,"currency":"GBP"}`;
  const { payload, text } = parseProductCard(body);
  assert.ok(payload);
  assert.equal(text, '');
});

test('parseProductCard refuses malformed JSON without throwing', () => {
  const body = `${PRODUCT_CARD_PREFIX}{not-json}\nhi`;
  const { payload } = parseProductCard(body);
  assert.equal(payload, null);
});

test('serializeProductCard round-trips through parseProductCard', () => {
  const payload = {
    id: 'p-round',
    title: 'Roundtrip item',
    priceMinor: 999,
    currency: 'USD',
    image: null,
    shopUserId: 'shop-1',
  };
  const serialized = serializeProductCard(payload, 'please respond');
  const parsed = parseProductCard(serialized);
  assert.ok(parsed.payload);
  assert.equal(parsed.payload!.id, payload.id);
  assert.equal(parsed.payload!.title, payload.title);
  assert.equal(parsed.payload!.priceMinor, payload.priceMinor);
  assert.equal(parsed.payload!.currency, payload.currency);
  assert.equal(parsed.text, 'please respond');
});

test('parseProductCard caps title at 200 chars', () => {
  const longTitle = 'x'.repeat(300);
  const body = `${PRODUCT_CARD_PREFIX}{"id":"p","title":${JSON.stringify(longTitle)},"priceMinor":1,"currency":"GBP"}\nhi`;
  const { payload } = parseProductCard(body);
  assert.ok(payload);
  assert.equal(payload!.title.length, 200);
});

test('parseProductCard floors negative priceMinor to zero', () => {
  const body = `${PRODUCT_CARD_PREFIX}{"id":"p","title":"t","priceMinor":-50,"currency":"GBP"}\nhi`;
  const { payload } = parseProductCard(body);
  assert.ok(payload);
  assert.equal(payload!.priceMinor, 0);
});
