/**
 * U2–U4 — composeFooterSlots.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { composeFooterSlots } from './compose.ts';
import type { FooterCardView } from './types.ts';
import { FOOTER_MAX_SLOTS } from './config.ts';

function card(id: string, shop: string): FooterCardView {
  return {
    productId: id,
    shopUserId: shop,
    shopDisplayName: shop,
    name: `Product ${id}`,
    priceMinor: 1000,
    currency: 'GBP',
    landscapeImage: '#000',
    productUrl: `/shop/${shop}/${id}`,
  };
}

test('U2: paid-only — paid fills; organic ignored once cap reached', () => {
  const paid = Array.from({ length: FOOTER_MAX_SLOTS }, (_, i) => ({
    card: card(`p${i}`, `shopP${i}`),
  }));
  const organic = [{ placementId: 'fp1', card: card('o1', 'shopO1') }];
  const slots = composeFooterSlots({
    paid,
    organic,
    maxSlots: FOOTER_MAX_SLOTS,
  });
  assert.equal(slots.length, FOOTER_MAX_SLOTS);
  assert.ok(slots.every((s) => s.kind === 'paid'));
});

test('U3: mixed — paid first, organic fills remainder up to cap', () => {
  const paid = [
    { card: card('p1', 'shopP1') },
    { card: card('p2', 'shopP2') },
  ];
  const organic = [
    { placementId: 'fp1', card: card('o1', 'shopO1') },
    { placementId: 'fp2', card: card('o2', 'shopO2') },
    { placementId: 'fp3', card: card('o3', 'shopO3') },
  ];
  const slots = composeFooterSlots({ paid, organic, maxSlots: 4 });
  assert.equal(slots.length, 4);
  assert.equal(slots[0]?.kind, 'paid');
  assert.equal(slots[1]?.kind, 'paid');
  assert.equal(slots[2]?.kind, 'organic');
  assert.equal(slots[3]?.kind, 'organic');
});

test('U4: zero paid + zero organic → single discovery sentinel', () => {
  const slots = composeFooterSlots({
    paid: [],
    organic: [],
    maxSlots: FOOTER_MAX_SLOTS,
  });
  assert.equal(slots.length, 1);
  assert.equal(slots[0]?.kind, 'discovery');
});

test('U4b: maxSlots=0 → discovery sentinel (defensive)', () => {
  const slots = composeFooterSlots({
    paid: [{ card: card('p1', 'shop') }],
    organic: [],
    maxSlots: 0,
  });
  assert.equal(slots.length, 1);
  assert.equal(slots[0]?.kind, 'discovery');
});

test('U3b: organic carries placementId through to the slot', () => {
  const slots = composeFooterSlots({
    paid: [],
    organic: [{ placementId: 'fp_demo_42', card: card('o1', 'shopO1') }],
    maxSlots: 2,
  });
  assert.equal(slots.length, 1);
  const slot = slots[0];
  assert.ok(slot);
  assert.equal(slot.kind, 'organic');
  if (slot.kind === 'organic') {
    assert.equal(slot.placementId, 'fp_demo_42');
  }
});
