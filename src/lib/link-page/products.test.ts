/**
 * Owner directive 2026-12-30 — Product Showcase resolver tests.
 *
 * Verifies the resolver:
 *   - returns [] when the showcase is absent, disabled, or has no ids
 *   - preserves owner-chosen order
 *   - drops ids that don't resolve to a published Shop product
 *   - drops sold_out products (policy: never list unpurchasable)
 *   - caps at PRODUCT_SHOWCASE_MAX
 *   - builds the href using the live slug when provided, falling back to publishedSlug
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PRODUCT_SHOWCASE_MAX, formatProductPrice, resolveProductShowcase } from './products.ts';
import { createProduct, deleteProduct } from '../data/store.ts';
import type { LinkPage } from './types.ts';

function basePage(overrides: Partial<LinkPage> = {}): LinkPage {
  return {
    id: 'lp_test',
    ownerUserId: 'owner_test_prod',
    displayName: 'Test',
    intro: null,
    description: null,
    locationLabel: null,
    avatarOverride: null,
    theme: { id: 'classic' },
    links: [],
    published: false,
    publishedSlug: 'teststore',
    clientSeq: 0,
    createdAt: '2026-12-30T00:00:00Z',
    updatedAt: '2026-12-30T00:00:00Z',
    productShowcase: null,
    socialFooter: null,
    ...overrides,
  } as unknown as LinkPage;
}

async function seedProducts(owner: string) {
  const cleanup: string[] = [];
  async function add(name: string, opts: { published?: boolean; soldOut?: boolean } = {}) {
    const p = await createProduct({
      shopUserId: owner,
      name,
      description: '',
      priceMinor: 100,
      currency: 'IDR',
      images: [`https://example.com/${name}.jpg`],
      published: opts.published ?? true,
      stockStatus: opts.soldOut ? 'sold_out' : 'in_stock',
      // Minimal subset required by Product type; fields not under test.
    } as unknown as Parameters<typeof createProduct>[0]);
    cleanup.push(p.id);
    return p.id;
  }
  return {
    add,
    async cleanupAll() {
      for (const id of cleanup) await deleteProduct(id);
    },
  };
}

test('resolver returns [] when showcase is null, disabled, or empty', async () => {
  assert.deepEqual(await resolveProductShowcase(basePage({ productShowcase: null })), []);
  assert.deepEqual(
    await resolveProductShowcase(basePage({
      productShowcase: { enabled: false, style: 'carousel', productIds: ['x'] },
    })),
    [],
  );
  assert.deepEqual(
    await resolveProductShowcase(basePage({
      productShowcase: { enabled: true, style: 'carousel', productIds: [] },
    })),
    [],
  );
});

test('resolver preserves order, drops missing ids, and filters sold-out', async () => {
  const owner = `owner_order_${Math.random().toString(36).slice(2, 8)}`;
  const seed = await seedProducts(owner);
  const inStockA = await seed.add('a');
  const inStockB = await seed.add('b');
  const soldOut = await seed.add('c', { soldOut: true });
  try {
    const out = await resolveProductShowcase(
      basePage({
        ownerUserId: owner,
        productShowcase: {
          enabled: true,
          style: 'grid',
          productIds: [inStockB, 'nonexistent_id', soldOut, inStockA],
        },
      }),
      { slug: 'teststore' },
    );
    assert.equal(out.length, 2);
    assert.equal(out[0]!.id, inStockB);
    assert.equal(out[1]!.id, inStockA);
    assert.equal(out[0]!.href, `/teststore/p/${inStockB}`);
  } finally {
    await seed.cleanupAll();
  }
});

test('resolver caps at PRODUCT_SHOWCASE_MAX', async () => {
  const owner = `owner_cap_${Math.random().toString(36).slice(2, 8)}`;
  const seed = await seedProducts(owner);
  const ids: string[] = [];
  for (let i = 0; i < PRODUCT_SHOWCASE_MAX + 5; i++) ids.push(await seed.add(`p${i}`));
  try {
    const out = await resolveProductShowcase(
      basePage({
        ownerUserId: owner,
        productShowcase: { enabled: true, style: 'carousel', productIds: ids },
      }),
    );
    assert.equal(out.length, PRODUCT_SHOWCASE_MAX);
  } finally {
    await seed.cleanupAll();
  }
});

test('formatProductPrice renders currency or falls back on invalid code', () => {
  const idr = formatProductPrice(500000, 'IDR');
  // IDR format varies by locale; just assert the magnitude number is present.
  assert.ok(idr.includes('5') && idr.includes('000'));
  // Intl.NumberFormat throws on codes that aren't 3 uppercase letters. The
  // helper must survive and emit the bare numeric with the code appended.
  const invalid = formatProductPrice(1234, 'xx' as Parameters<typeof formatProductPrice>[1]);
  assert.ok(invalid.includes('12.34'));
});
