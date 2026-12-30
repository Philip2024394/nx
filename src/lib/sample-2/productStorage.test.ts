/**
 * Sample 2 — owner product store tests (Slice B).
 *
 * Uses Node's built-in test runner. The metadata layer takes a `storage`
 * param (same pattern as ownerStorage.test.ts); the image layer accepts
 * any {@link Sample2ImageStore}, so we inject the in-memory variant.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  SAMPLE2_PRODUCTS_KEY,
  SAMPLE2_PRODUCT_LIMITS,
  SAMPLE2_PRODUCTS_SCHEMA_VERSION,
  clearAllSample2OwnerProducts,
  deleteSample2OwnerProduct,
  getSample2OwnerProduct,
  hasSample2OwnerProducts,
  listSample2OwnerProducts,
  loadEffectiveSample2Catalogue,
  loadEffectiveSample2Product,
  makeInMemorySample2ImageStore,
  ownerProductToSample2Product,
  saveSample2OwnerProduct,
  setSample2OwnerProductHasImage,
  slugifySample2Product,
  validateSample2ProductInput,
  type Sample2ProductInput,
} from './productStorage.ts';
import { SAMPLE_2_PRODUCTS } from './catalogue.ts';

/* ─── Test helpers ───────────────────────────────────────────────── */

function makeStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length(): number {
      return map.size;
    },
    clear(): void {
      map.clear();
    },
    getItem(key: string): string | null {
      return map.has(key) ? (map.get(key) as string) : null;
    },
    key(index: number): string | null {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string): void {
      map.delete(key);
    },
    setItem(key: string, value: string): void {
      map.set(key, value);
    },
  };
}

function baseInput(overrides: Partial<Sample2ProductInput> = {}): Sample2ProductInput {
  return {
    name: 'Rigger Belt Mk II',
    tagline: 'For riggers on tall work.',
    priceMinor: 9999,
    category: 'pro',
    // NX Shop sealed taxonomy — scaffolder tool-belt matches the demo
    // shop's context. Required by validation since 2026-12-30.
    department: 'tools_diy_construction',
    categoryId: 'tool_belts_scaffolder',
    features: ['Reinforced loops', 'Padded hip'],
    description: 'Demo product used by the sample-2 upload tests.',
    stock: 'in_stock',
    ...overrides,
  };
}

/* ─── slugifySample2Product ──────────────────────────────────────── */

test('slugifyProduct: lowercases and hyphenates', () => {
  assert.equal(slugifySample2Product('Rigger Belt Mk II'), 'rigger-belt-mk-ii');
});

test('slugifyProduct: strips diacritics', () => {
  assert.equal(slugifySample2Product('Café Rouge'), 'cafe-rouge');
});

test('slugifyProduct: clamps to configured max length', () => {
  const long = 'a'.repeat(SAMPLE2_PRODUCT_LIMITS.slugMax + 10);
  assert.equal(slugifySample2Product(long).length, SAMPLE2_PRODUCT_LIMITS.slugMax);
});

test('slugifyProduct: empty input yields "product"', () => {
  assert.equal(slugifySample2Product(''), 'product');
  assert.equal(slugifySample2Product('!!!'), 'product');
});

/* ─── validateSample2ProductInput ────────────────────────────────── */

test('validate: happy path returns no issues', () => {
  assert.deepEqual(validateSample2ProductInput(baseInput()), []);
});

test('validate: short name reported', () => {
  const issues = validateSample2ProductInput(baseInput({ name: 'a' }));
  assert.equal(issues.length, 1);
  assert.equal(issues[0]!.field, 'name');
});

test('validate: price out of range reported', () => {
  const low = validateSample2ProductInput(baseInput({ priceMinor: 0 }));
  assert.equal(low.length, 1);
  assert.equal(low[0]!.field, 'priceMinor');

  const high = validateSample2ProductInput(baseInput({ priceMinor: 10_000_000 }));
  assert.equal(high.length, 1);
  assert.equal(high[0]!.field, 'priceMinor');

  const frac = validateSample2ProductInput(baseInput({ priceMinor: 12.5 }));
  assert.equal(frac.length, 1);
  assert.equal(frac[0]!.field, 'priceMinor');
});

test('validate: invalid slug override reported', () => {
  const issues = validateSample2ProductInput(baseInput({ slug: 'Not A Slug!' }));
  assert.equal(issues.length, 1);
  assert.equal(issues[0]!.field, 'slug');
});

test('validate: over-length description reported', () => {
  const issues = validateSample2ProductInput(
    baseInput({ description: 'x'.repeat(SAMPLE2_PRODUCT_LIMITS.descriptionMax + 1) }),
  );
  assert.equal(issues.length, 1);
  assert.equal(issues[0]!.field, 'description');
});

test('validate: too many features reported', () => {
  const issues = validateSample2ProductInput(
    baseInput({ features: Array.from({ length: SAMPLE2_PRODUCT_LIMITS.featuresMax + 1 }, () => 'x') }),
  );
  assert.equal(issues.length, 1);
  assert.equal(issues[0]!.field, 'features');
});

/* ─── saveSample2OwnerProduct ────────────────────────────────────── */

test('save: persists a validated product with timestamps and slug', () => {
  const storage = makeStorage();
  const now = () => 100_000;
  const saved = saveSample2OwnerProduct(baseInput(), { storage, now });

  assert.equal(saved.v, SAMPLE2_PRODUCTS_SCHEMA_VERSION);
  assert.equal(saved.slug, 'rigger-belt-mk-ii');
  assert.equal(saved.name, 'Rigger Belt Mk II');
  assert.equal(saved.createdAt, 100_000);
  assert.equal(saved.updatedAt, 100_000);
  assert.equal(saved.hasImage, false);

  const list = listSample2OwnerProducts(storage);
  assert.equal(list.length, 1);
  assert.deepEqual(list[0], saved);
});

test('save: supports an explicit slug override', () => {
  const storage = makeStorage();
  const saved = saveSample2OwnerProduct(baseInput({ slug: 'custom-slug' }), { storage });
  assert.equal(saved.slug, 'custom-slug');
});

test('save: updating an existing slug preserves createdAt and bumps updatedAt', () => {
  const storage = makeStorage();
  const first = saveSample2OwnerProduct(baseInput(), { storage, now: () => 1_000 });
  const second = saveSample2OwnerProduct(
    baseInput({ name: 'Rigger Belt Mk III' }),
    { storage, now: () => 9_000, originalSlug: first.slug },
  );

  assert.equal(second.createdAt, 1_000);
  assert.equal(second.updatedAt, 9_000);
  assert.equal(second.slug, 'rigger-belt-mk-iii');
  assert.equal(listSample2OwnerProducts(storage).length, 1);
});

test('save: rejects slug collision on create', () => {
  const storage = makeStorage();
  saveSample2OwnerProduct(baseInput(), { storage });
  let caught: unknown;
  try {
    saveSample2OwnerProduct(baseInput(), { storage });
  } catch (e) {
    caught = e;
  }
  assert.ok(caught instanceof Error);
  const issues = (caught as Error & { issues?: unknown }).issues;
  assert.ok(Array.isArray(issues) && (issues as { field: string }[])[0]!.field === 'slug');
});

test('save: throws with .issues for invalid input and does not write', () => {
  const storage = makeStorage();
  let caught: unknown;
  try {
    saveSample2OwnerProduct(baseInput({ priceMinor: -1 }), { storage });
  } catch (e) {
    caught = e;
  }
  assert.ok(caught instanceof Error);
  const issues = (caught as Error & { issues?: unknown }).issues;
  assert.ok(Array.isArray(issues) && issues.length > 0);
  assert.equal(listSample2OwnerProducts(storage).length, 0);
});

test('save: trims whitespace on persisted string fields and filters empty features', () => {
  const storage = makeStorage();
  const saved = saveSample2OwnerProduct(
    baseInput({ name: '  Padded  ', features: ['  one  ', '', '  two  '] }),
    { storage },
  );
  assert.equal(saved.name, 'Padded');
  assert.deepEqual(saved.features, ['one', 'two']);
});

/* ─── delete / clear / hasImage ─────────────────────────────────── */

test('delete: removes a saved product and is a no-op when missing', () => {
  const storage = makeStorage();
  saveSample2OwnerProduct(baseInput(), { storage });
  assert.ok(getSample2OwnerProduct('rigger-belt-mk-ii', storage));
  deleteSample2OwnerProduct('rigger-belt-mk-ii', { storage });
  assert.equal(getSample2OwnerProduct('rigger-belt-mk-ii', storage), null);
  assert.doesNotThrow(() => deleteSample2OwnerProduct('does-not-exist', { storage }));
});

test('clearAll: removes every product', () => {
  const storage = makeStorage();
  saveSample2OwnerProduct(baseInput(), { storage });
  saveSample2OwnerProduct(baseInput({ name: 'Second', slug: 'second' }), { storage });
  assert.equal(listSample2OwnerProducts(storage).length, 2);
  clearAllSample2OwnerProducts({ storage });
  assert.equal(listSample2OwnerProducts(storage).length, 0);
  assert.equal(hasSample2OwnerProducts(storage), false);
});

test('setHasImage: toggles hasImage and bumps updatedAt', () => {
  const storage = makeStorage();
  const first = saveSample2OwnerProduct(baseInput(), { storage, now: () => 1_000 });
  assert.equal(first.hasImage, false);
  setSample2OwnerProductHasImage('rigger-belt-mk-ii', true, {
    storage,
    now: () => 5_000,
  });
  const after = getSample2OwnerProduct('rigger-belt-mk-ii', storage)!;
  assert.equal(after.hasImage, true);
  assert.equal(after.updatedAt, 5_000);
  assert.equal(after.createdAt, 1_000);
});

/* ─── read + shape guards ───────────────────────────────────────── */

test('list: rejects malformed JSON and bad shapes', () => {
  const storage = makeStorage();
  storage.setItem(SAMPLE2_PRODUCTS_KEY, '{not-json');
  assert.deepEqual(listSample2OwnerProducts(storage), []);

  storage.setItem(SAMPLE2_PRODUCTS_KEY, JSON.stringify({ not: 'an array' }));
  assert.deepEqual(listSample2OwnerProducts(storage), []);

  storage.setItem(
    SAMPLE2_PRODUCTS_KEY,
    JSON.stringify([{ ...baseInput(), v: 99, slug: 'x', createdAt: 1, updatedAt: 1 }]),
  );
  assert.deepEqual(listSample2OwnerProducts(storage), []);
});

/* ─── image store (in-memory) ───────────────────────────────────── */

test('imageStore: put/get/delete/clear/keys round-trip', async () => {
  const store = makeInMemorySample2ImageStore();
  assert.equal(await store.get('a'), null);
  await store.put('a', 'data:image/png;base64,AAA');
  await store.put('b', 'data:image/png;base64,BBB');
  assert.equal(await store.get('a'), 'data:image/png;base64,AAA');
  const keys = (await store.keys()).sort();
  assert.deepEqual(keys, ['a', 'b']);
  await store.delete('a');
  assert.equal(await store.get('a'), null);
  await store.clear();
  assert.deepEqual(await store.keys(), []);
});

/* ─── ownerProductToSample2Product ──────────────────────────────── */

test('ownerProductToSample2Product: carries image data URL and picks gradient by category', () => {
  const storage = makeStorage();
  const saved = saveSample2OwnerProduct(baseInput({ category: 'specialist' }), { storage });
  const mapped = ownerProductToSample2Product(saved, 'data:image/png;base64,ZZZ');
  assert.equal(mapped.slug, saved.slug);
  assert.equal(mapped.imageDataUrl, 'data:image/png;base64,ZZZ');
  // Specialist gradient is pink-ish; just assert it's a radial-gradient string.
  assert.ok(mapped.gradient.startsWith('radial-gradient('));
});

/* ─── loadEffectiveSample2Product / Catalogue (rule c) ──────────── */

test('effective: empty owner list falls back to static catalogue', async () => {
  const storage = makeStorage();
  const imageStore = makeInMemorySample2ImageStore();
  const list = await loadEffectiveSample2Catalogue({ storage, imageStore });
  assert.equal(list.length, SAMPLE_2_PRODUCTS.length);
  assert.equal(list[0]!.slug, SAMPLE_2_PRODUCTS[0]!.slug);

  const first = await loadEffectiveSample2Product(SAMPLE_2_PRODUCTS[0]!.slug, {
    storage,
    imageStore,
  });
  assert.ok(first);
  assert.equal(first!.slug, SAMPLE_2_PRODUCTS[0]!.slug);
});

test('effective: any owner product hides the static catalogue entirely', async () => {
  const storage = makeStorage();
  const imageStore = makeInMemorySample2ImageStore();
  saveSample2OwnerProduct(baseInput({ slug: 'cool-belt' }), { storage });

  const list = await loadEffectiveSample2Catalogue({ storage, imageStore });
  assert.equal(list.length, 1);
  assert.equal(list[0]!.slug, 'cool-belt');

  // Static slug is NOT reachable once owner mode is active.
  const staticHit = await loadEffectiveSample2Product(SAMPLE_2_PRODUCTS[0]!.slug, {
    storage,
    imageStore,
  });
  assert.equal(staticHit, null);

  const ownerHit = await loadEffectiveSample2Product('cool-belt', { storage, imageStore });
  assert.ok(ownerHit);
  assert.equal(ownerHit!.slug, 'cool-belt');
  assert.equal(ownerHit!.imageDataUrl, null);
});

test('effective: owner product hydrates image data URL from image store when hasImage=true', async () => {
  const storage = makeStorage();
  const imageStore = makeInMemorySample2ImageStore();
  saveSample2OwnerProduct(baseInput({ slug: 'photo-belt' }), { storage });
  await imageStore.put('photo-belt', 'data:image/png;base64,PICPIC');
  setSample2OwnerProductHasImage('photo-belt', true, { storage });

  const product = await loadEffectiveSample2Product('photo-belt', { storage, imageStore });
  assert.ok(product);
  assert.equal(product!.imageDataUrl, 'data:image/png;base64,PICPIC');
});

test('effective: deleting all owner products returns catalogue to static defaults', async () => {
  const storage = makeStorage();
  const imageStore = makeInMemorySample2ImageStore();
  saveSample2OwnerProduct(baseInput({ slug: 'owned' }), { storage });
  assert.equal((await loadEffectiveSample2Catalogue({ storage, imageStore })).length, 1);

  clearAllSample2OwnerProducts({ storage });
  const back = await loadEffectiveSample2Catalogue({ storage, imageStore });
  assert.equal(back.length, SAMPLE_2_PRODUCTS.length);
});
