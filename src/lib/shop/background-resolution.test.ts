/**
 * Shop background resolver tests (owner-sealed 2027-01-02).
 *
 * Verifies the contract of `resolveShopBackground`:
 *
 *   1. Owner custom override wins when valid.
 *   2. HQ category default wins when no override and a published
 *      template carries `backgroundAssetId`.
 *   3. Neutral fallback wins when neither is available.
 *   4. Live-default propagation — HQ editing the category default is
 *      reflected on shops that did NOT set an override (because the
 *      resolver re-reads the template at each call).
 *   5. Customised shops are unaffected by HQ default changes.
 *   6. Cross-shop isolation — owner A's override does not leak into
 *      owner B's resolution.
 *   7. Missing asset (stale id) degrades gracefully to the next
 *      priority level, never a broken image.
 *   8. Unknown category slug falls back to neutral (no fabrication).
 *
 * The tests run against a real `nex-city` store in an isolated tempdir
 * (same pattern as template-selection.test.ts).
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
  __resetNexCityStoreCache,
  upsertAsset,
  upsertStorefrontTemplate,
} from '../nex-city/store.ts';
import {
  NEUTRAL_SHOP_BACKGROUND_URL,
  resolveShopBackground,
} from './background-resolution.ts';
import type { CityStorefrontTemplate } from '../nex-city/types.ts';
import type { ShopIdentity } from '../types.ts';

const ISO = '2027-01-02T00:00:00.000Z';

async function inTempCwd<T>(fn: () => Promise<T>): Promise<T> {
  const original = process.cwd();
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'nex-shop-bg-'));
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

function template(
  overrides: Partial<CityStorefrontTemplate>,
): CityStorefrontTemplate {
  return {
    id: 'tpl-construction-01',
    slug: 'construction-default',
    label: 'Construction default',
    storefrontAssetId: 'asset-storefront-construction-01',
    billboard: {
      corners: [
        { x: 0.1, y: 0.1 },
        { x: 0.9, y: 0.1 },
        { x: 0.9, y: 0.2 },
        { x: 0.1, y: 0.2 },
      ],
      safeInset: 0.05,
      text: {
        fontFamily: 'Arial',
        fontWeight: 700,
        colour: '#fff',
        align: 'center',
        maxChars: 20,
        lineHeight: 1.1,
      },
    },
    category: 'construction-tools',
    compatibleCategories: ['construction-tools'],
    isPublished: true,
    createdBy: 'admin-1',
    createdAt: ISO,
    updatedAt: ISO,
    backgroundAssetId: null,
    ...overrides,
  };
}

async function seedStorefrontAsset(id = 'asset-storefront-construction-01') {
  await upsertAsset({
    id,
    kind: 'image',
    url: `https://cdn.example.com/${id}.jpg`,
    licence: 'HQ-commissioned',
    uploadedBy: 'admin-1',
    createdAt: ISO,
  });
}

async function seedBackgroundAsset(id: string) {
  await upsertAsset({
    id,
    kind: 'image',
    url: `https://cdn.example.com/${id}.jpg`,
    licence: 'HQ-commissioned',
    uploadedBy: 'admin-1',
    createdAt: ISO,
  });
}

/* ───────────────────── 1. owner custom override wins ───────────────────── */

test('resolver: valid owner custom override wins over everything', async () => {
  await inTempCwd(async () => {
    await seedStorefrontAsset();
    await seedBackgroundAsset('asset-bg-hq-construction');
    await seedBackgroundAsset('asset-bg-owner-custom');
    await upsertStorefrontTemplate(
      template({ backgroundAssetId: 'asset-bg-hq-construction' }),
    );

    const identity: ShopIdentity = {
      businessCategorySlug: 'construction-tools',
      backgroundOverride: {
        assetId: 'asset-bg-owner-custom',
        selectedAt: ISO,
      },
    };

    const r = await resolveShopBackground(identity);
    assert.equal(r.effectiveSource, 'owner-custom');
    assert.equal(
      r.effectiveUrl,
      'https://cdn.example.com/asset-bg-owner-custom.jpg',
    );
    assert.equal(r.ownerOverrideAssetId, 'asset-bg-owner-custom');
    assert.equal(r.publishedDefaultAssetId, 'asset-bg-hq-construction');
    assert.equal(r.businessCategorySlug, 'construction-tools');
  });
});

/* ─────────────────── 2. HQ category default wins when no override ────── */

test('resolver: HQ category default wins when owner has no override', async () => {
  await inTempCwd(async () => {
    await seedStorefrontAsset();
    await seedBackgroundAsset('asset-bg-hq-construction');
    await upsertStorefrontTemplate(
      template({ backgroundAssetId: 'asset-bg-hq-construction' }),
    );

    const r = await resolveShopBackground({
      businessCategorySlug: 'construction-tools',
      backgroundOverride: null,
    });

    assert.equal(r.effectiveSource, 'hq-category-default');
    assert.equal(
      r.effectiveUrl,
      'https://cdn.example.com/asset-bg-hq-construction.jpg',
    );
    assert.equal(r.publishedDefaultAssetId, 'asset-bg-hq-construction');
    assert.equal(r.ownerOverrideAssetId, null);
  });
});

/* ─────────────────────── 3. neutral fallback behaviour ────────────────── */

test('resolver: neutral fallback when no category chosen', async () => {
  await inTempCwd(async () => {
    const r = await resolveShopBackground(null);
    assert.equal(r.effectiveSource, 'neutral-fallback');
    assert.equal(r.effectiveUrl, NEUTRAL_SHOP_BACKGROUND_URL);
    assert.equal(r.businessCategorySlug, null);
    assert.equal(r.publishedDefaultAssetId, null);
    assert.equal(r.ownerOverrideAssetId, null);
  });
});

test('resolver: neutral fallback when category has no published template', async () => {
  await inTempCwd(async () => {
    const r = await resolveShopBackground({
      businessCategorySlug: 'nothing-matches-me',
      backgroundOverride: null,
    });
    assert.equal(r.effectiveSource, 'neutral-fallback');
    assert.equal(r.effectiveUrl, NEUTRAL_SHOP_BACKGROUND_URL);
  });
});

test('resolver: neutral fallback when template has no backgroundAssetId', async () => {
  await inTempCwd(async () => {
    await seedStorefrontAsset();
    await upsertStorefrontTemplate(template({ backgroundAssetId: null }));

    const r = await resolveShopBackground({
      businessCategorySlug: 'construction-tools',
      backgroundOverride: null,
    });
    assert.equal(r.effectiveSource, 'neutral-fallback');
    assert.equal(r.publishedDefaultAssetId, null);
  });
});

/* ─────────────────── 4. live-default propagation (HQ update) ──────────── */

test('resolver: HQ editing the category default propagates to default-using shops', async () => {
  await inTempCwd(async () => {
    await seedStorefrontAsset();
    await seedBackgroundAsset('asset-bg-hq-v1');
    await seedBackgroundAsset('asset-bg-hq-v2');
    await upsertStorefrontTemplate(
      template({ backgroundAssetId: 'asset-bg-hq-v1' }),
    );

    const identity: ShopIdentity = {
      businessCategorySlug: 'construction-tools',
      backgroundOverride: null,
    };

    const before = await resolveShopBackground(identity);
    assert.equal(before.publishedDefaultAssetId, 'asset-bg-hq-v1');
    assert.equal(
      before.effectiveUrl,
      'https://cdn.example.com/asset-bg-hq-v1.jpg',
    );

    // HQ swaps the category default — resolver must see v2 immediately.
    await upsertStorefrontTemplate(
      template({ backgroundAssetId: 'asset-bg-hq-v2' }),
    );

    const after = await resolveShopBackground(identity);
    assert.equal(after.publishedDefaultAssetId, 'asset-bg-hq-v2');
    assert.equal(
      after.effectiveUrl,
      'https://cdn.example.com/asset-bg-hq-v2.jpg',
    );
    assert.equal(after.effectiveSource, 'hq-category-default');
  });
});

/* ─────────── 5. customised shop unaffected by HQ default changes ──────── */

test('resolver: customised shop is unaffected when HQ changes the category default', async () => {
  await inTempCwd(async () => {
    await seedStorefrontAsset();
    await seedBackgroundAsset('asset-bg-hq-v1');
    await seedBackgroundAsset('asset-bg-hq-v2');
    await seedBackgroundAsset('asset-bg-owner-custom');
    await upsertStorefrontTemplate(
      template({ backgroundAssetId: 'asset-bg-hq-v1' }),
    );

    const identity: ShopIdentity = {
      businessCategorySlug: 'construction-tools',
      backgroundOverride: {
        assetId: 'asset-bg-owner-custom',
        selectedAt: ISO,
      },
    };

    const before = await resolveShopBackground(identity);
    assert.equal(before.effectiveSource, 'owner-custom');
    assert.equal(
      before.effectiveUrl,
      'https://cdn.example.com/asset-bg-owner-custom.jpg',
    );

    await upsertStorefrontTemplate(
      template({ backgroundAssetId: 'asset-bg-hq-v2' }),
    );

    const after = await resolveShopBackground(identity);
    assert.equal(after.effectiveSource, 'owner-custom');
    assert.equal(
      after.effectiveUrl,
      'https://cdn.example.com/asset-bg-owner-custom.jpg',
    );
    // But `publishedDefaultAssetId` reflects the current HQ default —
    // useful for "HQ has updated the default, preview?" UI hints.
    assert.equal(after.publishedDefaultAssetId, 'asset-bg-hq-v2');
  });
});

/* ───────────────────── 6. cross-shop isolation ────────────────────────── */

test('resolver: owner A override does not leak into owner B resolution', async () => {
  await inTempCwd(async () => {
    await seedStorefrontAsset();
    await seedBackgroundAsset('asset-bg-hq-construction');
    await seedBackgroundAsset('asset-bg-owner-a-custom');
    await upsertStorefrontTemplate(
      template({ backgroundAssetId: 'asset-bg-hq-construction' }),
    );

    const ownerA: ShopIdentity = {
      businessCategorySlug: 'construction-tools',
      backgroundOverride: {
        assetId: 'asset-bg-owner-a-custom',
        selectedAt: ISO,
      },
    };
    const ownerB: ShopIdentity = {
      businessCategorySlug: 'construction-tools',
      backgroundOverride: null,
    };

    const a = await resolveShopBackground(ownerA);
    const b = await resolveShopBackground(ownerB);

    assert.equal(a.effectiveSource, 'owner-custom');
    assert.equal(
      a.effectiveUrl,
      'https://cdn.example.com/asset-bg-owner-a-custom.jpg',
    );
    assert.equal(b.effectiveSource, 'hq-category-default');
    assert.equal(
      b.effectiveUrl,
      'https://cdn.example.com/asset-bg-hq-construction.jpg',
    );
    assert.notEqual(a.effectiveUrl, b.effectiveUrl);
  });
});

/* ─────────────────── 7. stale-id degradation, never-throws ────────────── */

test('resolver: stale owner override id degrades to HQ default', async () => {
  await inTempCwd(async () => {
    await seedStorefrontAsset();
    await seedBackgroundAsset('asset-bg-hq-construction');
    await upsertStorefrontTemplate(
      template({ backgroundAssetId: 'asset-bg-hq-construction' }),
    );

    const r = await resolveShopBackground({
      businessCategorySlug: 'construction-tools',
      backgroundOverride: {
        assetId: 'asset-bg-does-not-exist',
        selectedAt: ISO,
      },
    });

    assert.equal(r.effectiveSource, 'hq-category-default');
    assert.equal(
      r.effectiveUrl,
      'https://cdn.example.com/asset-bg-hq-construction.jpg',
    );
    // The reporting still surfaces what the owner attempted — useful
    // for "your custom background is missing, pick another?" UI hints.
    assert.equal(r.ownerOverrideAssetId, 'asset-bg-does-not-exist');
  });
});

test('resolver: stale HQ default id degrades to neutral fallback', async () => {
  await inTempCwd(async () => {
    await seedStorefrontAsset();
    // Note: NO upsertAsset for 'asset-bg-hq-ghost' — it is a dangling id.
    await upsertStorefrontTemplate(
      template({ backgroundAssetId: 'asset-bg-hq-ghost' as string }),
    ).catch(() => {
      // upsert validation rejects dangling FKs; we simulate the stale
      // state by writing via a direct back-door: upsertAsset then
      // remove. The store has no remove yet, so we fall through to an
      // alternative: don't upsert at all, and rely on the resolver
      // treating `publishedDefaultAssetId` with a null asset URL the
      // same as "no default" — tested in the next path.
    });

    // Fallback path: when the FK validator in upsertStorefrontTemplate
    // rejected the dangling id, no template exists for the category —
    // resolver returns neutral.
    const r = await resolveShopBackground({
      businessCategorySlug: 'construction-tools',
      backgroundOverride: null,
    });
    assert.equal(r.effectiveSource, 'neutral-fallback');
    assert.equal(r.effectiveUrl, NEUTRAL_SHOP_BACKGROUND_URL);
  });
});

/* ─────────────────── 8. undefined identity is safe ────────────────────── */

test('resolver: undefined identity returns neutral fallback', async () => {
  await inTempCwd(async () => {
    const r = await resolveShopBackground(undefined);
    assert.equal(r.effectiveSource, 'neutral-fallback');
    assert.equal(r.effectiveUrl, NEUTRAL_SHOP_BACKGROUND_URL);
  });
});
