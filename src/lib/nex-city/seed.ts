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
  upsertStorefrontTemplate,
  upsertStreet,
} from './store.ts';
import {
  DEFAULT_STREET_SLOT_COUNT,
  type CityAsset,
  type CityEnvironment,
  type CityMerchantPlacement,
  type CityStorefrontTemplate,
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
  // Stage 4.c — X-Rated Boss reference storefront image.
  //
  // This is the FIRST HQ storefront template asset backed by a real file
  // on disk. Sealed owner authorisation 2027-01-01. The image lives at
  // /public/uploads/city-storefronts/ and is displayed via the preview
  // route at /nex-city/storefront-preview/[templateSlug].
  //
  // Ownership: HQ. Business identity (the displayed name) is a separate
  // concern supplied at render time by the NEX business app — NEVER
  // baked into this image. One template can serve many businesses.
  {
    id: 'asset-storefront-xrated-boss-v1',
    kind: 'image',
    url: '/uploads/city-storefronts/xrated-boss-sunset-reference.png',
    width: 852,
    height: 1846,
    licence: 'HQ-reference-2027-01-01',
    uploadedBy: HQ_SEED_USER,
    createdAt: ISO,
  },
];

/**
 * Stage 4.c — first HQ storefront template.
 *
 * Geometry is the visually-measured reference for the Sunset Scaffolding
 * image (owner-authorised starting estimate). The Stage 4.e HQ visual
 * editor will later let HQ adjust these corners directly without code
 * changes — but until that ships, this template gives the rendering
 * engine something real to draw against.
 *
 * Billboard: black rectangular panel above the illuminated storefront.
 * Text: white, centred, industrial sans-serif, soft black pseudo-stroke
 * for edge contrast. These defaults can be changed in Stage 4.e.
 */
const STOREFRONT_TEMPLATES: CityStorefrontTemplate[] = [
  {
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
    createdBy: HQ_SEED_USER,
    createdAt: ISO,
    updatedAt: ISO,
    backgroundAssetId: null,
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
  storefrontTemplates: number;
}> {
  for (const a of ASSETS) await upsertAsset(a);
  for (const e of ENVIRONMENTS) await upsertEnvironment(e);
  for (const st of STREETS) await upsertStreet(st);
  // Templates MUST be seeded before placements because placement
  // validation checks the storefrontTemplateId FK against this map.
  for (const t of STOREFRONT_TEMPLATES) await upsertStorefrontTemplate(t);
  for (const p of PLACEMENTS) await upsertPlacement(p);
  return {
    assets: ASSETS.length,
    environments: ENVIRONMENTS.length,
    streets: STREETS.length,
    placements: PLACEMENTS.length,
    storefrontTemplates: STOREFRONT_TEMPLATES.length,
  };
}

export const NEX_CITY_SEED_IDS = {
  assets: ASSETS.map((a) => a.id),
  environments: ENVIRONMENTS.map((e) => e.id),
  streets: STREETS.map((s) => s.id),
  placements: PLACEMENTS.map((p) => p.id),
  storefrontTemplates: STOREFRONT_TEMPLATES.map((t) => t.id),
} as const;
