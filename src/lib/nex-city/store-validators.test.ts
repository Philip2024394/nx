/**
 * NEX City v3 — store-level validators + asset resolution.
 *
 * Two closely-related Stage 3 concerns live in this file so the scope
 * stays obvious:
 *
 *   • `upsertPlacement` rejects malformed / unsafe `externalShopHref`
 *     values before anything persists.
 *   • `resolveCityAssetUrl` returns null safely for null / unknown /
 *     empty ids, and never throws on store read failure.
 *
 * Each test runs in its own tempdir (via `inTempCwd`) so the store cache
 * is isolated. The helper mirrors the pattern used in store.test.ts.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
  __resetNexCityStoreCache,
  getStreetBySlug,
  upsertAsset,
  upsertPlacement,
} from './store.ts';
import { resolveCityAssetUrl } from './asset-resolution.ts';
import { seedNexCity } from './seed.ts';
import type { CityMerchantPlacement } from './types.ts';

async function inTempCwd<T>(fn: () => Promise<T>): Promise<T> {
  const original = process.cwd();
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'nex-city-validators-'));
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

/* ───────────────────── externalShopHref — accepted ───────────────────── */

test('upsertPlacement: null externalShopHref is accepted (default entrance)', async () => {
  await inTempCwd(async () => {
    await seedNexCity();
    const st = await getStreetBySlug('construction-tools', 'scaffolding-street');
    assert.ok(st);
    await upsertPlacement(
      basePlacement({
        id: 'p-null-href',
        environmentId: st!.environmentId,
        streetId: st!.id,
        slotIndex: 0,
        externalShopHref: null,
      }),
    );
  });
});

test('upsertPlacement: absolute path externalShopHref is accepted', async () => {
  await inTempCwd(async () => {
    await seedNexCity();
    const st = await getStreetBySlug('construction-tools', 'scaffolding-street');
    await upsertPlacement(
      basePlacement({
        id: 'p-abs',
        environmentId: st!.environmentId,
        streetId: st!.id,
        slotIndex: 1,
        externalShopHref: '/x-rated-boss',
      }),
    );
  });
});

test('upsertPlacement: absolute path with query string is accepted', async () => {
  await inTempCwd(async () => {
    await seedNexCity();
    const st = await getStreetBySlug('construction-tools', 'scaffolding-street');
    await upsertPlacement(
      basePlacement({
        id: 'p-query',
        environmentId: st!.environmentId,
        streetId: st!.id,
        slotIndex: 2,
        externalShopHref: '/x-rated-boss?placementId=p-query',
      }),
    );
  });
});

test('upsertPlacement: valid https:// URL is accepted', async () => {
  await inTempCwd(async () => {
    await seedNexCity();
    const st = await getStreetBySlug('construction-tools', 'scaffolding-street');
    await upsertPlacement(
      basePlacement({
        id: 'p-https',
        environmentId: st!.environmentId,
        streetId: st!.id,
        slotIndex: 3,
        externalShopHref: 'https://example.com/shop',
      }),
    );
  });
});

/* ───────────────────── externalShopHref — rejected ───────────────────── */

test('upsertPlacement: rejects javascript: scheme', async () => {
  await inTempCwd(async () => {
    await seedNexCity();
    const st = await getStreetBySlug('construction-tools', 'scaffolding-street');
    await assert.rejects(
      () =>
        upsertPlacement(
          basePlacement({
            id: 'p-js',
            environmentId: st!.environmentId,
            streetId: st!.id,
            slotIndex: 0,
            externalShopHref: 'javascript:alert(1)',
          }),
        ),
      /unsafe scheme/i,
    );
  });
});

test('upsertPlacement: rejects javascript: regardless of casing', async () => {
  await inTempCwd(async () => {
    await seedNexCity();
    const st = await getStreetBySlug('construction-tools', 'scaffolding-street');
    await assert.rejects(
      () =>
        upsertPlacement(
          basePlacement({
            id: 'p-js-case',
            environmentId: st!.environmentId,
            streetId: st!.id,
            slotIndex: 0,
            externalShopHref: 'JaVaScRiPt:alert(1)',
          }),
        ),
      /unsafe scheme/i,
    );
  });
});

test('upsertPlacement: rejects data: scheme', async () => {
  await inTempCwd(async () => {
    await seedNexCity();
    const st = await getStreetBySlug('construction-tools', 'scaffolding-street');
    await assert.rejects(
      () =>
        upsertPlacement(
          basePlacement({
            id: 'p-data',
            environmentId: st!.environmentId,
            streetId: st!.id,
            slotIndex: 0,
            externalShopHref: 'data:text/html,<script>1</script>',
          }),
        ),
      /unsafe scheme/i,
    );
  });
});

test('upsertPlacement: rejects file: scheme', async () => {
  await inTempCwd(async () => {
    await seedNexCity();
    const st = await getStreetBySlug('construction-tools', 'scaffolding-street');
    await assert.rejects(
      () =>
        upsertPlacement(
          basePlacement({
            id: 'p-file',
            environmentId: st!.environmentId,
            streetId: st!.id,
            slotIndex: 0,
            externalShopHref: 'file:///etc/passwd',
          }),
        ),
      /unsafe scheme/i,
    );
  });
});

test('upsertPlacement: rejects vbscript: scheme', async () => {
  await inTempCwd(async () => {
    await seedNexCity();
    const st = await getStreetBySlug('construction-tools', 'scaffolding-street');
    await assert.rejects(
      () =>
        upsertPlacement(
          basePlacement({
            id: 'p-vb',
            environmentId: st!.environmentId,
            streetId: st!.id,
            slotIndex: 0,
            externalShopHref: 'vbscript:msgbox',
          }),
        ),
      /unsafe scheme/i,
    );
  });
});

test('upsertPlacement: rejects plain http:// (insecure)', async () => {
  await inTempCwd(async () => {
    await seedNexCity();
    const st = await getStreetBySlug('construction-tools', 'scaffolding-street');
    await assert.rejects(
      () =>
        upsertPlacement(
          basePlacement({
            id: 'p-http',
            environmentId: st!.environmentId,
            streetId: st!.id,
            slotIndex: 0,
            externalShopHref: 'http://example.com/shop',
          }),
        ),
      /https/i,
    );
  });
});

test('upsertPlacement: rejects protocol-relative //host/', async () => {
  await inTempCwd(async () => {
    await seedNexCity();
    const st = await getStreetBySlug('construction-tools', 'scaffolding-street');
    await assert.rejects(
      () =>
        upsertPlacement(
          basePlacement({
            id: 'p-proto-rel',
            environmentId: st!.environmentId,
            streetId: st!.id,
            slotIndex: 0,
            externalShopHref: '//evil.example.com/shop',
          }),
        ),
      /protocol-relative/i,
    );
  });
});

test('upsertPlacement: rejects control characters (newline injection)', async () => {
  await inTempCwd(async () => {
    await seedNexCity();
    const st = await getStreetBySlug('construction-tools', 'scaffolding-street');
    await assert.rejects(
      () =>
        upsertPlacement(
          basePlacement({
            id: 'p-newline',
            environmentId: st!.environmentId,
            streetId: st!.id,
            slotIndex: 0,
            externalShopHref: '/shop\nSet-Cookie: bad',
          }),
        ),
      /control character/i,
    );
  });
});

test('upsertPlacement: rejects empty string', async () => {
  await inTempCwd(async () => {
    await seedNexCity();
    const st = await getStreetBySlug('construction-tools', 'scaffolding-street');
    await assert.rejects(
      () =>
        upsertPlacement(
          basePlacement({
            id: 'p-empty',
            environmentId: st!.environmentId,
            streetId: st!.id,
            slotIndex: 0,
            externalShopHref: '',
          }),
        ),
      /empty/i,
    );
  });
});

test('upsertPlacement: rejects malformed value (no scheme, not a path)', async () => {
  await inTempCwd(async () => {
    await seedNexCity();
    const st = await getStreetBySlug('construction-tools', 'scaffolding-street');
    await assert.rejects(
      () =>
        upsertPlacement(
          basePlacement({
            id: 'p-mal',
            environmentId: st!.environmentId,
            streetId: st!.id,
            slotIndex: 0,
            externalShopHref: 'example.com/shop',
          }),
        ),
      /absolute path|https/i,
    );
  });
});

/* ───────────────────────── resolveCityAssetUrl ───────────────────────── */

test('resolveCityAssetUrl: null id → null', async () => {
  await inTempCwd(async () => {
    await seedNexCity();
    assert.equal(await resolveCityAssetUrl(null), null);
  });
});

test('resolveCityAssetUrl: undefined id → null', async () => {
  await inTempCwd(async () => {
    await seedNexCity();
    assert.equal(await resolveCityAssetUrl(undefined), null);
  });
});

test('resolveCityAssetUrl: empty string id → null', async () => {
  await inTempCwd(async () => {
    await seedNexCity();
    assert.equal(await resolveCityAssetUrl(''), null);
  });
});

test('resolveCityAssetUrl: unknown asset id → null (no throw)', async () => {
  await inTempCwd(async () => {
    await seedNexCity();
    assert.equal(await resolveCityAssetUrl('no-such-asset'), null);
  });
});

test('resolveCityAssetUrl: known asset id → its url', async () => {
  await inTempCwd(async () => {
    await seedNexCity();
    await upsertAsset({
      id: 'asset-test-1',
      kind: 'image',
      url: 'https://cdn.example.com/test.jpg',
      licence: 'HQ-commissioned',
      uploadedBy: 'admin-1',
      createdAt: '2027-01-01T00:00:00.000Z',
    });
    assert.equal(
      await resolveCityAssetUrl('asset-test-1'),
      'https://cdn.example.com/test.jpg',
    );
  });
});

test('resolveCityAssetUrl: empty url on asset → null (never fabricates)', async () => {
  await inTempCwd(async () => {
    await seedNexCity();
    await upsertAsset({
      id: 'asset-test-empty',
      kind: 'image',
      url: '',
      licence: 'HQ-commissioned',
      uploadedBy: 'admin-1',
      createdAt: '2027-01-01T00:00:00.000Z',
    });
    assert.equal(await resolveCityAssetUrl('asset-test-empty'), null);
  });
});
