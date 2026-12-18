import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  calculatePromoPrice,
  isPromoActive,
  isDiscountPct,
  DISCOUNT_OPTIONS,
} from './pricing.ts';

// ---------------------------------------------------------------------------
// calculatePromoPrice — core invariants
// ---------------------------------------------------------------------------
test('0% returns the original price and zero savings', () => {
  const b = calculatePromoPrice(10_000, 0);
  assert.equal(b.originalMinor, 10_000);
  assert.equal(b.promoMinor, 10_000);
  assert.equal(b.savedMinor, 0);
  assert.equal(b.discountPct, 0);
});

test('20% off £100.00 → £80.00 saved £20.00 (owner directive example)', () => {
  const b = calculatePromoPrice(10_000, 20);
  assert.equal(b.promoMinor, 8_000);
  assert.equal(b.savedMinor, 2_000);
});

test('50% off is the maximum discount', () => {
  const b = calculatePromoPrice(10_000, 50);
  assert.equal(b.promoMinor, 5_000);
  assert.equal(b.savedMinor, 5_000);
});

test('promo price never below zero', () => {
  const b = calculatePromoPrice(1, 50);
  assert.ok(b.promoMinor >= 0, 'promo must be ≥ 0');
  // 50% of 1 rounds up to 1, so promo = 0.
  assert.equal(b.promoMinor, 0);
  assert.equal(b.savedMinor, 1);
});

test('promo price never above original', () => {
  for (const pct of DISCOUNT_OPTIONS) {
    const b = calculatePromoPrice(12_345, pct);
    assert.ok(b.promoMinor <= 12_345, `promo ${b.promoMinor} must be ≤ original 12345 for pct=${pct}`);
  }
});

test('saved + promo always equals original (no rounding drift)', () => {
  // Fuzz a range of prices to prove the invariant holds across all
  // whole-pence inputs, including odd numbers that would be the usual
  // source of half-pence rounding artefacts.
  for (let price = 0; price <= 999; price += 1) {
    for (const pct of DISCOUNT_OPTIONS) {
      const b = calculatePromoPrice(price, pct);
      assert.equal(b.savedMinor + b.promoMinor, price,
        `saved(${b.savedMinor}) + promo(${b.promoMinor}) != original(${price}) at pct=${pct}`);
    }
  }
});

test('zero original stays zero at any discount', () => {
  for (const pct of DISCOUNT_OPTIONS) {
    const b = calculatePromoPrice(0, pct);
    assert.equal(b.promoMinor, 0);
    assert.equal(b.savedMinor, 0);
  }
});

test('odd-pence prices round half-up for the saving, so customer never sees a fractional pence', () => {
  // £1.99 at 10% → save £0.199 → rounds to 20p, promo = £1.79
  const b = calculatePromoPrice(199, 10);
  assert.equal(b.savedMinor, 20);
  assert.equal(b.promoMinor, 179);
});

// ---------------------------------------------------------------------------
// calculatePromoPrice — input validation
// ---------------------------------------------------------------------------
test('rejects negative original', () => {
  assert.throws(() => calculatePromoPrice(-1, 10));
});

test('rejects non-integer original', () => {
  assert.throws(() => calculatePromoPrice(99.99, 10));
});

test('rejects non-whitelisted discount percentages', () => {
  assert.throws(() => calculatePromoPrice(1000, 7));
  assert.throws(() => calculatePromoPrice(1000, 35));
  assert.throws(() => calculatePromoPrice(1000, 100));
  assert.throws(() => calculatePromoPrice(1000, -10));
});

// ---------------------------------------------------------------------------
// isDiscountPct — type guard
// ---------------------------------------------------------------------------
test('isDiscountPct accepts every whitelist value and nothing else', () => {
  for (const pct of DISCOUNT_OPTIONS) assert.ok(isDiscountPct(pct));
  assert.ok(!isDiscountPct(7));
  assert.ok(!isDiscountPct('20'));
  assert.ok(!isDiscountPct(null));
  assert.ok(!isDiscountPct(undefined));
});

// ---------------------------------------------------------------------------
// isPromoActive — expiry
// ---------------------------------------------------------------------------
const NOW = new Date('2026-06-01T12:00:00Z');

test('isPromoActive: no discount ⇒ never active', () => {
  assert.equal(isPromoActive({ discountPct: 0 }, NOW), false);
  assert.equal(isPromoActive({}, NOW), false);
  assert.equal(isPromoActive({ discountPct: null }, NOW), false);
});

test('isPromoActive: open-ended discount is active', () => {
  assert.equal(isPromoActive({ discountPct: 20 }, NOW), true);
  assert.equal(isPromoActive({ discountPct: 20, discountEndsAt: null }, NOW), true);
});

test('isPromoActive: future expiry is active', () => {
  assert.equal(isPromoActive({ discountPct: 20, discountEndsAt: '2026-06-01T12:00:01Z' }, NOW), true);
  assert.equal(isPromoActive({ discountPct: 20, discountEndsAt: '2030-01-01T00:00:00Z' }, NOW), true);
});

test('isPromoActive: exactly-now expiry is NOT active (half-open interval)', () => {
  // The owner directive: "expired promotions automatically disappear".
  // Equal to now is treated as expired — the next tick the display
  // must already have cleared.
  assert.equal(isPromoActive({ discountPct: 20, discountEndsAt: NOW.toISOString() }, NOW), false);
});

test('isPromoActive: past expiry is not active', () => {
  assert.equal(isPromoActive({ discountPct: 20, discountEndsAt: '2026-05-31T23:59:59Z' }, NOW), false);
  assert.equal(isPromoActive({ discountPct: 50, discountEndsAt: '2024-01-01T00:00:00Z' }, NOW), false);
});

test('isPromoActive: unparseable expiry defaults to INACTIVE (fail safe)', () => {
  assert.equal(isPromoActive({ discountPct: 20, discountEndsAt: 'tomorrow' }, NOW), false);
});

// ---------------------------------------------------------------------------
// Scenario tests from the owner directive
// ---------------------------------------------------------------------------
test('scenario: original £100, 20% off → £80, saved £20 (verbatim owner example)', () => {
  const b = calculatePromoPrice(10_000, 20);
  assert.equal(b.originalMinor, 10_000);
  assert.equal(b.discountPct, 20);
  assert.equal(b.promoMinor, 8_000);
  assert.equal(b.savedMinor, 2_000);
});

test('scenario: owner changes the original price — the stored discount recalculates cleanly', () => {
  // The product used to be £100 with 20% off (= £80). Owner edits
  // the original to £120. A fresh call to calculatePromoPrice gives
  // £96 — the saved amount scales with the base, which is the rule
  // the directive wants ("recalculate the promotional price").
  const before = calculatePromoPrice(10_000, 20);
  const after  = calculatePromoPrice(12_000, 20);
  assert.equal(before.promoMinor, 8_000);
  assert.equal(after.promoMinor, 9_600);
});

test('scenario: removing the discount restores normal display', () => {
  const b = calculatePromoPrice(10_000, 0);
  assert.equal(b.promoMinor, b.originalMinor);
  assert.equal(b.savedMinor, 0);
});
