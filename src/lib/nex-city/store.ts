/**
 * NEX City local store — dev persistence for city environments, assets,
 * and merchant placements.
 *
 * Intentionally separate from `src/lib/data/store.ts`. Mixing NEX City
 * records into the main store would dissolve the doctrine boundary: the
 * whole point is that business surfaces cannot accidentally read or
 * write city state. A distinct file + distinct collection set makes the
 * separation mechanical.
 *
 * Production persistence will back this with Supabase (tables in
 * migrations 0052_city_environments.sql + 0053_city_rls.sql, both
 * authored but UNAPPLIED per §15 guardrails). The public surface of this
 * module is designed to stay identical when swapped.
 */
import { promises as fs } from 'node:fs';
import path from 'node:path';
import {
  emptyNexCityStore,
  DEFAULT_STREET_SLOT_COUNT,
  type BillboardGeometry,
  type CityAsset,
  type CityCategoryMismatchReview,
  type CityEnvironment,
  type CityMerchantPlacement,
  type CityStorefrontTemplate,
  type CityStreet,
  type NexCityStore,
} from './types.ts';

const STORE_FILENAME = 'nex-city-store.json';

/**
 * v3 — unsafe URL schemes that must never appear in an `externalShopHref`.
 *
 * `http:` is handled separately (clearer error message). These schemes
 * are outright forbidden because each one can either execute code
 * (`javascript:`, `vbscript:`), exfiltrate via opaque payloads (`data:`,
 * `blob:`), or traverse outside the web origin (`file:`, `about:`).
 */
const UNSAFE_URL_SCHEMES: readonly string[] = [
  'javascript:',
  'data:',
  'file:',
  'vbscript:',
  'blob:',
  'about:',
];

/**
 * v3 — validator for `CityMerchantPlacement.externalShopHref`.
 *
 * Contract (sealed):
 *   • null                     → allowed (entrance falls back to /[slug])
 *   • ''                       → rejected (use null instead)
 *   • contains control chars   → rejected (header / log injection)
 *   • starts with unsafe schm. → rejected (javascript:/data:/file:/...)
 *   • starts with 'http://'    → rejected (https-only)
 *   • starts with '//'         → rejected (protocol-relative is ambiguous)
 *   • starts with '/'          → allowed (absolute path, same-origin)
 *   • parses as a valid https  → allowed (fully-qualified external link)
 *   • anything else            → rejected
 *
 * Scheme comparison is case-insensitive (`JaVaScRiPt:` is still unsafe).
 * Never mutates the input. Never touches disk.
 */
function validateExternalShopHref(href: unknown): void {
  if (href === null) return;
  if (typeof href !== 'string') {
    throw new Error('externalShopHref must be a string or null');
  }
  if (href.length === 0) {
    throw new Error(
      'externalShopHref must not be empty — use null for the default entrance',
    );
  }
  // eslint-disable-next-line no-control-regex
  if (/[\x00-\x1f\x7f]/.test(href)) {
    throw new Error('externalShopHref must not contain control characters');
  }
  const lower = href.toLowerCase();
  for (const scheme of UNSAFE_URL_SCHEMES) {
    if (lower.startsWith(scheme)) {
      throw new Error(
        `externalShopHref rejects unsafe scheme "${scheme}"`,
      );
    }
  }
  if (lower.startsWith('http://')) {
    throw new Error('externalShopHref must use https, not http');
  }
  if (href.startsWith('//')) {
    throw new Error('externalShopHref must not be protocol-relative');
  }
  if (href.startsWith('/')) {
    // Same-origin absolute path — accepted without further parsing.
    return;
  }
  if (lower.startsWith('https://')) {
    let parsed: URL;
    try {
      parsed = new URL(href);
    } catch {
      throw new Error('externalShopHref is not a valid https URL');
    }
    if (parsed.protocol !== 'https:') {
      throw new Error('externalShopHref must use the https protocol');
    }
    if (!parsed.hostname) {
      throw new Error('externalShopHref must include a hostname');
    }
    return;
  }
  throw new Error(
    'externalShopHref must be an absolute path (starting with "/") or an https:// URL',
  );
}

/**
 * Absolute path to the on-disk JSON store. Resolves from the process
 * cwd so tests can redirect it via chdir, matching the main store's
 * discovery pattern.
 */
function storePath(): string {
  return path.resolve(process.cwd(), 'data', STORE_FILENAME);
}

let cache: NexCityStore | null = null;

async function load(): Promise<NexCityStore> {
  if (cache) return cache;
  try {
    const raw = await fs.readFile(storePath(), 'utf8');
    const parsed = JSON.parse(raw) as Partial<NexCityStore>;
    // Migrate-on-read for legacy stores:
    //   • Phase 7 introduced `cityStreets`.
    //   • v3 Stage 4 introduced `cityStorefrontTemplates`.
    // Missing keys collapse to empty records; existing placements keep
    // their legacy fields as null and the new placement fields are
    // materialised with safe defaults below.
    cache = {
      ...emptyNexCityStore(),
      ...parsed,
      cityStreets: parsed.cityStreets ?? {},
      cityStorefrontTemplates: parsed.cityStorefrontTemplates ?? {},
      // v4 2027-01-02 — Option B soft review queue. Legacy stores
      // materialise an empty record so reads are safe without a
      // presence check at every call site.
      cityCategoryMismatchReviews: parsed.cityCategoryMismatchReviews ?? {},
    };
    // Back-fill Stage 4 placement fields on legacy rows so downstream
    // code can assume their presence without checking for `undefined`.
    // v4 adds `country` — legacy rows default to null and the country
    // filter falls back to the business's homeCountry at query time.
    for (const key of Object.keys(cache.cityPlacements)) {
      const existing = cache.cityPlacements[key]!;
      cache.cityPlacements[key] = {
        ...existing,
        businessCategory: existing.businessCategory ?? null,
        storefrontTemplateId: existing.storefrontTemplateId ?? null,
        storefrontApprovedByBusinessAt:
          existing.storefrontApprovedByBusinessAt ?? null,
        country: existing.country ?? null,
      };
    }
    // v5 2027-01-02 — Storefront templates gain HQ-managed
    // `backgroundAssetId`. Legacy rows predate the field; default to
    // null so the category has no published background until HQ sets
    // one. `resolveShopBackground` falls through to the neutral
    // fallback in that case.
    for (const key of Object.keys(cache.cityStorefrontTemplates)) {
      const existing = cache.cityStorefrontTemplates[key] as
        | Partial<CityStorefrontTemplate>
        | undefined;
      if (!existing) continue;
      if (!('backgroundAssetId' in existing)) {
        cache.cityStorefrontTemplates[key] = {
          ...(existing as CityStorefrontTemplate),
          backgroundAssetId: null,
        };
      }
    }
    return cache;
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === 'ENOENT') {
      cache = emptyNexCityStore();
      return cache;
    }
    throw err;
  }
}

async function persist(): Promise<void> {
  if (!cache) return;
  const p = storePath();
  await fs.mkdir(path.dirname(p), { recursive: true });
  await fs.writeFile(p, JSON.stringify(cache, null, 2), 'utf8');
}

/** Test-only — drops the in-memory cache. Does NOT touch disk. */
export function __resetNexCityStoreCache(): void {
  cache = null;
}

/* ───────────────────────── Environments ───────────────────────── */

export async function listEnvironments(opts?: {
  publishedOnly?: boolean;
}): Promise<CityEnvironment[]> {
  const s = await load();
  const rows = Object.values(s.cityEnvironments);
  return opts?.publishedOnly ? rows.filter((r) => r.isPublished) : rows;
}

export async function getEnvironmentBySlug(
  slug: string,
): Promise<CityEnvironment | null> {
  const s = await load();
  return (
    Object.values(s.cityEnvironments).find((r) => r.slug === slug) ?? null
  );
}

export async function getEnvironment(
  id: string,
): Promise<CityEnvironment | null> {
  const s = await load();
  return s.cityEnvironments[id] ?? null;
}

export async function upsertEnvironment(env: CityEnvironment): Promise<void> {
  const s = await load();
  s.cityEnvironments[env.id] = env;
  await persist();
}

/* ─────────────────────────── Assets ─────────────────────────── */

export async function listAssets(): Promise<CityAsset[]> {
  const s = await load();
  return Object.values(s.cityAssets);
}

export async function getAsset(id: string): Promise<CityAsset | null> {
  const s = await load();
  return s.cityAssets[id] ?? null;
}

export async function upsertAsset(asset: CityAsset): Promise<void> {
  const s = await load();
  s.cityAssets[asset.id] = asset;
  await persist();
}

/* ─────────────────────── Merchant placements ─────────────────────── */

export async function listPlacements(opts?: {
  environmentId?: string;
  approvedOnly?: boolean;
  streetId?: string;
  /** v4 — ISO-2 country code filter. When provided, returns only rows
   *  that either (a) carry a matching `country` directly, or (b) have
   *  `country === null` AND belong to a business whose
   *  `shopProfile.homeCountry` matches. The business-fallback keeps the
   *  filter honest for legacy rows without forcing a backfill.
   *  Comparison is case-insensitive; callers may pass 'id' or 'ID'. */
  country?: string;
}): Promise<CityMerchantPlacement[]> {
  const s = await load();
  let rows = Object.values(s.cityPlacements);
  if (opts?.environmentId)
    rows = rows.filter((r) => r.environmentId === opts.environmentId);
  if (opts?.streetId) rows = rows.filter((r) => r.streetId === opts.streetId);
  if (opts?.approvedOnly) rows = rows.filter((r) => r.approvedBy !== null);
  if (opts?.country) {
    const target = opts.country.toUpperCase();
    // Dynamic import breaks the import cycle: the main data store re-uses
    // nex-city types for some debug panels, so a top-level import of it
    // here would create a cycle. The import is resolved once and cached
    // by Node's module cache — no per-call overhead beyond lookup.
    const { getUser } = await import('../data/store.ts');
    const filtered: CityMerchantPlacement[] = [];
    for (const r of rows) {
      if (r.country && r.country.toUpperCase() === target) {
        filtered.push(r);
        continue;
      }
      if (r.country === null) {
        const business = await getUser(r.businessId);
        const home = business?.shopProfile?.homeCountry ?? null;
        if (home && home.toUpperCase() === target) {
          filtered.push(r);
        }
      }
    }
    rows = filtered;
  }
  return rows;
}

export async function getPlacement(
  id: string,
): Promise<CityMerchantPlacement | null> {
  const s = await load();
  return s.cityPlacements[id] ?? null;
}

/**
 * v4 2027-01-02 — resolve the merchant's claimed primary
 * `businessCategory` for Option B classification checks.
 *
 * A merchant can hold multiple placements (different environments,
 * multiple branches). We look at HQ-APPROVED placements first — an
 * unapproved placement hasn't been reviewed and shouldn't set the
 * merchant's honest "primary". Within approved placements, if they
 * unanimously share one category slug, that's the primary. When they
 * disagree or none is set, we return null ("no primary set") — which
 * the classifier treats as "any product permissible" rather than
 * picking one arbitrarily.
 */
export async function resolveMerchantBusinessCategory(
  businessId: string,
): Promise<string | null> {
  const s = await load();
  const rows = Object.values(s.cityPlacements).filter(
    (p) => p.businessId === businessId,
  );
  if (rows.length === 0) return null;
  const approved = rows.filter((p) => p.approvedBy !== null);
  const pool = approved.length > 0 ? approved : rows;
  const categories = new Set<string>();
  for (const p of pool) {
    if (p.businessCategory) categories.add(p.businessCategory);
  }
  if (categories.size !== 1) return null;
  return [...categories][0] ?? null;
}

export async function upsertPlacement(
  placement: CityMerchantPlacement,
): Promise<void> {
  // v3 — externalShopHref is platform-controlled and surfaces on the
  // street-stop tile's Enter Shop button. Validate BEFORE touching disk
  // so a malformed write never persists, and before the slot checks so
  // the rejection reason is independent of street state.
  validateExternalShopHref(placement.externalShopHref);

  // v3 Stage 4 — businessCategory + storefrontTemplateId +
  // storefrontApprovedByBusinessAt invariants. Validate cheaply first
  // (null-or-non-empty-string shape), then do the FK check inside the
  // single load() below.
  if (
    placement.businessCategory !== null &&
    (typeof placement.businessCategory !== 'string' ||
      placement.businessCategory.length === 0)
  ) {
    throw new Error(
      'businessCategory must be a non-empty string or null',
    );
  }
  if (
    placement.storefrontTemplateId !== null &&
    (typeof placement.storefrontTemplateId !== 'string' ||
      placement.storefrontTemplateId.length === 0)
  ) {
    throw new Error(
      'storefrontTemplateId must reference an existing template or be null',
    );
  }
  if (placement.storefrontApprovedByBusinessAt !== null) {
    if (
      typeof placement.storefrontApprovedByBusinessAt !== 'string' ||
      placement.storefrontApprovedByBusinessAt.length === 0 ||
      Number.isNaN(Date.parse(placement.storefrontApprovedByBusinessAt))
    ) {
      throw new Error(
        'storefrontApprovedByBusinessAt must be an ISO date string or null',
      );
    }
    if (placement.storefrontTemplateId === null) {
      throw new Error(
        'storefrontApprovedByBusinessAt cannot be set when no storefrontTemplateId is assigned',
      );
    }
  }

  // Slot-index discipline (Phase 7): when a placement is bound to a
  // street, `slotIndex` MUST be an integer in [0, slotCount). The range
  // upper bound defaults to DEFAULT_STREET_SLOT_COUNT when the target
  // street is missing from cache (legacy/in-flight writes).
  if (placement.streetId != null) {
    if (
      placement.slotIndex == null ||
      !Number.isInteger(placement.slotIndex) ||
      placement.slotIndex < 0
    ) {
      throw new Error(
        `Placement bound to streetId=${placement.streetId} requires an integer slotIndex >= 0`,
      );
    }
    const s = await load();
    const street = s.cityStreets[placement.streetId];
    const cap = street?.slotCount ?? DEFAULT_STREET_SLOT_COUNT;
    if (placement.slotIndex >= cap) {
      throw new Error(
        `slotIndex ${placement.slotIndex} exceeds street capacity ${cap}`,
      );
    }
    // Uniqueness: one business per (street, slot). Other slots may be
    // overwritten but two placements cannot collide on a slot.
    for (const other of Object.values(s.cityPlacements)) {
      if (other.id === placement.id) continue;
      if (
        other.streetId === placement.streetId &&
        other.slotIndex === placement.slotIndex
      ) {
        throw new Error(
          `slotIndex ${placement.slotIndex} on street ${placement.streetId} is already taken by placement ${other.id}`,
        );
      }
    }
  }
  const s = await load();
  // v3 Stage 4 — FK check: templateId, when non-null, must resolve.
  if (
    placement.storefrontTemplateId !== null &&
    !(placement.storefrontTemplateId in s.cityStorefrontTemplates)
  ) {
    throw new Error(
      `storefrontTemplateId "${placement.storefrontTemplateId}" does not match any CityStorefrontTemplate`,
    );
  }
  s.cityPlacements[placement.id] = placement;
  await persist();
}

export async function deletePlacement(id: string): Promise<boolean> {
  const s = await load();
  if (!(id in s.cityPlacements)) return false;
  delete s.cityPlacements[id];
  await persist();
  return true;
}

/* ──────────────────────── Virtual streets ──────────────────────── */

export async function listStreets(opts?: {
  districtSlug?: string;
  publishedOnly?: boolean;
}): Promise<CityStreet[]> {
  const s = await load();
  let rows = Object.values(s.cityStreets);
  if (opts?.districtSlug)
    rows = rows.filter((r) => r.districtSlug === opts.districtSlug);
  if (opts?.publishedOnly) rows = rows.filter((r) => r.isPublished);
  return rows.sort((a, b) => a.displayOrder - b.displayOrder);
}

export async function getStreetBySlug(
  districtSlug: string,
  slug: string,
): Promise<CityStreet | null> {
  const s = await load();
  return (
    Object.values(s.cityStreets).find(
      (r) => r.districtSlug === districtSlug && r.slug === slug,
    ) ?? null
  );
}

export async function getStreet(id: string): Promise<CityStreet | null> {
  const s = await load();
  return s.cityStreets[id] ?? null;
}

export async function upsertStreet(street: CityStreet): Promise<void> {
  if (
    !Number.isInteger(street.slotCount) ||
    street.slotCount <= 0 ||
    street.slotCount > 16
  ) {
    throw new Error(
      `CityStreet.slotCount must be an integer in (0, 16]; got ${street.slotCount}`,
    );
  }
  const s = await load();
  s.cityStreets[street.id] = street;
  await persist();
}

/* ───────────────────── Storefront templates (v3 Stage 4) ───────────────────── */

/**
 * Validate a `BillboardGeometry` record.
 *
 * Contract (sealed):
 *   • `corners` MUST be exactly 4 points (clockwise from top-left).
 *   • Each point component MUST be a finite number in [0, 1].
 *   • `safeInset` MUST be a finite number in [0, 0.25].
 *   • `text.maxChars` MUST be an integer > 0.
 *   • `text.fontWeight` MUST be a finite number in [100, 900].
 *   • `text.lineHeight` MUST be a finite number > 0.
 *   • `text.fontFamily` / `text.colour` MUST be non-empty strings.
 *   • `text.align` MUST be 'left' | 'center' | 'right'.
 *   • Optional `text.strokeColour` — when present, MUST be non-empty.
 *   • Optional `text.strokeWidth` — when present, MUST be a finite
 *     number ≥ 0.
 *
 * Never mutates input, never touches disk. Throws with a descriptive
 * error on the first failure.
 */
export function validateBillboardGeometry(
  geometry: BillboardGeometry,
): void {
  if (!geometry || typeof geometry !== 'object') {
    throw new Error('BillboardGeometry must be an object');
  }
  const { corners, safeInset, text } = geometry;
  if (!Array.isArray(corners) || corners.length !== 4) {
    throw new Error('BillboardGeometry.corners must be exactly 4 points');
  }
  for (let i = 0; i < 4; i += 1) {
    const c = corners[i]!;
    if (!c || typeof c !== 'object') {
      throw new Error(`BillboardGeometry.corners[${i}] must be an object`);
    }
    for (const axis of ['x', 'y'] as const) {
      const v = c[axis];
      if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 1) {
        throw new Error(
          `BillboardGeometry.corners[${i}].${axis} must be a finite number in [0, 1]`,
        );
      }
    }
  }
  if (
    typeof safeInset !== 'number' ||
    !Number.isFinite(safeInset) ||
    safeInset < 0 ||
    safeInset > 0.25
  ) {
    throw new Error(
      'BillboardGeometry.safeInset must be a finite number in [0, 0.25]',
    );
  }
  if (!text || typeof text !== 'object') {
    throw new Error('BillboardGeometry.text must be an object');
  }
  if (typeof text.fontFamily !== 'string' || text.fontFamily.length === 0) {
    throw new Error('BillboardGeometry.text.fontFamily must be a non-empty string');
  }
  if (
    typeof text.fontWeight !== 'number' ||
    !Number.isFinite(text.fontWeight) ||
    text.fontWeight < 100 ||
    text.fontWeight > 900
  ) {
    throw new Error(
      'BillboardGeometry.text.fontWeight must be a finite number in [100, 900]',
    );
  }
  if (typeof text.colour !== 'string' || text.colour.length === 0) {
    throw new Error('BillboardGeometry.text.colour must be a non-empty string');
  }
  if (text.strokeColour !== undefined) {
    if (typeof text.strokeColour !== 'string' || text.strokeColour.length === 0) {
      throw new Error(
        'BillboardGeometry.text.strokeColour, when present, must be a non-empty string',
      );
    }
  }
  if (text.strokeWidth !== undefined) {
    if (
      typeof text.strokeWidth !== 'number' ||
      !Number.isFinite(text.strokeWidth) ||
      text.strokeWidth < 0
    ) {
      throw new Error(
        'BillboardGeometry.text.strokeWidth, when present, must be a finite number >= 0',
      );
    }
  }
  if (
    text.align !== 'left' &&
    text.align !== 'center' &&
    text.align !== 'right'
  ) {
    throw new Error(
      "BillboardGeometry.text.align must be 'left' | 'center' | 'right'",
    );
  }
  if (
    typeof text.maxChars !== 'number' ||
    !Number.isInteger(text.maxChars) ||
    text.maxChars <= 0
  ) {
    throw new Error(
      'BillboardGeometry.text.maxChars must be a positive integer',
    );
  }
  if (
    typeof text.lineHeight !== 'number' ||
    !Number.isFinite(text.lineHeight) ||
    text.lineHeight <= 0
  ) {
    throw new Error(
      'BillboardGeometry.text.lineHeight must be a finite positive number',
    );
  }
}

/**
 * List storefront templates. `publishedOnly` mirrors the other list-ers.
 * Results are sorted by `slug` for deterministic HQ UI ordering.
 */
export async function listStorefrontTemplates(opts?: {
  publishedOnly?: boolean;
  category?: string;
}): Promise<CityStorefrontTemplate[]> {
  const s = await load();
  let rows = Object.values(s.cityStorefrontTemplates);
  if (opts?.publishedOnly) rows = rows.filter((r) => r.isPublished);
  if (opts?.category) {
    const cat = opts.category;
    rows = rows.filter(
      (r) => r.category === cat || r.compatibleCategories.includes(cat),
    );
  }
  return rows.sort((a, b) => a.slug.localeCompare(b.slug));
}

export async function getStorefrontTemplate(
  id: string,
): Promise<CityStorefrontTemplate | null> {
  const s = await load();
  return s.cityStorefrontTemplates[id] ?? null;
}

export async function getStorefrontTemplateBySlug(
  slug: string,
): Promise<CityStorefrontTemplate | null> {
  const s = await load();
  return (
    Object.values(s.cityStorefrontTemplates).find((r) => r.slug === slug) ??
    null
  );
}

/**
 * Create or update a storefront template.
 *
 * Validates:
 *   • slug is non-empty and unique across templates.
 *   • label is non-empty.
 *   • storefrontAssetId references an existing CityAsset.
 *   • `compatibleCategories` is an array of non-empty strings.
 *   • `billboard` geometry passes `validateBillboardGeometry`.
 */
export async function upsertStorefrontTemplate(
  template: CityStorefrontTemplate,
): Promise<void> {
  if (typeof template.slug !== 'string' || template.slug.length === 0) {
    throw new Error('CityStorefrontTemplate.slug must be a non-empty string');
  }
  if (typeof template.label !== 'string' || template.label.length === 0) {
    throw new Error('CityStorefrontTemplate.label must be a non-empty string');
  }
  if (
    typeof template.storefrontAssetId !== 'string' ||
    template.storefrontAssetId.length === 0
  ) {
    throw new Error(
      'CityStorefrontTemplate.storefrontAssetId must reference a CityAsset',
    );
  }
  if (typeof template.category !== 'string' || template.category.length === 0) {
    throw new Error(
      'CityStorefrontTemplate.category must be a non-empty string',
    );
  }
  if (!Array.isArray(template.compatibleCategories)) {
    throw new Error(
      'CityStorefrontTemplate.compatibleCategories must be an array',
    );
  }
  for (const cat of template.compatibleCategories) {
    if (typeof cat !== 'string' || cat.length === 0) {
      throw new Error(
        'CityStorefrontTemplate.compatibleCategories entries must be non-empty strings',
      );
    }
  }
  validateBillboardGeometry(template.billboard);

  // v5 2027-01-02 — validate HQ-managed background reference when set.
  if (template.backgroundAssetId !== null) {
    if (
      typeof template.backgroundAssetId !== 'string' ||
      template.backgroundAssetId.length === 0
    ) {
      throw new Error(
        'CityStorefrontTemplate.backgroundAssetId must be a non-empty string or null',
      );
    }
  }

  const s = await load();
  if (!(template.storefrontAssetId in s.cityAssets)) {
    throw new Error(
      `CityStorefrontTemplate.storefrontAssetId "${template.storefrontAssetId}" does not match any CityAsset`,
    );
  }
  if (
    template.backgroundAssetId !== null &&
    !(template.backgroundAssetId in s.cityAssets)
  ) {
    throw new Error(
      `CityStorefrontTemplate.backgroundAssetId "${template.backgroundAssetId}" does not match any CityAsset`,
    );
  }
  for (const other of Object.values(s.cityStorefrontTemplates)) {
    if (other.id === template.id) continue;
    if (other.slug === template.slug) {
      throw new Error(
        `CityStorefrontTemplate.slug "${template.slug}" is already taken by template ${other.id}`,
      );
    }
  }

  s.cityStorefrontTemplates[template.id] = template;
  await persist();
}

export async function deleteStorefrontTemplate(id: string): Promise<boolean> {
  const s = await load();
  if (!(id in s.cityStorefrontTemplates)) return false;
  // Refuse to delete a template still referenced by a placement. The
  // placement would otherwise dangle with a non-null storefrontTemplateId
  // pointing at nothing; force HQ to unlink placements first.
  for (const p of Object.values(s.cityPlacements)) {
    if (p.storefrontTemplateId === id) {
      throw new Error(
        `Template ${id} is still referenced by placement ${p.id}; unlink placements before deleting`,
      );
    }
  }
  delete s.cityStorefrontTemplates[id];
  await persist();
  return true;
}

/* ───────────────── Category mismatch review queue ───────────────── */
/*
 * Soft Option B recorder — owner-sealed 2027-01-02. Inserts one record
 * per mismatched publish event. Never mutates the product, never blocks
 * publication; the product stays live on the merchant's own shop page
 * regardless of review status. HQ reviews the queue and may mark a row
 * `approved` (legitimate outside-category listing) or `flagged`
 * (misuse — downstream discovery can suppress from themed listings but
 * still shows the product on the merchant's own page).
 */

export async function listCategoryMismatchReviews(opts?: {
  businessId?: string;
  status?: 'pending' | 'approved' | 'flagged';
}): Promise<CityCategoryMismatchReview[]> {
  const s = await load();
  let rows = Object.values(s.cityCategoryMismatchReviews);
  if (opts?.businessId)
    rows = rows.filter((r) => r.businessId === opts.businessId);
  if (opts?.status) rows = rows.filter((r) => r.status === opts.status);
  // Newest first — HQ's review queue reads most-recent pending at top.
  return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getCategoryMismatchReview(
  id: string,
): Promise<CityCategoryMismatchReview | null> {
  const s = await load();
  return s.cityCategoryMismatchReviews[id] ?? null;
}

export async function insertCategoryMismatchReview(
  review: CityCategoryMismatchReview,
): Promise<void> {
  const s = await load();
  s.cityCategoryMismatchReviews[review.id] = review;
  await persist();
}

export async function updateCategoryMismatchReviewStatus(
  id: string,
  patch: {
    status: 'approved' | 'flagged';
    reviewedBy: string;
    reviewerNote?: string | null;
  },
): Promise<CityCategoryMismatchReview | null> {
  const s = await load();
  const existing = s.cityCategoryMismatchReviews[id];
  if (!existing) return null;
  const updated: CityCategoryMismatchReview = {
    ...existing,
    status: patch.status,
    reviewedBy: patch.reviewedBy,
    reviewedAt: new Date().toISOString(),
    reviewerNote: patch.reviewerNote ?? null,
  };
  s.cityCategoryMismatchReviews[id] = updated;
  await persist();
  return updated;
}

/**
 * Count prior mismatch reviews for a business. Used at record time so
 * the row itself carries the "this is the Nth mismatch for this
 * business" figure — lets HQ see repeat-offender patterns at a glance
 * without re-aggregating on the read side.
 */
export async function countPriorMismatchReviewsForBusiness(
  businessId: string,
): Promise<number> {
  const s = await load();
  let n = 0;
  for (const r of Object.values(s.cityCategoryMismatchReviews)) {
    if (r.businessId === businessId) n++;
  }
  return n;
}

/* ───────────────────────── Snapshot ───────────────────────── */

/** Read-only snapshot for debugging / tests. */
export async function snapshot(): Promise<NexCityStore> {
  const s = await load();
  return JSON.parse(JSON.stringify(s)) as NexCityStore;
}
