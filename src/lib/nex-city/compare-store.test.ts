/**
 * NEX City Phase 7 — comparison drawer store tests.
 *
 * Doctrine invariants:
 *   • Cap at 4 — adding a 5th shifts out the oldest.
 *   • Same product id → touch, never duplicate.
 *   • Price formatter never invents a number when currency or minor
 *     amount is missing (returns null).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  addToCompare,
  clearCompare,
  COMPARE_CAP,
  formatComparePrice,
  readCompare,
  removeFromCompare,
  writeCompare,
  type CompareEntry,
} from './compare-store.ts';

function entry(n: number, overrides: Partial<CompareEntry> = {}): CompareEntry {
  return {
    productId: `prod-${n}`,
    businessId: `biz-${n}`,
    productName: `Product ${n}`,
    businessName: `Business ${n}`,
    priceMinor: n * 100,
    currency: 'GBP',
    imageUrl: null,
    addedAt: n,
    ...overrides,
  };
}

test('addToCompare: new product appended', () => {
  const result = addToCompare([entry(1)], entry(2));
  assert.equal(result.length, 2);
  assert.equal(result[1]!.productId, 'prod-2');
});

test('addToCompare: same product id touches, does not duplicate', () => {
  const result = addToCompare(
    [entry(1, { addedAt: 10, productName: 'Old' })],
    entry(1, { addedAt: 20, productName: 'New' }),
  );
  assert.equal(result.length, 1);
  assert.equal(result[0]!.addedAt, 20);
  assert.equal(result[0]!.productName, 'New');
});

test('addToCompare: cap enforced — 5th entry evicts oldest', () => {
  let c: CompareEntry[] = [];
  for (let i = 1; i <= COMPARE_CAP + 1; i += 1) {
    c = addToCompare(c, entry(i));
  }
  assert.equal(c.length, COMPARE_CAP);
  // The oldest (prod-1) should be gone.
  assert.equal(
    c.find((e) => e.productId === 'prod-1'),
    undefined,
  );
  // The newest (prod-5) should be present.
  assert.ok(c.find((e) => e.productId === `prod-${COMPARE_CAP + 1}`));
});

test('removeFromCompare: removes the matching product', () => {
  const c = [entry(1), entry(2), entry(3)];
  const result = removeFromCompare(c, 'prod-2');
  assert.equal(result.length, 2);
  assert.ok(result.every((e) => e.productId !== 'prod-2'));
});

test('clearCompare: returns an empty array', () => {
  assert.deepEqual(clearCompare(), []);
});

test('formatComparePrice: honest "null" when currency missing', () => {
  assert.equal(formatComparePrice(1500, null), null);
  assert.equal(formatComparePrice(1500, undefined), null);
});

test('formatComparePrice: honest "null" when priceMinor missing', () => {
  assert.equal(formatComparePrice(null, 'GBP'), null);
  assert.equal(formatComparePrice(undefined, 'GBP'), null);
});

test('formatComparePrice: formats minor → major with currency prefix', () => {
  // toLocaleString is locale-dependent (decimal/grouping chars vary). We
  // verify the structural properties: currency prefix, two decimal
  // places, and that the digits 1250 appear in order.
  const out = formatComparePrice(125000, 'GBP');
  assert.ok(out);
  assert.ok(out!.startsWith('GBP '));
  const digitsOnly = out!.replace(/[^0-9]/g, '');
  assert.equal(digitsOnly, '125000');
});

test('readCompare / writeCompare: round-trip with a fake storage', () => {
  const memory = new Map<string, string>();
  const storage: Storage = {
    length: 0,
    clear: () => memory.clear(),
    getItem: (k) => memory.get(k) ?? null,
    key: () => null,
    removeItem: (k) => void memory.delete(k),
    setItem: (k, v) => void memory.set(k, v),
  };

  writeCompare(storage, [entry(1), entry(2)]);
  const loaded = readCompare(storage);
  assert.equal(loaded.length, 2);
  assert.equal(loaded[0]!.productId, 'prod-1');
});

test('readCompare: corrupt JSON → returns empty array, never throws', () => {
  const storage: Pick<Storage, 'getItem'> = {
    getItem: () => '{not-json',
  };
  assert.deepEqual(readCompare(storage), []);
});

test('readCompare: missing key → returns empty array', () => {
  const storage: Pick<Storage, 'getItem'> = { getItem: () => null };
  assert.deepEqual(readCompare(storage), []);
});
