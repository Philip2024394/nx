/**
 * NEX City seed data — three illustrative environments so the routes
 * can render something coherent before Phase 8 wires the HQ admin UI.
 *
 * All assets are platform-owned placeholders with explicit licence
 * strings. No asset here is derived from any business account.
 *
 * Idempotent: running `seedNexCity()` multiple times leaves the store
 * in the same shape — it upserts by id.
 */
import {
  upsertAsset,
  upsertEnvironment,
  upsertPlacement,
  upsertStreet,
} from './store.ts';
import {
  DEFAULT_STREET_SLOT_COUNT,
  type CityAsset,
  type CityEnvironment,
  type CityMerchantPlacement,
  type CityStreet,
} from './types.ts';

const ISO = '2027-01-01T00:00:00.000Z';
const HQ_SEED_USER = 'hq-seed';

const ASSETS: CityAsset[] = [
  {
    id: 'asset-street-barber',
    kind: 'image',
    url: '/nex-city/seed/barber-street-hero.jpg',
    licence: 'HQ-placeholder',
    uploadedBy: HQ_SEED_USER,
    createdAt: ISO,
  },
  {
    id: 'asset-street-barber-bg',
    kind: 'image',
    url: '/nex-city/seed/barber-street-bg.jpg',
    licence: 'HQ-placeholder',
    uploadedBy: HQ_SEED_USER,
    createdAt: ISO,
  },
  {
    id: 'asset-district-beauty',
    kind: 'image',
    url: '/nex-city/seed/beauty-district-hero.jpg',
    licence: 'HQ-placeholder',
    uploadedBy: HQ_SEED_USER,
    createdAt: ISO,
  },
  {
    id: 'asset-district-beauty-bg',
    kind: 'image',
    url: '/nex-city/seed/beauty-district-bg.jpg',
    licence: 'HQ-placeholder',
    uploadedBy: HQ_SEED_USER,
    createdAt: ISO,
  },
  {
    id: 'asset-neighbourhood-trades',
    kind: 'image',
    url: '/nex-city/seed/trades-hero.jpg',
    licence: 'HQ-placeholder',
    uploadedBy: HQ_SEED_USER,
    createdAt: ISO,
  },
  {
    id: 'asset-neighbourhood-trades-bg',
    kind: 'image',
    url: '/nex-city/seed/trades-bg.jpg',
    licence: 'HQ-placeholder',
    uploadedBy: HQ_SEED_USER,
    createdAt: ISO,
  },
  // Phase 7 — one seed environment per district. Each is a platform-owned
  // placeholder; HQ will replace with curated artwork in Phase 8.
  {
    id: 'asset-district-construction-bg',
    kind: 'image',
    url: '/nex-city/seed/construction-bg.jpg',
    licence: 'HQ-placeholder',
    uploadedBy: HQ_SEED_USER,
    createdAt: ISO,
  },
  {
    id: 'asset-district-construction-hero',
    kind: 'image',
    url: '/nex-city/seed/construction-hero.jpg',
    licence: 'HQ-placeholder',
    uploadedBy: HQ_SEED_USER,
    createdAt: ISO,
  },
];

const ENVIRONMENTS: CityEnvironment[] = [
  {
    id: 'env-barber-street',
    slug: 'barber-street',
    category: 'city_street',
    name: 'Barber Street',
    description:
      'A quiet parade of barbers, grooming rooms and traditional shops. Discover local cuts and book a chair without leaving NEX.',
    heroAssetId: 'asset-street-barber',
    backgroundAssetId: 'asset-street-barber-bg',
    isPublished: true,
    createdBy: HQ_SEED_USER,
    createdAt: ISO,
    updatedAt: ISO,
    representationOnly: true,
  },
  {
    id: 'env-beauty-district',
    slug: 'beauty-barber',
    category: 'shopping_district',
    name: 'Beauty & Barber District',
    description:
      'Salons, nail bars, spas and men’s grooming — a district for everyone who cares how they look.',
    heroAssetId: 'asset-district-beauty',
    backgroundAssetId: 'asset-district-beauty-bg',
    isPublished: true,
    createdBy: HQ_SEED_USER,
    createdAt: ISO,
    updatedAt: ISO,
    representationOnly: true,
  },
  {
    id: 'env-neighbourhood-trades',
    slug: 'local-trades',
    category: 'neighbourhood',
    name: 'Local Trades',
    description:
      'Neighbourhood tradespeople, home services and small businesses — find help close to where you live.',
    heroAssetId: 'asset-neighbourhood-trades',
    backgroundAssetId: 'asset-neighbourhood-trades-bg',
    isPublished: true,
    createdBy: HQ_SEED_USER,
    createdAt: ISO,
    updatedAt: ISO,
    representationOnly: true,
  },
  // Phase 7 — Construction & Tools district environment. Used as the
  // backdrop for the "Scaffolding Street" below. Other districts will
  // gain environments once HQ curation covers them in Phase 8.
  {
    id: 'env-district-construction',
    slug: 'construction-tools',
    category: 'shopping_district',
    name: 'Construction & Tools District',
    description:
      'Scaffolding, PPE, hand tools, heavy equipment. A trade-facing district inside NEX City.',
    heroAssetId: 'asset-district-construction-hero',
    backgroundAssetId: 'asset-district-construction-bg',
    isPublished: true,
    createdBy: HQ_SEED_USER,
    createdAt: ISO,
    updatedAt: ISO,
    representationOnly: true,
  },
];

const STREETS: CityStreet[] = [
  // Phase 7 example: one virtual street inside the Construction & Tools
  // district. Eight storefront slots. Slots fill as real approved
  // placements are added by HQ (Phase 8) — the street renders 8 honest
  // empty slots today.
  {
    id: 'street-scaffolding',
    districtSlug: 'construction-tools',
    slug: 'scaffolding-street',
    label: 'Scaffolding Street',
    environmentId: 'env-district-construction',
    slotCount: DEFAULT_STREET_SLOT_COUNT,
    displayOrder: 0,
    isPublished: true,
    createdBy: HQ_SEED_USER,
    createdAt: ISO,
    updatedAt: ISO,
  },
];

const PLACEMENTS: CityMerchantPlacement[] = [
  // Placements intentionally start empty. HQ moderation attaches real
  // businesses in Phase 8 after the admin surface exists. Seed-time
  // placement would implicitly create a business-city binding with no
  // HQ approval audit, which violates §11.
];

export async function seedNexCity(): Promise<{
  assets: number;
  environments: number;
  streets: number;
  placements: number;
}> {
  for (const a of ASSETS) await upsertAsset(a);
  for (const e of ENVIRONMENTS) await upsertEnvironment(e);
  for (const st of STREETS) await upsertStreet(st);
  for (const p of PLACEMENTS) await upsertPlacement(p);
  return {
    assets: ASSETS.length,
    environments: ENVIRONMENTS.length,
    streets: STREETS.length,
    placements: PLACEMENTS.length,
  };
}

export const NEX_CITY_SEED_IDS = {
  assets: ASSETS.map((a) => a.id),
  environments: ENVIRONMENTS.map((e) => e.id),
  streets: STREETS.map((s) => s.id),
  placements: PLACEMENTS.map((p) => p.id),
} as const;
