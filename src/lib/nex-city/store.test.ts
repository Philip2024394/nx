/**
 * NEX City store + seed tests.
 *
 * Covers the doctrine-critical invariants:
 *   1. Store is separate — writing to `data/store.json` never creates
 *      a NEX City row and vice versa. (Separation enforced by file
 *      path; test checks the nex-city store file is independently
 *      reachable and keyed.)
 *   2. Placements default to unapproved (approvedBy === null).
 *   3. Environments carry `representationOnly: true` — the sealed
 *      discriminator that prevents them being treated as geographic.
 *   4. Seed is idempotent.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import os from 'node:os';

import {
  __resetNexCityStoreCache,
  getEnvironmentBySlug,
  getStreetBySlug,
  listAssets,
  listEnvironments,
  listPlacements,
  listStreets,
  snapshot,
  upsertPlacement,
  upsertStreet,
} from './store.ts';
import { seedNexCity, NEX_CITY_SEED_IDS } from './seed.ts';
import { ENVIRONMENT_CATEGORIES } from './types.ts';
import {
  assertCityPermission,
  hasCityPermission,
  isCityManager,
} from './permissions.ts';

async function inTempCwd<T>(fn: () => Promise<T>): Promise<T> {
  const original = process.cwd();
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'nex-city-'));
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

test('seedNexCity populates assets + environments + streets idempotently', async () => {
  await inTempCwd(async () => {
    const first = await seedNexCity();
    assert.equal(first.environments, 4);
    assert.equal(first.assets, 9);
    assert.equal(first.streets, 1);
    assert.equal(first.placements, 0);

    const second = await seedNexCity();
    assert.deepEqual(first, second);

    const envs = await listEnvironments();
    assert.equal(envs.length, 4);
    const assets = await listAssets();
    assert.equal(assets.length, 9);
  });
});

test('every seeded environment carries representationOnly === true', async () => {
  await inTempCwd(async () => {
    await seedNexCity();
    const envs = await listEnvironments();
    for (const e of envs) {
      assert.equal(
        e.representationOnly,
        true,
        `${e.slug} must be illustrative`,
      );
      assert.ok(ENVIRONMENT_CATEGORIES.includes(e.category));
    }
  });
});

test('environment lookup by slug works for seeded records', async () => {
  await inTempCwd(async () => {
    await seedNexCity();
    const env = await getEnvironmentBySlug('barber-street');
    assert.ok(env);
    assert.equal(env?.category, 'city_street');
    const missing = await getEnvironmentBySlug('does-not-exist');
    assert.equal(missing, null);
  });
});

test('placements default to unapproved and approvedOnly filter excludes them', async () => {
  await inTempCwd(async () => {
    await seedNexCity();
    const env = await getEnvironmentBySlug('barber-street');
    assert.ok(env);
    await upsertPlacement({
      id: 'p1',
      businessId: 'biz-1',
      environmentId: env!.id,
      displayContext: 'nex_city',
      locationVerified: false,
      realLatitude: null,
      realLongitude: null,
      illustrativePosition: { x: 0.25, y: 0.5 },
      promotedUntil: null,
      organicRank: 100,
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
      country: null,
    });

    const all = await listPlacements();
    assert.equal(all.length, 1);
    assert.equal(all[0]!.approvedBy, null);

    const publicView = await listPlacements({ approvedOnly: true });
    assert.equal(
      publicView.length,
      0,
      'unapproved placements must NOT be visible via approvedOnly',
    );
  });
});

test('store path is data/nex-city-store.json relative to cwd', async () => {
  await inTempCwd(async () => {
    await seedNexCity();
    const snap = await snapshot();
    assert.equal(Object.keys(snap.cityEnvironments).length, 4);
    const onDisk = path.resolve(process.cwd(), 'data', 'nex-city-store.json');
    const stat = await fs.stat(onDisk);
    assert.ok(stat.isFile(), 'nex-city-store.json must exist on disk');
  });
});

test('seed ids are exposed and match the persisted records', async () => {
  await inTempCwd(async () => {
    await seedNexCity();
    const envs = await listEnvironments();
    for (const id of NEX_CITY_SEED_IDS.environments) {
      assert.ok(
        envs.find((e) => e.id === id),
        `missing seeded env ${id}`,
      );
    }
  });
});

/* ───────────────────────── Permissions ───────────────────────── */

test('super_admin and admin hold city:environments:manage; support does not', () => {
  assert.equal(hasCityPermission('super_admin', 'city:environments:manage'), true);
  assert.equal(hasCityPermission('admin', 'city:environments:manage'), true);
  assert.equal(hasCityPermission('support', 'city:environments:manage'), false);
  assert.equal(hasCityPermission('visitor', 'city:environments:manage'), false);
});

test('support CAN approve placements but cannot upload assets', () => {
  assert.equal(hasCityPermission('support', 'city:placements:approve'), true);
  assert.equal(hasCityPermission('support', 'city:assets:upload'), false);
});

test('isCityManager reflects environment-management capability', () => {
  assert.equal(isCityManager('super_admin'), true);
  assert.equal(isCityManager('admin'), true);
  assert.equal(isCityManager('support'), false);
  assert.equal(isCityManager('visitor'), false);
});

test('assertCityPermission throws generic error on denial', () => {
  assert.throws(
    () => assertCityPermission('visitor', 'city:environments:manage'),
    /city_permission_denied/,
  );
});

/* ───────────────────── Phase 7 — Streets + Slots ───────────────────── */

test('seed creates the scaffolding-street in construction-tools district', async () => {
  await inTempCwd(async () => {
    await seedNexCity();
    const st = await getStreetBySlug('construction-tools', 'scaffolding-street');
    assert.ok(st);
    assert.equal(st!.slotCount, 8);
    assert.equal(st!.isPublished, true);
  });
});

test('listStreets filters by districtSlug and publishedOnly', async () => {
  await inTempCwd(async () => {
    await seedNexCity();
    const inDistrict = await listStreets({ districtSlug: 'construction-tools' });
    assert.equal(inDistrict.length, 1);
    const otherDistrict = await listStreets({ districtSlug: 'fashion' });
    assert.equal(otherDistrict.length, 0);
    const allPublished = await listStreets({ publishedOnly: true });
    assert.ok(allPublished.length >= 1);
  });
});

test('upsertPlacement: slot-bound placement requires valid slotIndex', async () => {
  await inTempCwd(async () => {
    await seedNexCity();
    const street = await getStreetBySlug(
      'construction-tools',
      'scaffolding-street',
    );
    assert.ok(street);

    // Missing slotIndex → rejected.
    await assert.rejects(
      async () =>
        upsertPlacement({
          id: 'p-bad',
          businessId: 'biz-x',
          environmentId: street!.environmentId,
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
          streetId: street!.id,
          slotIndex: null,
          streetStorefrontAssetId: null,
          externalShopHref: null,
          productSourceId: 'lib-data-store',
          timezone: null,
          openingHours: null,
          businessCategory: null,
          storefrontTemplateId: null,
          storefrontApprovedByBusinessAt: null,
          country: null,
        }),
      /slotIndex/,
    );

    // Out-of-range slotIndex → rejected.
    await assert.rejects(
      async () =>
        upsertPlacement({
          id: 'p-bad2',
          businessId: 'biz-x',
          environmentId: street!.environmentId,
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
          streetId: street!.id,
          slotIndex: 99,
          streetStorefrontAssetId: null,
          externalShopHref: null,
          productSourceId: 'lib-data-store',
          timezone: null,
          openingHours: null,
          businessCategory: null,
          storefrontTemplateId: null,
          storefrontApprovedByBusinessAt: null,
          country: null,
        }),
      /exceeds street capacity/,
    );
  });
});

test('upsertPlacement: two placements cannot share (streetId, slotIndex)', async () => {
  await inTempCwd(async () => {
    await seedNexCity();
    const street = await getStreetBySlug(
      'construction-tools',
      'scaffolding-street',
    );
    assert.ok(street);

    await upsertPlacement({
      id: 'p-a',
      businessId: 'biz-a',
      environmentId: street!.environmentId,
      displayContext: 'nex_city',
      locationVerified: false,
      realLatitude: null,
      realLongitude: null,
      illustrativePosition: null,
      promotedUntil: null,
      organicRank: 0,
      addedBy: 'hq-seed',
      approvedBy: 'hq-seed',
      createdAt: '2027-01-01T00:00:00.000Z',
      streetId: street!.id,
      slotIndex: 3,
      streetStorefrontAssetId: null,
      externalShopHref: null,
      productSourceId: 'lib-data-store',
      timezone: null,
      openingHours: null,
      businessCategory: null,
      storefrontTemplateId: null,
      storefrontApprovedByBusinessAt: null,
      country: null,
    });

    await assert.rejects(
      async () =>
        upsertPlacement({
          id: 'p-b',
          businessId: 'biz-b',
          environmentId: street!.environmentId,
          displayContext: 'nex_city',
          locationVerified: false,
          realLatitude: null,
          realLongitude: null,
          illustrativePosition: null,
          promotedUntil: null,
          organicRank: 0,
          addedBy: 'hq-seed',
          approvedBy: 'hq-seed',
          createdAt: '2027-01-01T00:00:00.000Z',
          streetId: street!.id,
          slotIndex: 3,
          streetStorefrontAssetId: null,
          externalShopHref: null,
          productSourceId: 'lib-data-store',
          timezone: null,
          openingHours: null,
          businessCategory: null,
          storefrontTemplateId: null,
          storefrontApprovedByBusinessAt: null,
          country: null,
        }),
      /already taken/,
    );
  });
});

test('upsertPlacement: listPlacements({streetId}) filters by street', async () => {
  await inTempCwd(async () => {
    await seedNexCity();
    const street = await getStreetBySlug(
      'construction-tools',
      'scaffolding-street',
    );
    assert.ok(street);

    await upsertPlacement({
      id: 'p-c',
      businessId: 'biz-c',
      environmentId: street!.environmentId,
      displayContext: 'nex_city',
      locationVerified: false,
      realLatitude: null,
      realLongitude: null,
      illustrativePosition: null,
      promotedUntil: null,
      organicRank: 0,
      addedBy: 'hq-seed',
      approvedBy: 'hq-seed',
      createdAt: '2027-01-01T00:00:00.000Z',
      streetId: street!.id,
      slotIndex: 0,
      streetStorefrontAssetId: null,
      externalShopHref: null,
      productSourceId: 'lib-data-store',
      timezone: null,
      openingHours: null,
      businessCategory: null,
      storefrontTemplateId: null,
      storefrontApprovedByBusinessAt: null,
      country: null,
    });

    const onStreet = await listPlacements({ streetId: street!.id });
    assert.equal(onStreet.length, 1);
    assert.equal(onStreet[0]!.businessId, 'biz-c');

    const otherStreet = await listPlacements({ streetId: 'nonexistent' });
    assert.equal(otherStreet.length, 0);
  });
});

test('upsertStreet: rejects non-positive slotCount and exceeds-16', async () => {
  await inTempCwd(async () => {
    await seedNexCity();
    await assert.rejects(
      async () =>
        upsertStreet({
          id: 'bad-0',
          districtSlug: 'fashion',
          slug: 'bad',
          label: 'Bad',
          environmentId: 'env-barber-street',
          slotCount: 0,
          displayOrder: 0,
          isPublished: false,
          createdBy: 'hq-seed',
          createdAt: '2027-01-01T00:00:00.000Z',
          updatedAt: '2027-01-01T00:00:00.000Z',
        }),
      /slotCount/,
    );
    await assert.rejects(
      async () =>
        upsertStreet({
          id: 'bad-17',
          districtSlug: 'fashion',
          slug: 'bad-17',
          label: 'Bad',
          environmentId: 'env-barber-street',
          slotCount: 17,
          displayOrder: 0,
          isPublished: false,
          createdBy: 'hq-seed',
          createdAt: '2027-01-01T00:00:00.000Z',
          updatedAt: '2027-01-01T00:00:00.000Z',
        }),
      /slotCount/,
    );
  });
});
