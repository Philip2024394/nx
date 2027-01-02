/**
 * One-shot HQ registration for the construction-tools category
 * (owner-sealed 2027-01-02).
 *
 * Writes the following to the live NEX City store + NEX user store:
 *   1. CityAsset `asset-hq-bg-construction-tools-v1` — the HQ default
 *      Sample 2 background image for the `construction-tools` category.
 *   2. CityAsset `asset-storefront-xrated-boss-v1` — the HQ street
 *      storefront image for X-Rated Boss (A′).
 *   3. CityStorefrontTemplate `tpl-xrated-boss-v1` — the canonical
 *      `construction-tools` template; carries both `storefrontAssetId`
 *      (for the street grid) and `backgroundAssetId` (for the resolver).
 *   4. CityMerchantPlacement `placement-xrated-boss-scaffolding-v1` —
 *      X-Rated Boss placed in slot 0 on `street-scaffolding` (C′).
 *   5. `NexUser.shopIdentity` for X-Rated Boss set to
 *      `{ businessCategorySlug: 'construction-tools' }`.
 *
 * Idempotent: running twice is safe — `upsertAsset`, `upsertStorefrontTemplate`
 * and `upsertPlacement` all overwrite by id.
 *
 * Usage: node --experimental-strip-types scripts/hq-register-construction-tools-bg.ts
 */
import {
  upsertAsset,
  upsertStorefrontTemplate,
  upsertPlacement,
  listStorefrontTemplates,
  __resetNexCityStoreCache,
} from '../src/lib/nex-city/store.ts';
import {
  getUser,
  getUserBySlug,
  updateUser,
} from '../src/lib/data/store.ts';

const ISO = new Date().toISOString();
const HQ = 'hq';
const XRATED_BOSS_SLUG = 'x-rated-boss';
const STREET_ID = 'street-scaffolding';
const ENV_ID = 'env-district-construction';

async function main(): Promise<void> {
  __resetNexCityStoreCache();

  // 1 — HQ Sample 2 background CityAsset (α).
  await upsertAsset({
    id: 'asset-hq-bg-construction-tools-v1',
    kind: 'image',
    url: '/uploads/hq-category-backgrounds/construction-tools-sample-2.png',
    width: 941,
    height: 1671,
    licence: 'owner-supplied-2027-01-02',
    uploadedBy: HQ,
    createdAt: ISO,
  });
  console.log('✓ upserted CityAsset asset-hq-bg-construction-tools-v1');

  // 2 — X-Rated Boss street storefront CityAsset (A′).
  await upsertAsset({
    id: 'asset-storefront-xrated-boss-v1',
    kind: 'image',
    url: '/uploads/city-storefronts/xrated-boss-sunset-reference.png',
    width: 852,
    height: 1846,
    licence: 'owner-supplied-2027-01-02',
    uploadedBy: HQ,
    createdAt: ISO,
  });
  console.log('✓ upserted CityAsset asset-storefront-xrated-boss-v1');

  // 3 — Canonical construction-tools template carrying both storefront
  //     (street-grid) and background (resolver) refs. One-of-many template
  //     per category per the two-image-architecture memo 2027-01-02.
  await upsertStorefrontTemplate({
    id: 'tpl-xrated-boss-v1',
    slug: 'xrated-boss-sunset',
    label: 'X-Rated Boss — Sunset Scaffolding (reference)',
    storefrontAssetId: 'asset-storefront-xrated-boss-v1',
    billboard: {
      corners: [
        { x: 0.335, y: 0.252 },
        { x: 0.99, y: 0.242 },
        { x: 0.99, y: 0.385 },
        { x: 0.335, y: 0.375 },
      ],
      safeInset: 0.06,
      text: {
        fontFamily: "'Bebas Neue', 'Oswald', Arial, sans-serif",
        fontWeight: 700,
        colour: '#ffffff',
        strokeColour: '#000000',
        strokeWidth: 2,
        align: 'center',
        maxChars: 18,
        lineHeight: 1.05,
      },
    },
    category: 'construction-tools',
    compatibleCategories: ['construction-tools', 'building-materials'],
    isPublished: true,
    createdBy: HQ,
    createdAt: ISO,
    updatedAt: ISO,
    backgroundAssetId: 'asset-hq-bg-construction-tools-v1',
  });
  console.log('✓ upserted CityStorefrontTemplate tpl-xrated-boss-v1');

  // Sanity: resolver should now find a candidate.
  const candidates = await listStorefrontTemplates({
    publishedOnly: true,
    category: 'construction-tools',
  });
  const hasBg = candidates.some(
    (t) => t.backgroundAssetId === 'asset-hq-bg-construction-tools-v1',
  );
  if (!hasBg) throw new Error('FK sanity: template did not persist backgroundAssetId');
  console.log(`  resolver-visible construction-tools templates: ${candidates.length}`);

  // 4 — Resolve X-Rated Boss user.
  const user = await getUserBySlug(XRATED_BOSS_SLUG);
  if (!user) throw new Error(`no user with slug=${XRATED_BOSS_SLUG}`);
  console.log(`  X-Rated Boss user.id = ${user.id}`);

  // 5 — Placement (C′).
  await upsertPlacement({
    id: 'placement-xrated-boss-scaffolding-v1',
    businessId: user.id,
    environmentId: ENV_ID,
    displayContext: 'nex_city',
    locationVerified: false,
    realLatitude: null,
    realLongitude: null,
    illustrativePosition: null,
    promotedUntil: null,
    organicRank: 0,
    addedBy: HQ,
    approvedBy: HQ,
    createdAt: ISO,
    streetId: STREET_ID,
    slotIndex: 0,
    streetStorefrontAssetId: 'asset-storefront-xrated-boss-v1',
    externalShopHref: `/shop/${XRATED_BOSS_SLUG}`,
    productSourceId: 'lib-data-store',
    timezone: null,
    openingHours: null,
    businessCategory: 'construction-tools',
    storefrontTemplateId: 'tpl-xrated-boss-v1',
    storefrontApprovedByBusinessAt: ISO,
    country: null,
  });
  console.log('✓ upserted CityMerchantPlacement placement-xrated-boss-scaffolding-v1');

  // 6 — Shop identity on the user (category slug; no owner override yet).
  const existingIdentity = user.shopIdentity ?? null;
  const nextIdentity = {
    businessCategorySlug: 'construction-tools',
    backgroundOverride: existingIdentity?.backgroundOverride ?? null,
  };
  const updated = await updateUser(user.id, { shopIdentity: nextIdentity });
  if (!updated) throw new Error('updateUser returned null');
  console.log(
    `✓ set shopIdentity.businessCategorySlug='construction-tools' on user ${user.id}`,
  );

  // 7 — Post-conditions summary.
  const postUser = await getUser(user.id);
  console.log('\nPost-conditions:');
  console.log(
    '  user.shopIdentity =',
    JSON.stringify(postUser?.shopIdentity),
  );
  console.log('  done.');
}

main().catch((err) => {
  console.error('registration failed:', err);
  process.exit(1);
});
