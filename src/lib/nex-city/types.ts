/**
 * NEX City — shared shopping/discovery destination.
 *
 * Doctrine (sealed 2027-01-01): NEX City is platform-controlled visual
 * environment. Sample 2 is business-controlled identity. The two MUST
 * NOT blur. The separation lives in this type file + the permissions
 * module, not in CSS. See docs/product/nex-city-phase-1-architecture.md.
 *
 * No type here references or extends a business-owned background or
 * Sample 2 personalisation field. A business appears in NEX City only
 * via a `CityMerchantPlacement` row, which carries ONLY platform-owned
 * positioning + visibility data — never the business's own background.
 */

export type EnvironmentCategory =
  | 'city_street' //       §3.2 A — barber, café, restaurant, fashion, etc.
  | 'shopping_district' // §3.2 B — streets, retail centres, independent
  | 'shopping_mall' //     §3.2 C — directory, categories, food, services
  | 'neighbourhood' //     §3.2 D — tradespeople, home services, small biz
  | 'special_district'; // §3.2 E — business / entertainment / creator

export const ENVIRONMENT_CATEGORIES: ReadonlyArray<EnvironmentCategory> = [
  'city_street',
  'shopping_district',
  'shopping_mall',
  'neighbourhood',
  'special_district',
];

export type CityAssetKind = 'image' | 'video';

/**
 * HQ-owned media asset. Businesses CANNOT upload here. The only write
 * path is `POST /api/nex-city/assets` gated by `requireCityManager`.
 *
 * Provenance is mandatory (§11 data-integrity): every asset MUST carry a
 * licence string so that HQ curation is auditable.
 */
export interface CityAsset {
  id: string;
  kind: CityAssetKind;
  url: string;
  width?: number;
  height?: number;
  licence: string; // e.g. "HQ-commissioned", "CC-BY-4.0 credit: ..."
  uploadedBy: string; // HQ admin user id
  createdAt: string; // ISO
}

/**
 * A platform-controlled environment (a city street, mall, district,
 * neighbourhood, or special district). The background of every
 * NEX City page is defined by one of these, NOT by any business.
 *
 * `representationOnly` is a sealed discriminator: city environments are
 * ALWAYS illustrative. Real-location work lives on `CityMerchantPlacement`
 * (realLatitude / realLongitude). Environments cannot claim to represent
 * a geographical place.
 */
export interface CityEnvironment {
  id: string;
  slug: string;
  category: EnvironmentCategory;
  name: string;
  description: string;
  heroAssetId: string;
  backgroundAssetId: string;
  isPublished: boolean;
  createdBy: string; // must resolve to an HQ admin
  createdAt: string;
  updatedAt: string;
  /** Sealed invariant — environments are illustrative, never geographic. */
  representationOnly: true;
}

/**
 * Discovery-time presentation for a business inside NEX City.
 *
 * This is the ONE and ONLY link between an existing business record and
 * the city. The business's own record is unmodified. `displayContext` is
 * the doctrine contract, made explicit at the data layer: when rendered
 * via a placement, the business shows its logo/photos/products INSIDE the
 * city chrome, never swapping the chrome for a business-owned background.
 */
export interface CityMerchantPlacement {
  id: string;
  businessId: string;
  environmentId: string;
  /** Sealed — always 'nex_city' for placements. Sample 2 renders never
   *  go through this record; they read the business row directly. */
  displayContext: 'nex_city';
  /** §5 — verified = true only when HQ has confirmed the real coordinates. */
  locationVerified: boolean;
  /** Real coordinates — null if unverified. NEVER invented (§5). */
  realLatitude: number | null;
  realLongitude: number | null;
  /** 0..1 normalised slot within the environment hero image (Explore mode). */
  illustrativePosition: { x: number; y: number } | null;
  /** §4 — paid placement must be transparent. null = organic-only. */
  promotedUntil: string | null;
  /** Organic discovery rank — preserved for small businesses (§4). */
  organicRank: number;
  addedBy: string;
  /** null until HQ moderation approves — gates public visibility. */
  approvedBy: string | null;
  createdAt: string;
  /** Phase 7 — the virtual street this placement belongs to, if any.
   *  Null means the placement is still environment-only (legacy). */
  streetId: string | null;
  /** Phase 7 — the fixed storefront slot index, 0..7. Null when the
   *  placement is not bound to a street. The (streetId, slotIndex) pair
   *  is unique at the persistence layer (migration 0052 addition). */
  slotIndex: number | null;
}

/**
 * Virtual shopping street — a Phase 7 composition primitive.
 *
 * A street is a collection of up to N (default 8) storefront slots inside
 * a District. Streets are DB-backed content; Districts are a sealed
 * static registry (see `districts.ts`).
 *
 * A street points at a backing `CityEnvironment` for its chrome. Multiple
 * streets MAY share one environment so HQ can curate many streets
 * against the same photographic backdrop.
 *
 * Streets NEVER carry business-owned media. The storefront image seen
 * in the grid is the merchant's OWN first-product image or nothing —
 * this invariant is enforced in `street-stop.ts`.
 */
export interface CityStreet {
  id: string;
  /** District registry slug — e.g. 'construction-tools'. Not a FK to
   *  a DB row; the registry is a code constant. */
  districtSlug: string;
  slug: string;
  label: string;
  /** Environment whose chrome (background / hero) is shown behind
   *  this street's storefront grid. */
  environmentId: string;
  /** Slot count — fixed at 8 for Phase 7 but stored so HQ can grow
   *  specific streets later without breaking old URLs. */
  slotCount: number;
  /** Ordering within the district — lower = shown first. */
  displayOrder: number;
  isPublished: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

/** Fixed slot size for Phase 7. Sealed so v1 grids stay uniform. */
export const DEFAULT_STREET_SLOT_COUNT = 8 as const;

/**
 * Store shape — kept intentionally separate from the main data store.
 * Mixing NEX City records into `data/store.json` would invite
 * accidental cross-reads between business surfaces and the city layer.
 */
export interface NexCityStore {
  cityEnvironments: Record<string, CityEnvironment>;
  cityAssets: Record<string, CityAsset>;
  cityPlacements: Record<string, CityMerchantPlacement>;
  /** Phase 7 — virtual streets. Legacy stores without this key default
   *  to an empty record on load (see store.ts migration-on-read). */
  cityStreets: Record<string, CityStreet>;
}

export function emptyNexCityStore(): NexCityStore {
  return {
    cityEnvironments: {},
    cityAssets: {},
    cityPlacements: {},
    cityStreets: {},
  };
}
