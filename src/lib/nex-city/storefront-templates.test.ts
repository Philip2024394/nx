/**
 * NEX City v3 Stage 4.a — storefront template store + geometry validator.
 *
 * Covers:
 *   • validateBillboardGeometry — every rejection branch.
 *   • upsertStorefrontTemplate — accepts, rejects duplicate slug,
 *     rejects missing CityAsset FK, rejects malformed geometry.
 *   • list/get/getBySlug.
 *   • deleteStorefrontTemplate — success, non-existent, refuses when a
 *     placement still references the template.
 *   • upsertPlacement — cascade invariants for the three new fields
 *     (businessCategory, storefrontTemplateId, storefrontApprovedByBusinessAt).
 *
 * Each test runs in its own tempdir via `inTempCwd` so the store cache
 * is isolated, matching the pattern used in store.test.ts.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
  __resetNexCityStoreCache,
  deleteStorefrontTemplate,
  getStorefrontTemplate,
  getStorefrontTemplateBySlug,
  getStreetBySlug,
  listStorefrontTemplates,
  upsertAsset,
  upsertPlacement,
  upsertStorefrontTemplate,
  validateBillboardGeometry,
} from './store.ts';
import { seedNexCity } from './seed.ts';
import type {
  BillboardGeometry,
  CityMerchantPlacement,
  CityStorefrontTemplate,
} from './types.ts';

async function inTempCwd<T>(fn: () => Promise<T>): Promise<T> {
  const original = process.cwd();
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'nex-city-tpl-'));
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

function sampleGeometry(
  overrides: Partial<BillboardGeometry> = {},
): BillboardGeometry {
  return {
    corners: [
      { x: 0.12, y: 0.08 },
      { x: 0.88, y: 0.1 },
      { x: 0.86, y: 0.2 },
      { x: 0.14, y: 0.19 },
    ],
    safeInset: 0.06,
    text: {
      fontFamily: "'Bebas Neue', Arial, sans-serif",
      fontWeight: 700,
      colour: '#ffffff',
      strokeColour: '#000000',
      strokeWidth: 2,
      align: 'center',
      maxChars: 18,
      lineHeight: 1.05,
    },
    ...overrides,
  };
}

function sampleTemplate(
  overrides: Partial<CityStorefrontTemplate> = {},
): CityStorefrontTemplate {
  return {
    id: 'tpl-industrial-01',
    slug: 'industrial-signboard-01',
    label: 'Industrial signboard (rooftop rectangular)',
    storefrontAssetId: 'asset-industrial-01',
    billboard: sampleGeometry(),
    category: 'construction-tools',
    compatibleCategories: ['construction-tools', 'building-materials'],
    isPublished: true,
    createdBy: 'admin-1',
    createdAt: '2027-01-01T00:00:00.000Z',
    updatedAt: '2027-01-01T00:00:00.000Z',
    backgroundAssetId: null,
    ...overrides,
  };
}

async function seedAssetAndTemplate(): Promise<CityStorefrontTemplate> {
  await upsertAsset({
    id: 'asset-industrial-01',
    kind: 'image',
    url: 'https://cdn.example.com/industrial-01.jpg',
    licence: 'HQ-commissioned',
    uploadedBy: 'admin-1',
    createdAt: '2027-01-01T00:00:00.000Z',
  });
  const tpl = sampleTemplate();
  await upsertStorefrontTemplate(tpl);
  return tpl;
}

function basePlacement(
  overrides: Partial<CityMerchantPlacement>,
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

/* ───────────────────────── Geometry validator ───────────────────────── */

test('validateBillboardGeometry: accepts a valid record', () => {
  validateBillboardGeometry(sampleGeometry());
});

test('validateBillboardGeometry: rejects when corners is not an array', () => {
  assert.throws(
    () =>
      validateBillboardGeometry(
        sampleGeometry({ corners: 'nope' as unknown as BillboardGeometry['corners'] }),
      ),
    /corners must be exactly 4 points/,
  );
});

test('validateBillboardGeometry: rejects when corners length !== 4', () => {
  assert.throws(
    () =>
      validateBillboardGeometry(
        sampleGeometry({
          corners: [
            { x: 0, y: 0 },
            { x: 1, y: 0 },
            { x: 1, y: 1 },
          ] as unknown as BillboardGeometry['corners'],
        }),
      ),
    /corners must be exactly 4 points/,
  );
});

test('validateBillboardGeometry: rejects corner with out-of-range x', () => {
  assert.throws(
    () =>
      validateBillboardGeometry(
        sampleGeometry({
          corners: [
            { x: -0.1, y: 0 },
            { x: 1, y: 0 },
            { x: 1, y: 1 },
            { x: 0, y: 1 },
          ],
        }),
      ),
    /corners\[0\]\.x/,
  );
});

test('validateBillboardGeometry: rejects corner with NaN y', () => {
  assert.throws(
    () =>
      validateBillboardGeometry(
        sampleGeometry({
          corners: [
            { x: 0, y: Number.NaN },
            { x: 1, y: 0 },
            { x: 1, y: 1 },
            { x: 0, y: 1 },
          ],
        }),
      ),
    /corners\[0\]\.y/,
  );
});

test('validateBillboardGeometry: rejects safeInset > 0.25', () => {
  assert.throws(
    () => validateBillboardGeometry(sampleGeometry({ safeInset: 0.3 })),
    /safeInset/,
  );
});

test('validateBillboardGeometry: rejects safeInset < 0', () => {
  assert.throws(
    () => validateBillboardGeometry(sampleGeometry({ safeInset: -0.01 })),
    /safeInset/,
  );
});

test('validateBillboardGeometry: rejects fontWeight out of 100..900', () => {
  assert.throws(
    () =>
      validateBillboardGeometry(
        sampleGeometry({ text: { ...sampleGeometry().text, fontWeight: 50 } }),
      ),
    /fontWeight/,
  );
});

test('validateBillboardGeometry: rejects empty fontFamily', () => {
  assert.throws(
    () =>
      validateBillboardGeometry(
        sampleGeometry({ text: { ...sampleGeometry().text, fontFamily: '' } }),
      ),
    /fontFamily/,
  );
});

test('validateBillboardGeometry: rejects invalid align', () => {
  assert.throws(
    () =>
      validateBillboardGeometry(
        sampleGeometry({
          text: {
            ...sampleGeometry().text,
            align: 'justify' as unknown as 'left',
          },
        }),
      ),
    /align/,
  );
});

test('validateBillboardGeometry: rejects maxChars <= 0', () => {
  assert.throws(
    () =>
      validateBillboardGeometry(
        sampleGeometry({ text: { ...sampleGeometry().text, maxChars: 0 } }),
      ),
    /maxChars/,
  );
});

test('validateBillboardGeometry: rejects non-integer maxChars', () => {
  assert.throws(
    () =>
      validateBillboardGeometry(
        sampleGeometry({ text: { ...sampleGeometry().text, maxChars: 12.5 } }),
      ),
    /maxChars/,
  );
});

test('validateBillboardGeometry: rejects lineHeight <= 0', () => {
  assert.throws(
    () =>
      validateBillboardGeometry(
        sampleGeometry({ text: { ...sampleGeometry().text, lineHeight: 0 } }),
      ),
    /lineHeight/,
  );
});

test('validateBillboardGeometry: rejects empty strokeColour when present', () => {
  assert.throws(
    () =>
      validateBillboardGeometry(
        sampleGeometry({
          text: { ...sampleGeometry().text, strokeColour: '' },
        }),
      ),
    /strokeColour/,
  );
});

test('validateBillboardGeometry: rejects negative strokeWidth', () => {
  assert.throws(
    () =>
      validateBillboardGeometry(
        sampleGeometry({
          text: { ...sampleGeometry().text, strokeWidth: -1 },
        }),
      ),
    /strokeWidth/,
  );
});

/* ───────────────────────── Template CRUD ───────────────────────── */

test('upsertStorefrontTemplate: roundtrip create + get + getBySlug', async () => {
  await inTempCwd(async () => {
    await seedAssetAndTemplate();
    const byId = await getStorefrontTemplate('tpl-industrial-01');
    assert.ok(byId);
    assert.equal(byId!.label, 'Industrial signboard (rooftop rectangular)');
    const bySlug = await getStorefrontTemplateBySlug('industrial-signboard-01');
    assert.ok(bySlug);
    assert.equal(bySlug!.id, 'tpl-industrial-01');
  });
});

test('upsertStorefrontTemplate: update preserves id', async () => {
  await inTempCwd(async () => {
    await seedAssetAndTemplate();
    await upsertStorefrontTemplate(sampleTemplate({ label: 'Renamed' }));
    const row = await getStorefrontTemplate('tpl-industrial-01');
    assert.equal(row!.label, 'Renamed');
  });
});

test('upsertStorefrontTemplate: rejects duplicate slug on a different id', async () => {
  await inTempCwd(async () => {
    await seedAssetAndTemplate();
    await assert.rejects(
      () =>
        upsertStorefrontTemplate(
          sampleTemplate({ id: 'tpl-other', slug: 'industrial-signboard-01' }),
        ),
      /slug.*already taken/,
    );
  });
});

test('upsertStorefrontTemplate: rejects empty slug', async () => {
  await inTempCwd(async () => {
    await seedAssetAndTemplate();
    await assert.rejects(
      () =>
        upsertStorefrontTemplate(
          sampleTemplate({ id: 'tpl-bad-slug', slug: '' }),
        ),
      /slug/,
    );
  });
});

test('upsertStorefrontTemplate: rejects empty label', async () => {
  await inTempCwd(async () => {
    await seedAssetAndTemplate();
    await assert.rejects(
      () =>
        upsertStorefrontTemplate(
          sampleTemplate({ id: 'tpl-bad-label', slug: 'x', label: '' }),
        ),
      /label/,
    );
  });
});

test('upsertStorefrontTemplate: rejects missing CityAsset FK', async () => {
  await inTempCwd(async () => {
    await seedNexCity();
    await assert.rejects(
      () =>
        upsertStorefrontTemplate(
          sampleTemplate({ storefrontAssetId: 'no-such-asset' }),
        ),
      /storefrontAssetId.*does not match any CityAsset/,
    );
  });
});

test('upsertStorefrontTemplate: rejects empty-string compatibleCategories entry', async () => {
  await inTempCwd(async () => {
    await seedAssetAndTemplate();
    await assert.rejects(
      () =>
        upsertStorefrontTemplate(
          sampleTemplate({
            id: 'tpl-bad-cat',
            slug: 'bad-cat',
            compatibleCategories: ['construction-tools', ''],
          }),
        ),
      /compatibleCategories/,
    );
  });
});

test('upsertStorefrontTemplate: rejects malformed billboard geometry', async () => {
  await inTempCwd(async () => {
    await seedAssetAndTemplate();
    await assert.rejects(
      () =>
        upsertStorefrontTemplate(
          sampleTemplate({
            id: 'tpl-bad-geom',
            slug: 'bad-geom',
            billboard: sampleGeometry({ safeInset: 5 }),
          }),
        ),
      /safeInset/,
    );
  });
});

test('listStorefrontTemplates: returns all by default, sorted by slug', async () => {
  await inTempCwd(async () => {
    await seedAssetAndTemplate();
    await upsertStorefrontTemplate(
      sampleTemplate({
        id: 'tpl-a',
        slug: 'apparel-01',
        label: 'Apparel',
        category: 'fashion',
        compatibleCategories: ['fashion'],
      }),
    );
    const rows = await listStorefrontTemplates();
    assert.equal(rows.length, 2);
    assert.deepEqual(
      rows.map((r) => r.slug),
      ['apparel-01', 'industrial-signboard-01'],
    );
  });
});

test('listStorefrontTemplates: publishedOnly filter', async () => {
  await inTempCwd(async () => {
    await seedAssetAndTemplate();
    await upsertStorefrontTemplate(
      sampleTemplate({
        id: 'tpl-draft',
        slug: 'draft-01',
        isPublished: false,
      }),
    );
    const all = await listStorefrontTemplates();
    assert.equal(all.length, 2);
    const published = await listStorefrontTemplates({ publishedOnly: true });
    assert.equal(published.length, 1);
    assert.equal(published[0]!.slug, 'industrial-signboard-01');
  });
});

test('listStorefrontTemplates: category filter matches category OR compatibleCategories', async () => {
  await inTempCwd(async () => {
    await seedAssetAndTemplate();
    // Primary category hits
    const primary = await listStorefrontTemplates({
      category: 'construction-tools',
    });
    assert.equal(primary.length, 1);
    // Compatible category hits
    const compatible = await listStorefrontTemplates({
      category: 'building-materials',
    });
    assert.equal(compatible.length, 1);
    // Unrelated category misses
    const miss = await listStorefrontTemplates({ category: 'fashion' });
    assert.equal(miss.length, 0);
  });
});

test('getStorefrontTemplate: unknown id → null', async () => {
  await inTempCwd(async () => {
    await seedAssetAndTemplate();
    assert.equal(await getStorefrontTemplate('nope'), null);
  });
});

test('getStorefrontTemplateBySlug: unknown slug → null', async () => {
  await inTempCwd(async () => {
    await seedAssetAndTemplate();
    assert.equal(await getStorefrontTemplateBySlug('nope'), null);
  });
});

test('deleteStorefrontTemplate: removes record; returns false on second delete', async () => {
  await inTempCwd(async () => {
    await seedAssetAndTemplate();
    assert.equal(await deleteStorefrontTemplate('tpl-industrial-01'), true);
    assert.equal(await getStorefrontTemplate('tpl-industrial-01'), null);
    assert.equal(await deleteStorefrontTemplate('tpl-industrial-01'), false);
  });
});

test('deleteStorefrontTemplate: refuses when a placement still references the template', async () => {
  await inTempCwd(async () => {
    await seedNexCity();
    await seedAssetAndTemplate();
    const st = await getStreetBySlug('construction-tools', 'scaffolding-street');
    assert.ok(st);
    await upsertPlacement(
      basePlacement({
        id: 'p-ref',
        environmentId: st!.environmentId,
        streetId: st!.id,
        slotIndex: 0,
        storefrontTemplateId: 'tpl-industrial-01',
      }),
    );
    await assert.rejects(
      () => deleteStorefrontTemplate('tpl-industrial-01'),
      /still referenced by placement/,
    );
  });
});

/* ───────────────────────── Placement cascade invariants ───────────────────────── */

test('upsertPlacement: accepts null for all three new fields', async () => {
  await inTempCwd(async () => {
    await seedNexCity();
    const st = await getStreetBySlug('construction-tools', 'scaffolding-street');
    await upsertPlacement(
      basePlacement({
        id: 'p-null-stage4',
        environmentId: st!.environmentId,
        streetId: st!.id,
        slotIndex: 0,
      }),
    );
  });
});

test('upsertPlacement: rejects empty-string businessCategory', async () => {
  await inTempCwd(async () => {
    await seedNexCity();
    const st = await getStreetBySlug('construction-tools', 'scaffolding-street');
    await assert.rejects(
      () =>
        upsertPlacement(
          basePlacement({
            id: 'p-empty-cat',
            environmentId: st!.environmentId,
            streetId: st!.id,
            slotIndex: 0,
            businessCategory: '',
          }),
        ),
      /businessCategory/,
    );
  });
});

test('upsertPlacement: rejects storefrontTemplateId that does not resolve', async () => {
  await inTempCwd(async () => {
    await seedNexCity();
    const st = await getStreetBySlug('construction-tools', 'scaffolding-street');
    await assert.rejects(
      () =>
        upsertPlacement(
          basePlacement({
            id: 'p-bad-tpl',
            environmentId: st!.environmentId,
            streetId: st!.id,
            slotIndex: 0,
            storefrontTemplateId: 'tpl-does-not-exist',
          }),
        ),
      /storefrontTemplateId/,
    );
  });
});

test('upsertPlacement: accepts storefrontTemplateId that resolves', async () => {
  await inTempCwd(async () => {
    await seedNexCity();
    await seedAssetAndTemplate();
    const st = await getStreetBySlug('construction-tools', 'scaffolding-street');
    await upsertPlacement(
      basePlacement({
        id: 'p-good-tpl',
        environmentId: st!.environmentId,
        streetId: st!.id,
        slotIndex: 0,
        storefrontTemplateId: 'tpl-industrial-01',
        businessCategory: 'construction-tools',
      }),
    );
  });
});

test('upsertPlacement: rejects storefrontApprovedByBusinessAt when no template assigned', async () => {
  await inTempCwd(async () => {
    await seedNexCity();
    const st = await getStreetBySlug('construction-tools', 'scaffolding-street');
    await assert.rejects(
      () =>
        upsertPlacement(
          basePlacement({
            id: 'p-orphan-approval',
            environmentId: st!.environmentId,
            streetId: st!.id,
            slotIndex: 0,
            storefrontTemplateId: null,
            storefrontApprovedByBusinessAt: '2027-01-02T00:00:00.000Z',
          }),
        ),
      /cannot be set when no storefrontTemplateId/,
    );
  });
});

test('upsertPlacement: rejects malformed storefrontApprovedByBusinessAt', async () => {
  await inTempCwd(async () => {
    await seedNexCity();
    await seedAssetAndTemplate();
    const st = await getStreetBySlug('construction-tools', 'scaffolding-street');
    await assert.rejects(
      () =>
        upsertPlacement(
          basePlacement({
            id: 'p-bad-ts',
            environmentId: st!.environmentId,
            streetId: st!.id,
            slotIndex: 0,
            storefrontTemplateId: 'tpl-industrial-01',
            storefrontApprovedByBusinessAt: 'not-a-date',
          }),
        ),
      /storefrontApprovedByBusinessAt/,
    );
  });
});

test('upsertPlacement: accepts well-formed template + approval timestamp combo', async () => {
  await inTempCwd(async () => {
    await seedNexCity();
    await seedAssetAndTemplate();
    const st = await getStreetBySlug('construction-tools', 'scaffolding-street');
    await upsertPlacement(
      basePlacement({
        id: 'p-ok',
        environmentId: st!.environmentId,
        streetId: st!.id,
        slotIndex: 0,
        storefrontTemplateId: 'tpl-industrial-01',
        storefrontApprovedByBusinessAt: '2027-01-02T00:00:00.000Z',
        businessCategory: 'construction-tools',
      }),
    );
  });
});
