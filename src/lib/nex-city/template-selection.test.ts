/**
 * NEX City v3 Stage 4.b — template selection tests.
 *
 * Exercises `resolveTemplateForPlacement` against the real store in an
 * isolated tempdir. Covers the selection rules laid out in the module's
 * header comment:
 *
 *   • Explicit override wins when the referenced template is published.
 *   • Explicit override → missing template → null. No category fallback.
 *   • Explicit override → unpublished template → null. No category
 *     fallback. (Sealed — the public must never see an unpublished
 *     template even if a category sibling would otherwise match.)
 *   • No override + businessCategory → first published match
 *     (category or compatibleCategories), sorted by slug (deterministic).
 *   • No override + businessCategory that nothing matches → null.
 *   • No override + no category → null.
 *   • Never throws, even for malformed template ids.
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
} from './store.ts';
import { resolveTemplateForPlacement } from './template-selection.ts';
import type {
  CityMerchantPlacement,
  CityStorefrontTemplate,
} from './types.ts';

async function inTempCwd<T>(fn: () => Promise<T>): Promise<T> {
  const original = process.cwd();
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'nex-city-sel-'));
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

function tpl(overrides: Partial<CityStorefrontTemplate>): CityStorefrontTemplate {
  return {
    id: 'tpl-default',
    slug: 'default',
    label: 'Default',
    storefrontAssetId: 'asset-shared',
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
    createdAt: '2027-01-01T00:00:00.000Z',
    updatedAt: '2027-01-01T00:00:00.000Z',
    backgroundAssetId: null,
    ...overrides,
  };
}

function placement(
  overrides: Partial<CityMerchantPlacement> = {},
): CityMerchantPlacement {
  return {
    country: null,
    id: 'p-test',
    businessId: 'biz-test',
    environmentId: 'env-placeholder',
    displayContext: 'nex_city',
    locationVerified: false,
    realLatitude: null,
    realLongitude: null,
    illustrativePosition: null,
    promotedUntil: null,
    organicRank: 0,
    addedBy: 'hq-seed',
    approvedBy: null,
    createdAt: '2027-01-01T00:00:00.000Z',
    streetId: null,
    slotIndex: null,
    streetStorefrontAssetId: null,
    externalShopHref: null,
    productSourceId: 'lib-data-store',
    timezone: null,
    openingHours: null,
    businessCategory: null,
    storefrontTemplateId: null,
    storefrontApprovedByBusinessAt: null,
    ...overrides,
  };
}

async function seedSharedAsset(): Promise<void> {
  await upsertAsset({
    id: 'asset-shared',
    kind: 'image',
    url: 'https://cdn.example.com/shared.jpg',
    licence: 'HQ',
    uploadedBy: 'admin-1',
    createdAt: '2027-01-01T00:00:00.000Z',
  });
}

/* ───────────────────────── Explicit override ───────────────────────── */

test('explicit override: returns the template when id matches and is published', async () => {
  await inTempCwd(async () => {
    await seedSharedAsset();
    await upsertStorefrontTemplate(
      tpl({ id: 'tpl-a', slug: 'a', isPublished: true }),
    );
    const out = await resolveTemplateForPlacement(
      placement({ storefrontTemplateId: 'tpl-a' }),
    );
    assert.ok(out);
    assert.equal(out.id, 'tpl-a');
  });
});

test('explicit override: wins over category match when both could apply', async () => {
  await inTempCwd(async () => {
    await seedSharedAsset();
    // Two candidates in the same category.
    await upsertStorefrontTemplate(
      tpl({
        id: 'tpl-a',
        slug: 'a-first-alphabetically',
        category: 'construction-tools',
      }),
    );
    await upsertStorefrontTemplate(
      tpl({ id: 'tpl-b', slug: 'b-second', category: 'construction-tools' }),
    );
    // Explicit override selects the one that is NOT the category-first pick.
    const out = await resolveTemplateForPlacement(
      placement({
        businessCategory: 'construction-tools',
        storefrontTemplateId: 'tpl-b',
      }),
    );
    assert.ok(out);
    assert.equal(out.id, 'tpl-b');
  });
});

test('explicit override: missing template → null (NOT category fallback)', async () => {
  await inTempCwd(async () => {
    await seedSharedAsset();
    await upsertStorefrontTemplate(
      tpl({
        id: 'tpl-cat',
        slug: 'cat',
        category: 'construction-tools',
      }),
    );
    const out = await resolveTemplateForPlacement(
      placement({
        businessCategory: 'construction-tools',
        storefrontTemplateId: 'tpl-does-not-exist',
      }),
    );
    assert.equal(out, null);
  });
});

test('explicit override: unpublished template → null (NOT category fallback)', async () => {
  await inTempCwd(async () => {
    await seedSharedAsset();
    await upsertStorefrontTemplate(
      tpl({
        id: 'tpl-unpublished',
        slug: 'unpub',
        category: 'construction-tools',
        isPublished: false,
      }),
    );
    await upsertStorefrontTemplate(
      tpl({
        id: 'tpl-cat',
        slug: 'cat',
        category: 'construction-tools',
        isPublished: true,
      }),
    );
    const out = await resolveTemplateForPlacement(
      placement({
        businessCategory: 'construction-tools',
        storefrontTemplateId: 'tpl-unpublished',
      }),
    );
    assert.equal(
      out,
      null,
      'unpublished override must NOT silently fall back to a category sibling',
    );
  });
});

/* ───────────────────────── Category match ───────────────────────── */

test('category match: returns the first published match sorted by slug', async () => {
  await inTempCwd(async () => {
    await seedSharedAsset();
    await upsertStorefrontTemplate(
      tpl({
        id: 'tpl-z',
        slug: 'z-last',
        category: 'construction-tools',
      }),
    );
    await upsertStorefrontTemplate(
      tpl({
        id: 'tpl-a',
        slug: 'a-first',
        category: 'construction-tools',
      }),
    );
    const out = await resolveTemplateForPlacement(
      placement({ businessCategory: 'construction-tools' }),
    );
    assert.ok(out);
    assert.equal(out.id, 'tpl-a');
  });
});

test('category match: compatibleCategories also qualifies', async () => {
  await inTempCwd(async () => {
    await seedSharedAsset();
    await upsertStorefrontTemplate(
      tpl({
        id: 'tpl-compat',
        slug: 'compat',
        category: 'construction-tools',
        compatibleCategories: ['construction-tools', 'building-materials'],
      }),
    );
    const out = await resolveTemplateForPlacement(
      placement({ businessCategory: 'building-materials' }),
    );
    assert.ok(out);
    assert.equal(out.id, 'tpl-compat');
  });
});

test('category match: unpublished templates are excluded', async () => {
  await inTempCwd(async () => {
    await seedSharedAsset();
    await upsertStorefrontTemplate(
      tpl({
        id: 'tpl-a',
        slug: 'a-unpub',
        category: 'construction-tools',
        isPublished: false,
      }),
    );
    await upsertStorefrontTemplate(
      tpl({
        id: 'tpl-b',
        slug: 'b-pub',
        category: 'construction-tools',
        isPublished: true,
      }),
    );
    const out = await resolveTemplateForPlacement(
      placement({ businessCategory: 'construction-tools' }),
    );
    assert.ok(out);
    assert.equal(
      out.id,
      'tpl-b',
      'the unpublished one must not be returned even though it sorts first',
    );
  });
});

test('category match: no match in category → null', async () => {
  await inTempCwd(async () => {
    await seedSharedAsset();
    await upsertStorefrontTemplate(
      tpl({
        id: 'tpl-cat',
        slug: 'cat',
        category: 'construction-tools',
      }),
    );
    const out = await resolveTemplateForPlacement(
      placement({ businessCategory: 'groceries' }),
    );
    assert.equal(out, null);
  });
});

/* ───────────────────────── No override, no category ───────────────────────── */

test('no override + no category → null', async () => {
  await inTempCwd(async () => {
    await seedSharedAsset();
    await upsertStorefrontTemplate(
      tpl({ id: 'tpl-cat', slug: 'cat', category: 'construction-tools' }),
    );
    const out = await resolveTemplateForPlacement(placement());
    assert.equal(out, null);
  });
});

test('empty-string category is treated as absent', async () => {
  await inTempCwd(async () => {
    await seedSharedAsset();
    await upsertStorefrontTemplate(
      tpl({ id: 'tpl-cat', slug: 'cat', category: 'construction-tools' }),
    );
    const out = await resolveTemplateForPlacement(
      placement({ businessCategory: '' as unknown as string }),
    );
    assert.equal(out, null);
  });
});

test('empty-string storefrontTemplateId is treated as absent and falls back to category', async () => {
  await inTempCwd(async () => {
    await seedSharedAsset();
    await upsertStorefrontTemplate(
      tpl({ id: 'tpl-cat', slug: 'cat', category: 'construction-tools' }),
    );
    const out = await resolveTemplateForPlacement(
      placement({
        businessCategory: 'construction-tools',
        // Normally the store validator rejects empty strings, but we
        // defend against a legacy row slipping in via direct JSON edit.
        storefrontTemplateId: '' as unknown as string,
      }),
    );
    assert.ok(out);
    assert.equal(out.id, 'tpl-cat');
  });
});

/* ───────────────────────── Safety ───────────────────────── */

test('resolveTemplateForPlacement never throws on unknown ids', async () => {
  await inTempCwd(async () => {
    await seedSharedAsset();
    // No templates registered — every branch should still return null.
    const outA = await resolveTemplateForPlacement(
      placement({ storefrontTemplateId: 'nope' }),
    );
    assert.equal(outA, null);
    const outB = await resolveTemplateForPlacement(
      placement({ businessCategory: 'ghost' }),
    );
    assert.equal(outB, null);
  });
});

test('resolveTemplateForPlacement: selection is deterministic across repeat calls', async () => {
  await inTempCwd(async () => {
    await seedSharedAsset();
    // Three siblings — deterministic sort by slug.
    for (const [id, slug] of [
      ['tpl-c', 'c'],
      ['tpl-a', 'a'],
      ['tpl-b', 'b'],
    ]) {
      await upsertStorefrontTemplate(
        tpl({ id, slug, category: 'construction-tools' }),
      );
    }
    const first = await resolveTemplateForPlacement(
      placement({ businessCategory: 'construction-tools' }),
    );
    const second = await resolveTemplateForPlacement(
      placement({ businessCategory: 'construction-tools' }),
    );
    assert.ok(first);
    assert.ok(second);
    assert.equal(first.id, second.id);
    assert.equal(first.id, 'tpl-a');
  });
});
