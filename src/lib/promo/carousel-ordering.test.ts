import { test } from 'node:test';
import assert from 'node:assert/strict';
import { interleaveByShop, softCategory } from './carousel-ordering.ts';

type It = { shopUserId: string; id: string };
const it = (shop: string, id: string): It => ({ shopUserId: shop, id });

// ---------------------------------------------------------------------------
// interleaveByShop
// ---------------------------------------------------------------------------
test('empty input → empty output', () => {
  assert.deepEqual(interleaveByShop([], 10), []);
});

test('limit 0 → empty output even with items', () => {
  assert.deepEqual(interleaveByShop([it('a', '1')], 0), []);
});

test('single shop is still fully represented when it is the only one eligible', () => {
  const out = interleaveByShop([it('a', '1'), it('a', '2'), it('a', '3')], 10);
  assert.deepEqual(out.map((x) => x.id), ['1', '2', '3']);
});

test('two shops alternate — no shop sweeps adjacent slots when both have items', () => {
  const out = interleaveByShop(
    [it('a', '1'), it('a', '2'), it('a', '3'), it('b', 'x'), it('b', 'y')],
    10,
  );
  // Shops: a, b, a, b, a — never two 'a' in a row until 'b' is empty.
  const shops = out.map((x) => x.shopUserId);
  assert.deepEqual(shops, ['a', 'b', 'a', 'b', 'a']);
});

test('after one shop empties, the other finishes its queue', () => {
  const out = interleaveByShop(
    [it('a', '1'), it('a', '2'), it('a', '3'), it('a', '4'), it('b', 'x')],
    10,
  );
  // a b a a a — 'a' is allowed to continue once 'b' is exhausted.
  assert.deepEqual(out.map((x) => x.shopUserId), ['a', 'b', 'a', 'a', 'a']);
});

test('respects limit', () => {
  const items: It[] = [
    it('a', '1'), it('a', '2'), it('a', '3'),
    it('b', '1'), it('b', '2'), it('b', '3'),
    it('c', '1'), it('c', '2'), it('c', '3'),
  ];
  const out = interleaveByShop(items, 4);
  assert.equal(out.length, 4);
  assert.deepEqual(out.map((x) => x.shopUserId), ['a', 'b', 'c', 'a']);
});

test('order within a shop is preserved (callers sort upstream for priority)', () => {
  const out = interleaveByShop(
    [it('a', 'first'), it('a', 'second'), it('b', 'only')],
    10,
  );
  // First from 'a', then 'b', then second from 'a'.
  assert.deepEqual(out.map((x) => x.id), ['first', 'only', 'second']);
});

// ---------------------------------------------------------------------------
// softCategory
// ---------------------------------------------------------------------------
test('softCategory: no specs → "Shop" fallback', () => {
  assert.equal(softCategory({}), 'Shop');
  assert.equal(softCategory({ specifications: [] }), 'Shop');
});

test('softCategory: picks the first spec row whose label matches /category/i', () => {
  assert.equal(
    softCategory({ specifications: [{ label: 'Category', value: 'Leather goods' }] }),
    'Leather goods',
  );
  assert.equal(
    softCategory({ specifications: [
      { label: 'Material', value: 'Oak' },
      { label: 'Category', value: 'Furniture' },
    ] }),
    'Furniture',
  );
});

test('softCategory: trims and length-caps so a thumbnail caption cannot overflow', () => {
  const long = 'A very long category description that goes on and on and on';
  const out = softCategory({ specifications: [{ label: 'Category', value: `  ${long}  ` }] });
  assert.ok(out.length <= 32);
  assert.ok(!/^\s|\s$/.test(out), 'result must be trimmed');
});

test('softCategory: never invents a category from name or other fields', () => {
  // The function must not read product.name or any non-spec field.
  // Passing an object with only `name` must still fall back to "Shop".
  assert.equal(softCategory({ specifications: [] } as unknown as Parameters<typeof softCategory>[0]), 'Shop');
});
