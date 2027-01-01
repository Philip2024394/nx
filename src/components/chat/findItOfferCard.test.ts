import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  decodeFindItOfferPayload,
  encodeFindItOfferPayload,
  FIND_IT_OFFER_PREFIX,
  isFindItOfferMessage,
} from './findItOfferCard.ts';

test('isFindItOfferMessage returns false for non-prefixed bodies', () => {
  assert.equal(isFindItOfferMessage('hello there'), false);
  assert.equal(isFindItOfferMessage(''), false);
});

test('isFindItOfferMessage returns true for prefixed bodies', () => {
  assert.equal(isFindItOfferMessage(`${FIND_IT_OFFER_PREFIX}{}`), true);
});

test('decodeFindItOfferPayload returns null payload for plain chat bodies', () => {
  const { payload, text } = decodeFindItOfferPayload('just a chat message');
  assert.equal(payload, null);
  assert.equal(text, 'just a chat message');
});

test('decodeFindItOfferPayload extracts a well-formed payload + trailing text', () => {
  const body = `${FIND_IT_OFFER_PREFIX}{"offerId":"off_1","requestId":"req_1","businessRef":"sample-2","title":"Walking Shoes Classic","priceMinor":9999,"currency":"gbp","isQuotation":false,"listingRef":"walking-shoes-classic"}\nHere is our offer.`;
  const { payload, text } = decodeFindItOfferPayload(body);
  assert.ok(payload);
  assert.equal(payload!.offerId, 'off_1');
  assert.equal(payload!.requestId, 'req_1');
  assert.equal(payload!.businessRef, 'sample-2');
  assert.equal(payload!.title, 'Walking Shoes Classic');
  assert.equal(payload!.priceMinor, 9999);
  // currency is uppercased + clipped by the decoder
  assert.equal(payload!.currency, 'GBP');
  assert.equal(payload!.isQuotation, false);
  assert.equal(payload!.listingRef, 'walking-shoes-classic');
  assert.equal(text, 'Here is our offer.');
});

test('decodeFindItOfferPayload preserves null priceMinor (price on enquiry)', () => {
  const body = `${FIND_IT_OFFER_PREFIX}{"offerId":"o","requestId":"r","businessRef":"b","title":"t","priceMinor":null,"currency":"GBP","isQuotation":true,"listingRef":null}`;
  const { payload } = decodeFindItOfferPayload(body);
  assert.ok(payload);
  assert.equal(payload!.priceMinor, null);
  assert.equal(payload!.isQuotation, true);
  assert.equal(payload!.listingRef, null);
});

test('decodeFindItOfferPayload rejects payloads missing required fields', () => {
  const body = `${FIND_IT_OFFER_PREFIX}{"offerId":"o","requestId":"r","title":"t","priceMinor":100,"currency":"GBP","isQuotation":false,"listingRef":null}`;
  // missing businessRef → decoder falls back to null payload
  const { payload } = decodeFindItOfferPayload(body);
  assert.equal(payload, null);
});

test('decodeFindItOfferPayload tolerates missing trailing text', () => {
  const body = `${FIND_IT_OFFER_PREFIX}{"offerId":"o","requestId":"r","businessRef":"b","title":"t","priceMinor":10,"currency":"GBP","isQuotation":false,"listingRef":null}`;
  const { payload, text } = decodeFindItOfferPayload(body);
  assert.ok(payload);
  assert.equal(text, '');
});

test('decodeFindItOfferPayload refuses malformed JSON without throwing', () => {
  const body = `${FIND_IT_OFFER_PREFIX}{not-json}\nhi`;
  const { payload } = decodeFindItOfferPayload(body);
  assert.equal(payload, null);
});

test('encodeFindItOfferPayload round-trips through decodeFindItOfferPayload', () => {
  const payload = {
    offerId: 'off_round',
    requestId: 'req_round',
    businessRef: 'sample-2',
    title: 'Roundtrip item',
    priceMinor: 999,
    currency: 'USD',
    isQuotation: false,
    listingRef: 'roundtrip-item',
  };
  const serialized = encodeFindItOfferPayload(payload, 'available next week');
  const decoded = decodeFindItOfferPayload(serialized);
  assert.ok(decoded.payload);
  assert.equal(decoded.payload!.offerId, payload.offerId);
  assert.equal(decoded.payload!.requestId, payload.requestId);
  assert.equal(decoded.payload!.businessRef, payload.businessRef);
  assert.equal(decoded.payload!.title, payload.title);
  assert.equal(decoded.payload!.priceMinor, payload.priceMinor);
  assert.equal(decoded.payload!.currency, payload.currency);
  assert.equal(decoded.payload!.isQuotation, payload.isQuotation);
  assert.equal(decoded.payload!.listingRef, payload.listingRef);
  assert.equal(decoded.text, 'available next week');
});

test('decodeFindItOfferPayload caps title at 200 chars', () => {
  const longTitle = 'x'.repeat(300);
  const body = `${FIND_IT_OFFER_PREFIX}{"offerId":"o","requestId":"r","businessRef":"b","title":${JSON.stringify(longTitle)},"priceMinor":1,"currency":"GBP","isQuotation":false,"listingRef":null}`;
  const { payload } = decodeFindItOfferPayload(body);
  assert.ok(payload);
  assert.equal(payload!.title.length, 200);
});

test('decodeFindItOfferPayload floors negative priceMinor to zero', () => {
  const body = `${FIND_IT_OFFER_PREFIX}{"offerId":"o","requestId":"r","businessRef":"b","title":"t","priceMinor":-50,"currency":"GBP","isQuotation":false,"listingRef":null}`;
  const { payload } = decodeFindItOfferPayload(body);
  assert.ok(payload);
  assert.equal(payload!.priceMinor, 0);
});

test('decodeFindItOfferPayload clips and uppercases currency to 4 chars', () => {
  const body = `${FIND_IT_OFFER_PREFIX}{"offerId":"o","requestId":"r","businessRef":"b","title":"t","priceMinor":1,"currency":"gbpxxxxx","isQuotation":false,"listingRef":null}`;
  const { payload } = decodeFindItOfferPayload(body);
  assert.ok(payload);
  assert.equal(payload!.currency, 'GBPX');
});
