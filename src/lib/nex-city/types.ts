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
  /** v3 — HQ-owned asset shown as THIS placement's storefront image in
   *  the street grid. When null, `street-stop.ts` falls back to the
   *  merchant's first product image (the original doctrine). Never
   *  references a business-owned background. */
  streetStorefrontAssetId: string | null;
  /** v3 — canonical absolute-path href the Enter Shop button points at.
   *  Null means the entrance falls back to the business's default shop
   *  slug `/[slug]`. The field stays platform-controlled so HQ can move
   *  a placement's entrance without touching the business row. */
  externalShopHref: string | null;
  /** v3 — identifier of the `MerchantProductSource` adapter that feeds
   *  NEX City product search for this placement. Defaults to the main
   *  `lib-data-store` adapter reading `data/store.json`. Sealed strings
   *  only — see `sources/` directory. */
  productSourceId: string;
  /** v3 — IANA timezone name used to evaluate opening hours. Null when
   *  not configured; `computeOpenStatus` returns 'unknown' in that case
   *  rather than inventing a default. */
  timezone: string | null;
  /** v3 — location-scoped opening hours for THIS placement. Located on
   *  the placement, not the user, so a merchant with multiple streets
   *  can keep per-location hours honest. Null = not configured, which
   *  surfaces as an "Unknown" badge — never as a fake "Open". */
  openingHours: OpeningHours | null;
  /** v3 Stage 4 — explicit business-category hint used to auto-select an
   *  HQ storefront template. Intentionally an opaque slug, not inferred
   *  from products — product-derived categorisation is brittle and can
   *  misbrand a merchant. Null means "no template auto-selected";
   *  rendering falls back to the product-image path. */
  businessCategory: string | null;
  /** v3 Stage 4 — override pointer to a specific `CityStorefrontTemplate`
   *  row. When set, wins over category-based selection. Null means the
   *  selector either matches by `businessCategory` or falls back to the
   *  product image. Sealed: templates are HQ-owned — this field stores a
   *  reference, never geometry. */
  storefrontTemplateId: string | null;
  /** v3 Stage 4 — business-owner approval timestamp (ISO). Required for
   *  public visibility when a template is in play, per the doctrine
   *  "HQ approves moderation; business approves identity". Null means
   *  unapproved by the business — even an HQ-approved placement with a
   *  template assigned MUST NOT render publicly until this is set. */
  storefrontApprovedByBusinessAt: string | null;
  /** v4 — ISO 3166-1 alpha-2 country code this placement belongs to,
   *  uppercase. Null means "not yet resolved for this row"; the NEX City
   *  country filter falls back to the business's `shopProfile.homeCountry`
   *  at query time so legacy placements can still answer the filter
   *  without a backfill. The column is denormalised onto the placement so
   *  HQ can move a business to a different country (storefront relocation)
   *  without editing the underlying business row. Sealed: always the
   *  physical placement country, never an aspirational export market. */
  country: string | null;
}

/**
 * v3 — one recurring weekly opening interval.
 *
 * `weekday` uses the JS `Date#getDay()` convention: 0 = Sunday … 6 = Sat.
 * `open` / `close` are "HH:MM" strings in 24h format, evaluated against
 * the placement's own `timezone`. Intervals that wrap midnight
 * (e.g. 22:00→02:00) are supported by `computeOpenStatus`.
 */
export interface WeeklyRule {
  weekday: number;
  open: string;
  close: string;
}

/**
 * v3 — a per-date override.
 *
 * When `intervals` is null the placement is CLOSED on that date (holiday
 * closure). When non-null, the provided intervals completely replace the
 * weekly rule for that date.
 *
 * `date` is an ISO `YYYY-MM-DD` string in the placement's timezone —
 * NOT UTC. We do not want a London holiday to silently shift into
 * Singapore on the wire.
 */
export interface DateOverride {
  date: string;
  intervals: Array<{ open: string; close: string }> | null;
}

/**
 * v3 — aggregate opening-hours record.
 *
 * Intentionally narrow: no "special hours this week" layer, no
 * per-weekday labels. Anything richer waits until we see real merchant
 * demand, so the feature doesn't grow faster than the rules can stay
 * honest.
 */
export interface OpeningHours {
  weekly: WeeklyRule[];
  overrides?: DateOverride[];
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

/* ───────────────────────── v3 Stage 4 — Storefront templates ───────────────────────── */

/**
 * A normalised 2D point in a template image's intrinsic coordinate
 * space. Both components MUST lie in [0, 1] so geometry scales with the
 * storefront image regardless of its pixel dimensions.
 */
export interface NormalisedPoint {
  x: number;
  y: number;
}

/**
 * Billboard geometry for a storefront template.
 *
 * Four corners are stored (top-left, top-right, bottom-right, bottom-left,
 * in clockwise order) so the renderer can produce a proper perspective
 * projection — real signboards are almost never axis-aligned. A plain
 * (x, y, width, height, rotation) tuple cannot express perspective
 * foreshortening, which is why we keep the full quadrilateral.
 *
 * Geometry lives on the template (sealed invariant — owner instruction):
 * uploading a new business never re-specifies a billboard. The merchant
 * supplies only their business name; the template supplies every pixel
 * coordinate that name will occupy.
 */
export interface BillboardGeometry {
  /** Four corners of the signboard quad in clockwise order starting at
   *  top-left. Each component in [0, 1]. */
  corners: [NormalisedPoint, NormalisedPoint, NormalisedPoint, NormalisedPoint];
  /** Safe-area inset inside the quad, 0..0.25. The renderer shrinks the
   *  text box by this fraction so letters never graze the sign's edge. */
  safeInset: number;
  /** Rendering hints — all placement-independent so one geometry serves
   *  every business. The merchant name passes through unchanged here. */
  text: BillboardText;
}

export interface BillboardText {
  /** CSS font stack. Must start with a web-safe family to keep SSR
   *  deterministic before webfonts hydrate. */
  fontFamily: string;
  /** CSS font weight, 100..900. */
  fontWeight: number;
  /** Foreground fill colour (CSS hex or rgb/hsl). */
  colour: string;
  /** Optional outline colour for legibility on busy backgrounds. */
  strokeColour?: string;
  /** Optional outline width in CSS px at the template's nominal render
   *  size. Zero or absent = no outline. */
  strokeWidth?: number;
  /** Horizontal alignment inside the billboard quad. */
  align: 'left' | 'center' | 'right';
  /** Maximum printable characters — everything beyond is truncated with
   *  an ellipsis by the renderer (4.b). Must be > 0. */
  maxChars: number;
  /** Line-height multiplier used only when the merchant name wraps. */
  lineHeight: number;
}

/**
 * HQ-managed reusable storefront template.
 *
 * Sealed invariants:
 *   • `storefrontAssetId` references a `CityAsset` — templates never
 *     carry inline image bytes, so HQ's asset-provenance contract still
 *     applies (licence + uploadedBy on CityAsset).
 *   • `billboard` geometry is keyed to the template, NEVER the business.
 *   • `compatibleCategories` drives auto-selection; an empty array means
 *     the template is selectable only by explicit override.
 *   • Unpublished templates are invisible to selection (4.b).
 */
export interface CityStorefrontTemplate {
  id: string;
  /** HQ-facing slug (unique). */
  slug: string;
  /** HQ-facing label. */
  label: string;
  /** Pointer to the HQ-owned storefront image asset. */
  storefrontAssetId: string;
  billboard: BillboardGeometry;
  /** Primary category slug used for summary/ranking. */
  category: string;
  /** All category slugs this template is selectable for. */
  compatibleCategories: readonly string[];
  isPublished: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  /**
   * v5 2027-01-02 — HQ-managed DEFAULT background asset for this
   * category. Resolved at render time by `resolveShopBackground` (in
   * `src/lib/shop/background-resolution.ts`) to produce the Shop App
   * and NEX City storefront/billboard background for shops whose
   * `shopIdentity.businessCategorySlug` matches this template's
   * `category` (or `compatibleCategories`) AND which have no owner
   * override set.
   *
   * LIVE REFERENCE by owner seal 2027-01-02: shop rows store only the
   * category slug, NEVER a copied URL. Mutating this field here
   * propagates to every default-using shop on the next render; it
   * NEVER affects shops that have set `shopIdentity.backgroundOverride`.
   *
   * Null means "HQ has not yet published a category default" — the
   * resolver falls through to the neutral fallback instead of
   * inventing a URL.
   */
  backgroundAssetId: string | null;
}

/**
 * v4 2027-01-02 — soft classification-mismatch review record (Option B).
 *
 * Recorded when a merchant publishes a product whose `departmentId`
 * (or `categoryId`) diverges from the merchant's approved
 * `businessCategory`. The system does NOT block publication — listings
 * remain live and browseable on the merchant's own shop page. The
 * record surfaces the mismatch to HQ so repeated or suspicious
 * patterns can be reviewed. Every field is observational — no badge,
 * no rank, no fabricated "HQ approved" claim is ever derived from this
 * table.
 *
 * Lifecycle:
 *   • `pending`  — waiting for HQ review.
 *   • `approved` — HQ confirmed the mismatch is legitimate (e.g. a
 *     multi-line merchant legitimately stocks outside their primary
 *     category). No change to the product.
 *   • `flagged`  — HQ marked the mismatch as misuse. Downstream surfaces
 *     (themed-street eligibility, discovery) can read this to suppress
 *     the product from themed listings; the product itself stays live.
 */
export interface CityCategoryMismatchReview {
  readonly id: string;
  /** Business (user) that owns the product. */
  readonly businessId: string;
  /** Product id from the main data store. */
  readonly productId: string;
  /** Snapshot of the merchant's approved `businessCategory` at the time
   *  of the record. Null when the merchant had no sealed category at
   *  the moment — a legitimate configuration, not a mismatch. */
  readonly merchantBusinessCategory: string | null;
  /** Snapshot of the product's sealed `departmentId`. Null when absent. */
  readonly productDepartmentId: string | null;
  /** Snapshot of the product's sealed `categoryId`. Null when absent. */
  readonly productCategoryId: string | null;
  /** Classification level at record time — see
   *  `lib/nex-city/category-mismatch.ts#classifyMismatch`. */
  readonly level: 'warn' | 'review';
  /** How many prior records existed for this `businessId` at the moment
   *  this one was written. Lets HQ see "this merchant has 14 mismatches
   *  in a week" without re-counting at query time. */
  readonly priorCountForBusiness: number;
  /** ISO timestamp. */
  readonly createdAt: string;
  readonly status: 'pending' | 'approved' | 'flagged';
  /** HQ reviewer user id, when `status !== 'pending'`. */
  readonly reviewedBy: string | null;
  readonly reviewedAt: string | null;
  /** Free-text note from the reviewer. */
  readonly reviewerNote: string | null;
}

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
  /** v3 Stage 4 — HQ-managed storefront templates. Legacy stores without
   *  this key default to an empty record on load. */
  cityStorefrontTemplates: Record<string, CityStorefrontTemplate>;
  /** v4 2027-01-02 — Option B soft review queue. Legacy stores default
   *  to an empty record on load. */
  cityCategoryMismatchReviews: Record<string, CityCategoryMismatchReview>;
}

export function emptyNexCityStore(): NexCityStore {
  return {
    cityEnvironments: {},
    cityAssets: {},
    cityPlacements: {},
    cityStreets: {},
    cityStorefrontTemplates: {},
    cityCategoryMismatchReviews: {},
  };
}
