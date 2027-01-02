/**
 * NEX City v3 Stage 4.c — seed integrity for the X-Rated Boss reference
 * template.
 *
 * Confirms that `seedNexCity()` idempotently registers:
 *   • the HQ-owned storefront asset pointing at the real file under
 *     /public/uploads/city-storefronts/, and
 *   • the HQ-owned template with published=true + measured geometry.
 *
 * Also confirms:
 *   • NO placement was seeded for X-Rated Boss — the §11 rule is still
 *     intact, and the preview route relies on template lookup only.
 *   • The new template is resolvable by its slug (used by the preview
 *     route).
 *
 * Runs in a tempdir per-test so the store cache is clean.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
  __resetNexCityStoreCache,
  getAsset,
  getStorefrontTemplateBySlug,
  listPlacements,
  listStorefrontTemplates,
} from './store.ts';
import { seedNexCity, NEX_CITY_SEED_IDS } from './seed.ts';

async function inTempCwd<T>(fn: () => Promise<T>): Promise<T> {
  const original = process.cwd();
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'nex-city-seed-xrb-'));
  try {
    process.chdir(dir);
    __resetNexCityStoreCache();
    return await fn();
  } finally {
    process.chdir(original);
    __resetNexCityStoreCache();
    await fs.rm(dir, { recursive: true, force: true });
  }
}

test('seed: registers the X-Rated Boss storefront asset with real file url', async () => {
  await inTempCwd(async () => {
    await seedNexCity();
    const asset = await getAsset('asset-storefront-xrated-boss-v1');
    assert.ok(asset);
    assert.equal(
      asset!.url,
      '/uploads/city-storefronts/xrated-boss-sunset-reference.png',
    );
    assert.equal(asset!.width, 852);
    assert.equal(asset!.height, 1846);
    assert.equal(asset!.kind, 'image');
  });
});

test('seed: registers the X-Rated Boss template as published + resolvable by slug', async () => {
  await inTempCwd(async () => {
    await seedNexCity();
    const tpl = await getStorefrontTemplateBySlug('xrated-boss-sunset');
    assert.ok(tpl);
    assert.equal(tpl!.id, 'tpl-xrated-boss-v1');
    assert.equal(tpl!.isPublished, true);
    assert.equal(tpl!.storefrontAssetId, 'asset-storefront-xrated-boss-v1');
    assert.equal(tpl!.category, 'construction-tools');
    assert.deepEqual(tpl!.billboard.corners, [
      { x: 0.335, y: 0.252 },
      { x: 0.99, y: 0.242 },
      { x: 0.99, y: 0.385 },
      { x: 0.335, y: 0.375 },
    ]);
    assert.equal(tpl!.billboard.text.colour, '#ffffff');
    assert.equal(tpl!.billboard.text.align, 'center');
  });
});

test('seed: template is listed among published templates', async () => {
  await inTempCwd(async () => {
    await seedNexCity();
    const list = await listStorefrontTemplates({ publishedOnly: true });
    assert.ok(list.some((t) => t.id === 'tpl-xrated-boss-v1'));
  });
});

test('seed: §11 preserved — NO placement seeded for X-Rated Boss', async () => {
  await inTempCwd(async () => {
    await seedNexCity();
    const placements = await listPlacements({});
    assert.equal(
      placements.length,
      0,
      'seed-time placement would violate §11',
    );
  });
});

test('seed: NEX_CITY_SEED_IDS includes the new template id', () => {
  assert.ok(
    NEX_CITY_SEED_IDS.storefrontTemplates.includes('tpl-xrated-boss-v1'),
  );
  assert.ok(
    NEX_CITY_SEED_IDS.assets.includes('asset-storefront-xrated-boss-v1'),
  );
});

test('seed: idempotent — running seed twice is safe', async () => {
  await inTempCwd(async () => {
    await seedNexCity();
    await seedNexCity();
    const tpl = await getStorefrontTemplateBySlug('xrated-boss-sunset');
    assert.ok(tpl);
  });
});
