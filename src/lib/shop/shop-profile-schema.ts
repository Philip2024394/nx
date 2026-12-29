/**
 * Shared ShopProfile validation, migration and normalisation
 * (owner-sealed 2026-12-29, corrections 1–4 applied).
 *
 * Single source of truth for:
 *   • Zod schema for PATCH bodies on BOTH endpoints
 *     — /api/shop/settings (self-service)
 *     — /api/hq/shops/[shopUserId]/settings (HQ on behalf)
 *   • Legacy migrator (lossless, idempotent, preserves unknown keys)
 *   • Normaliser (internal consistency only — NEVER cross-prunes
 *     disabled delivery sections; see correction 2)
 *   • EMPTY_SHOP_PROFILE constant (new-shop defaults)
 *   • extractProductDefaults (subset used by ProductEditor to prefill
 *     a genuinely NEW product only)
 *
 * PATCH semantics are COMPLETE-PROFILE, not partial. Clients must
 * submit the full ShopProfile body; omitted fields fail validation.
 * This avoids the "omission vs explicit null" ambiguity and makes
 * every write deterministic.
 */
import { z } from 'zod';
import type {
  Currency,
  ShopCityZone,
  ShopExportZone,
  ShopLocalScope,
  ShopProfile,
} from '../types.ts';
import { COUNTRIES } from '../countries.ts';
import { DEFAULT_CURRENCY, suggestCurrencyForCountry } from './country-currency.ts';

// ─────────────────────────── Constants ───────────────────────────

/** ISO codes recognised by NEX today. Exported for tests. */
export const KNOWN_ISO_CODES: ReadonlySet<string> = new Set(
  COUNTRIES.map((c) => c.code),
);

const CURRENCY_VALUES = ['GBP', 'USD', 'IDR', 'EUR'] as const;

/**
 * Canonical empty ShopProfile — what a brand-new shop starts with.
 * Chosen to make the owner's first visit short: local delivery is
 * on by default (rule from spec), the other two are off.
 */
export const EMPTY_SHOP_PROFILE: ShopProfile = {
  baseCurrency: DEFAULT_CURRENCY,
  baseCurrencyIsExplicit: false,
  homeCountry: null,
  offersLocalDelivery: true,
  offersInternationalShipping: false,
  offersPickup: false,
  localScope: 'all_country',
  localFlatPriceMajor: null,
  localFlatDeliveryDaysMin: null,
  localFlatDeliveryDaysMax: null,
  cityZones: [],
  exportCountries: [],
  pickupIsFree: true,
  pickupFeeMajor: null,
  pickupNotes: null,
  updatedAt: '',
};

// ─────────────────────────── Primitives ──────────────────────────

/**
 * Price string validator. Accepts non-negative decimals; up to two
 * decimal places for GBP/USD/EUR; whole numbers only for IDR (no sub-
 * unit in practice). Null is allowed at parse time so an unfilled row
 * doesn't block the whole save — logically-required prices are checked
 * via cross-field refinements further down.
 */
function priceMajorFor(currency: Currency): z.ZodType<string | null> {
  const decimals = currency === 'IDR' ? 0 : 2;
  const re = decimals === 0 ? /^\d+$/ : /^\d+(\.\d{1,2})?$/;
  return z
    .union([
      z.literal(''),
      z.string().regex(re, { message: `price must be a non-negative number` }),
      z.null(),
    ])
    .transform((v) => (v === '' ? null : v));
}

/**
 * Day count — integer in [0, 365] or null. Refinement at the parent
 * level ensures min ≤ max.
 */
const DayCount = z.union([z.number().int().min(0).max(365), z.null()]);

const IsoCode = z
  .union([z.literal(''), z.string().length(2), z.null()])
  .transform((v) => (v === '' || v === null ? null : v.toUpperCase()));

const LocalScope = z.enum(['all_country', 'cities']);

const CityZone = z
  .object({
    city: z.string().trim().min(1).max(80),
    priceMajor: z.string().max(16).nullable(),
    deliveryDaysMin: DayCount,
    deliveryDaysMax: DayCount,
    deliveryDaysRaw: z.string().max(80).optional(),
  })
  .refine(
    (z_) =>
      z_.deliveryDaysMin === null && z_.deliveryDaysMax === null
        ? true
        : z_.deliveryDaysMin !== null && z_.deliveryDaysMax !== null,
    { message: 'deliveryDaysMin and deliveryDaysMax must both be set or both null' },
  )
  .refine(
    (z_) =>
      z_.deliveryDaysMin === null ||
      z_.deliveryDaysMax === null ||
      z_.deliveryDaysMin <= z_.deliveryDaysMax,
    { message: 'deliveryDaysMin must not exceed deliveryDaysMax' },
  );

const ExportZone = z
  .object({
    iso: z.string().length(2).transform((s) => s.toUpperCase()),
    priceMajor: z.string().max(16).nullable(),
    deliveryDaysMin: DayCount,
    deliveryDaysMax: DayCount,
    deliveryDaysRaw: z.string().max(80).optional(),
  })
  .refine((v) => KNOWN_ISO_CODES.has(v.iso), {
    message: 'unknown country code',
  })
  .refine(
    (z_) =>
      z_.deliveryDaysMin === null && z_.deliveryDaysMax === null
        ? true
        : z_.deliveryDaysMin !== null && z_.deliveryDaysMax !== null,
    { message: 'deliveryDaysMin and deliveryDaysMax must both be set or both null' },
  )
  .refine(
    (z_) =>
      z_.deliveryDaysMin === null ||
      z_.deliveryDaysMax === null ||
      z_.deliveryDaysMin <= z_.deliveryDaysMax,
    { message: 'deliveryDaysMin must not exceed deliveryDaysMax' },
  );

// ─────────────────────────── Body schema ──────────────────────────

/**
 * Zod schema for PATCH bodies. COMPLETE profile required — omitted
 * fields fail validation (correction 4).
 */
export const ShopProfileBodySchema = z
  .object({
    baseCurrency: z.enum(CURRENCY_VALUES),
    baseCurrencyIsExplicit: z.boolean(),
    homeCountry: IsoCode,
    offersLocalDelivery: z.boolean(),
    offersInternationalShipping: z.boolean(),
    offersPickup: z.boolean(),
    localScope: z.union([LocalScope, z.null()]),
    localFlatPriceMajor: z.union([z.literal(''), z.string().max(16), z.null()]).transform(
      (v) => (v === '' ? null : v),
    ),
    localFlatDeliveryDaysMin: DayCount,
    localFlatDeliveryDaysMax: DayCount,
    localFlatDeliveryDaysRaw: z.string().max(80).optional(),
    cityZones: z.array(CityZone).max(100),
    exportCountries: z.array(ExportZone).max(100),
    pickupIsFree: z.boolean(),
    pickupFeeMajor: z.union([z.literal(''), z.string().max(16), z.null()]).transform(
      (v) => (v === '' ? null : v),
    ),
    pickupNotes: z.union([z.literal(''), z.string().max(500), z.null()]).transform(
      (v) => (v === '' ? null : v),
    ),
    updatedAt: z.string(),
    _legacy: z.record(z.unknown()).optional(),
  })
  // homeCountry must be a known ISO or null.
  .refine(
    (d) => d.homeCountry === null || KNOWN_ISO_CODES.has(d.homeCountry),
    { message: 'unknown country code', path: ['homeCountry'] },
  )
  // Local flat days: both or neither.
  .refine(
    (d) =>
      (d.localFlatDeliveryDaysMin === null) === (d.localFlatDeliveryDaysMax === null),
    { message: 'local delivery days: both min and max required', path: ['localFlatDeliveryDaysMin'] },
  )
  // Local flat days: min ≤ max.
  .refine(
    (d) =>
      d.localFlatDeliveryDaysMin === null ||
      d.localFlatDeliveryDaysMax === null ||
      d.localFlatDeliveryDaysMin <= d.localFlatDeliveryDaysMax,
    { message: 'min must not exceed max', path: ['localFlatDeliveryDaysMin'] },
  )
  // Price format matches currency precision.
  .refine(
    (d) => {
      const check = priceFormatOk(d.baseCurrency);
      if (!check(d.localFlatPriceMajor)) return false;
      if (!check(d.pickupFeeMajor)) return false;
      for (const z_ of d.cityZones) if (!check(z_.priceMajor)) return false;
      for (const z_ of d.exportCountries) if (!check(z_.priceMajor)) return false;
      return true;
    },
    { message: 'price format invalid for selected currency' },
  )
  // Export rows must not duplicate the home country.
  .refine(
    (d) =>
      d.homeCountry === null ||
      d.exportCountries.every((z_) => z_.iso !== d.homeCountry),
    { message: 'export country must not equal home country', path: ['exportCountries'] },
  )
  // No duplicate export ISOs.
  .refine(
    (d) =>
      new Set(d.exportCountries.map((z_) => z_.iso)).size ===
      d.exportCountries.length,
    { message: 'duplicate export country', path: ['exportCountries'] },
  )
  // No duplicate city names (case-insensitive trim).
  .refine(
    (d) => {
      const names = d.cityZones.map((z_) => z_.city.trim().toLowerCase());
      return new Set(names).size === names.length;
    },
    { message: 'duplicate city zone', path: ['cityZones'] },
  );

/** Build a price-format predicate for a given currency. */
function priceFormatOk(currency: Currency): (v: string | null) => boolean {
  const decimals = currency === 'IDR' ? 0 : 2;
  const re = decimals === 0 ? /^\d+$/ : /^\d+(\.\d{1,2})?$/;
  return (v) => v === null || re.test(v);
}

export type ShopProfileBody = z.infer<typeof ShopProfileBodySchema>;

// ─────────────────────────── Parsing entry ──────────────────────────

export interface ParseResult {
  ok: boolean;
  data?: ShopProfile;
  errors?: z.ZodIssue[];
}

/**
 * Validate a PATCH body (must be a complete ShopProfile). Returns a
 * normalised ShopProfile with pickup-field consistency applied.
 *
 * Normalisation rules applied here (internal consistency only):
 *   • `pickupIsFree === true`  → pickupFeeMajor = null
 *   • `offersPickup === false` → pickupIsFree preserved, pickupFeeMajor
 *     preserved, pickupNotes preserved (correction 2 — do not delete)
 *   • Day-count `raw` siblings are dropped when valid min/max are set.
 *
 * What normalisation NEVER does:
 *   • NEVER clear cityZones when offersLocalDelivery is false.
 *   • NEVER clear exportCountries when offersInternationalShipping is false.
 *   • NEVER touch pickup fields when offersPickup is false.
 */
export function parseShopProfileBody(raw: unknown): ParseResult {
  const parsed = ShopProfileBodySchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, errors: parsed.error.issues };
  }
  return { ok: true, data: normaliseShopProfile(parsed.data as ShopProfile) };
}

/**
 * Apply internal-consistency normalisation and stamp updatedAt. Pure
 * function — does NOT read from storage. Safe to call on migrated
 * records, freshly built profiles, or anything in between.
 */
export function normaliseShopProfile(input: ShopProfile): ShopProfile {
  const out: ShopProfile = { ...input };

  // Pickup fee only matters when not free.
  if (out.pickupIsFree) {
    out.pickupFeeMajor = null;
  }

  // Drop legacy-raw day siblings once valid min/max are present.
  if (out.localFlatDeliveryDaysMin !== null && out.localFlatDeliveryDaysMax !== null) {
    delete out.localFlatDeliveryDaysRaw;
  }
  out.cityZones = out.cityZones.map((z_) => dropRawIfResolved(z_));
  out.exportCountries = out.exportCountries.map((z_) => dropRawIfResolved(z_));

  // Localised scope sanity. If localScope is null while local delivery
  // is enabled, pick 'all_country' as the editor's visible default.
  // This is a UI convenience, not a destructive cross-prune — nothing
  // in cityZones is touched.
  if (out.offersLocalDelivery && out.localScope === null) {
    out.localScope = 'all_country';
  }

  out.updatedAt = new Date().toISOString();
  return out;
}

function dropRawIfResolved<T extends { deliveryDaysMin: number | null; deliveryDaysMax: number | null; deliveryDaysRaw?: string }>(
  z_: T,
): T {
  if (z_.deliveryDaysMin !== null && z_.deliveryDaysMax !== null && 'deliveryDaysRaw' in z_) {
    const { deliveryDaysRaw: _unused, ...rest } = z_;
    void _unused;
    return rest as T;
  }
  return z_;
}

// ─────────────────────────── Legacy migration ──────────────────────────

/**
 * Keys that belong to the current ShopProfile shape. Anything else on
 * an incoming record is preserved under `_legacy` during migration.
 */
const CURRENT_KEYS: ReadonlySet<string> = new Set([
  'baseCurrency',
  'baseCurrencyIsExplicit',
  'homeCountry',
  'offersLocalDelivery',
  'offersInternationalShipping',
  'offersPickup',
  'localScope',
  'localFlatPriceMajor',
  'localFlatDeliveryDaysMin',
  'localFlatDeliveryDaysMax',
  'localFlatDeliveryDaysRaw',
  'cityZones',
  'exportCountries',
  'pickupIsFree',
  'pickupFeeMajor',
  'pickupNotes',
  'updatedAt',
  '_legacy',
]);

/**
 * Full-shape check: is this record already in the current format?
 * (Correction 3.) Partially-migrated records fail this check and are
 * re-migrated deterministically.
 */
export function isCurrentShopProfile(raw: unknown): raw is ShopProfile {
  if (!raw || typeof raw !== 'object') return false;
  const r = raw as Record<string, unknown>;
  const boolOk = (k: string): boolean => typeof r[k] === 'boolean';
  const dayOk = (k: string): boolean => r[k] === null || typeof r[k] === 'number';
  const strOrNullOk = (k: string): boolean => r[k] === null || typeof r[k] === 'string';
  return (
    boolOk('baseCurrencyIsExplicit') &&
    boolOk('offersLocalDelivery') &&
    boolOk('offersInternationalShipping') &&
    boolOk('offersPickup') &&
    boolOk('pickupIsFree') &&
    typeof r.baseCurrency === 'string' &&
    (r.homeCountry === null || typeof r.homeCountry === 'string') &&
    (r.localScope === null ||
      r.localScope === 'all_country' ||
      r.localScope === 'cities') &&
    strOrNullOk('localFlatPriceMajor') &&
    dayOk('localFlatDeliveryDaysMin') &&
    dayOk('localFlatDeliveryDaysMax') &&
    Array.isArray(r.cityZones) &&
    Array.isArray(r.exportCountries) &&
    strOrNullOk('pickupFeeMajor') &&
    strOrNullOk('pickupNotes') &&
    typeof r.updatedAt === 'string' &&
    // No stale legacy fields at the top level.
    !('exportMode' in r) &&
    !('pickupAvailable' in r) &&
    !('localFlatDeliveryDays' in r)
  );
}

/**
 * Parse a legacy day-count string into (min, max). Returns the raw
 * string in the third tuple position when unparseable so the caller
 * can preserve it under the `deliveryDaysRaw` sibling.
 */
export function parseLegacyDayString(
  raw: string | null | undefined,
): { min: number | null; max: number | null; raw?: string } {
  if (raw === null || raw === undefined) return { min: null, max: null };
  const s = String(raw).trim();
  if (s === '') return { min: null, max: null };
  // Bare integer.
  if (/^\d+$/.test(s)) {
    const n = Number(s);
    return { min: n, max: n };
  }
  // Range: 2-3 / 2–3 / 2 — 3 / 2 to 3 / 2..3
  const m = s.match(/^\s*(\d+)\s*(?:-|–|—|\.\.|to)\s*(\d+)\s*$/i);
  if (m && m[1] !== undefined && m[2] !== undefined) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    const min = Math.min(a, b);
    const max = Math.max(a, b);
    return { min, max };
  }
  return { min: null, max: null, raw: s };
}

/**
 * Convert any incoming object into a current-shape ShopProfile.
 * Lossless, idempotent, preserves unknown top-level keys under
 * `_legacy`. Never writes to storage — callers decide whether the
 * output is displayed only (read-time, correction 4) or persisted
 * via a seller/HQ save.
 */
export function migrateLegacyShopProfile(raw: unknown): ShopProfile {
  if (isCurrentShopProfile(raw)) {
    // Already current. Return a deep clone so callers cannot mutate
    // caller-owned state through the result.
    return deepCloneCurrent(raw);
  }

  // Not an object at all — nothing to migrate from. Return empty.
  if (!raw || typeof raw !== 'object') {
    return { ...EMPTY_SHOP_PROFILE, updatedAt: '' };
  }

  const r = raw as Record<string, unknown>;

  // ── 1. Scalar carry-forward with fallbacks ──
  const baseCurrency: Currency =
    typeof r.baseCurrency === 'string' &&
    (CURRENCY_VALUES as readonly string[]).includes(r.baseCurrency)
      ? (r.baseCurrency as Currency)
      : DEFAULT_CURRENCY;

  const homeCountry: string | null =
    typeof r.homeCountry === 'string' && r.homeCountry.length === 2
      ? r.homeCountry.toUpperCase()
      : null;

  const baseCurrencyIsExplicit: boolean =
    typeof r.baseCurrencyIsExplicit === 'boolean'
      ? r.baseCurrencyIsExplicit
      : // Legacy records had no flag — but any legacy record IS a
        // record the owner set up before, so treat as explicit so a
        // country change can't retroactively re-suggest.
        true;

  // ── 2. exportMode → three flags ──
  const legacyMode =
    typeof r.exportMode === 'string' ? r.exportMode : undefined;
  const legacyPickupAvailable =
    typeof r.pickupAvailable === 'boolean' ? r.pickupAvailable : undefined;

  let offersLocalDelivery: boolean;
  let offersInternationalShipping: boolean;
  let offersPickup: boolean;
  if (typeof r.offersLocalDelivery === 'boolean') {
    // Partial migration case — booleans already present, trust them.
    offersLocalDelivery = r.offersLocalDelivery;
    offersInternationalShipping =
      typeof r.offersInternationalShipping === 'boolean'
        ? r.offersInternationalShipping
        : false;
    offersPickup =
      typeof r.offersPickup === 'boolean'
        ? r.offersPickup
        : legacyPickupAvailable ?? false;
  } else if (legacyMode === 'pickup_only') {
    offersLocalDelivery = false;
    offersInternationalShipping = false;
    offersPickup = true;
  } else if (legacyMode === 'export') {
    offersLocalDelivery = true;
    offersInternationalShipping = true;
    offersPickup = legacyPickupAvailable ?? false;
  } else if (legacyMode === 'local_only') {
    offersLocalDelivery = true;
    offersInternationalShipping = false;
    offersPickup = legacyPickupAvailable ?? false;
  } else {
    // Unknown / absent — assume local only + preserve pickup if set.
    offersLocalDelivery = true;
    offersInternationalShipping = false;
    offersPickup = legacyPickupAvailable ?? false;
  }

  // ── 3. Scope + flat price ──
  const localScope: ShopLocalScope | null =
    r.localScope === 'all_country' || r.localScope === 'cities'
      ? r.localScope
      : 'all_country';

  const localFlatPriceMajor =
    typeof r.localFlatPriceMajor === 'string' && r.localFlatPriceMajor !== ''
      ? r.localFlatPriceMajor
      : null;

  // ── 4. Days min/max ──
  const localDays =
    typeof r.localFlatDeliveryDaysMin === 'number' ||
    typeof r.localFlatDeliveryDaysMax === 'number'
      ? {
          min:
            typeof r.localFlatDeliveryDaysMin === 'number'
              ? r.localFlatDeliveryDaysMin
              : null,
          max:
            typeof r.localFlatDeliveryDaysMax === 'number'
              ? r.localFlatDeliveryDaysMax
              : null,
          raw:
            typeof r.localFlatDeliveryDaysRaw === 'string'
              ? r.localFlatDeliveryDaysRaw
              : undefined,
        }
      : parseLegacyDayString(
          typeof r.localFlatDeliveryDays === 'string'
            ? r.localFlatDeliveryDays
            : typeof r.localFlatDeliveryDaysRaw === 'string'
              ? r.localFlatDeliveryDaysRaw
              : null,
        );

  // ── 5. Zones ──
  const cityZones = Array.isArray(r.cityZones)
    ? r.cityZones.map(migrateCityZone)
    : [];
  const exportCountries = Array.isArray(r.exportCountries)
    ? r.exportCountries.map(migrateExportZone)
    : [];

  // ── 6. Pickup fields ──
  const pickupIsFree =
    typeof r.pickupIsFree === 'boolean' ? r.pickupIsFree : true;
  const pickupFeeMajor =
    typeof r.pickupFeeMajor === 'string' && r.pickupFeeMajor !== ''
      ? r.pickupFeeMajor
      : null;
  const pickupNotes =
    typeof r.pickupNotes === 'string' && r.pickupNotes !== ''
      ? r.pickupNotes
      : null;

  // ── 7. Unknown-key preservation ──
  const legacyBucket: Record<string, unknown> = {};
  // Pull forward anything already stashed under `_legacy`.
  if (r._legacy && typeof r._legacy === 'object') {
    Object.assign(legacyBucket, r._legacy as Record<string, unknown>);
  }
  // Collect top-level keys that aren't part of the current shape AND
  // aren't the legacy fields we have explicitly consumed above.
  const CONSUMED_LEGACY: ReadonlySet<string> = new Set([
    'exportMode',
    'pickupAvailable',
    'localFlatDeliveryDays',
  ]);
  for (const [k, v] of Object.entries(r)) {
    if (CURRENT_KEYS.has(k)) continue;
    if (CONSUMED_LEGACY.has(k)) continue;
    // Preserve unknown field verbatim.
    legacyBucket[k] = v;
  }

  // ── 8. updatedAt — preserve if parseable string, otherwise ''
  //     so downstream consumers can decide ("this was never saved").
  const updatedAt =
    typeof r.updatedAt === 'string' ? r.updatedAt : '';

  const result: ShopProfile = {
    baseCurrency,
    baseCurrencyIsExplicit,
    homeCountry,
    offersLocalDelivery,
    offersInternationalShipping,
    offersPickup,
    localScope: offersLocalDelivery || localScope ? localScope : 'all_country',
    localFlatPriceMajor,
    localFlatDeliveryDaysMin: localDays.min,
    localFlatDeliveryDaysMax: localDays.max,
    ...(localDays.raw ? { localFlatDeliveryDaysRaw: localDays.raw } : {}),
    cityZones,
    exportCountries,
    pickupIsFree,
    pickupFeeMajor,
    pickupNotes,
    updatedAt,
    ...(Object.keys(legacyBucket).length > 0 ? { _legacy: legacyBucket } : {}),
  };
  return result;
}

function migrateCityZone(raw: unknown): ShopCityZone {
  if (!raw || typeof raw !== 'object') {
    return {
      city: '',
      priceMajor: null,
      deliveryDaysMin: null,
      deliveryDaysMax: null,
    };
  }
  const r = raw as Record<string, unknown>;
  const already =
    typeof r.deliveryDaysMin === 'number' ||
    typeof r.deliveryDaysMax === 'number' ||
    r.deliveryDaysMin === null;
  const d = already
    ? {
        min: typeof r.deliveryDaysMin === 'number' ? r.deliveryDaysMin : null,
        max: typeof r.deliveryDaysMax === 'number' ? r.deliveryDaysMax : null,
        raw:
          typeof r.deliveryDaysRaw === 'string' ? r.deliveryDaysRaw : undefined,
      }
    : parseLegacyDayString(
        typeof r.deliveryDays === 'string' ? r.deliveryDays : null,
      );
  return {
    city: typeof r.city === 'string' ? r.city : '',
    priceMajor:
      typeof r.priceMajor === 'string' && r.priceMajor !== ''
        ? r.priceMajor
        : null,
    deliveryDaysMin: d.min,
    deliveryDaysMax: d.max,
    ...(d.raw ? { deliveryDaysRaw: d.raw } : {}),
  };
}

function migrateExportZone(raw: unknown): ShopExportZone {
  if (!raw || typeof raw !== 'object') {
    return {
      iso: '',
      priceMajor: null,
      deliveryDaysMin: null,
      deliveryDaysMax: null,
    };
  }
  const r = raw as Record<string, unknown>;
  const already =
    typeof r.deliveryDaysMin === 'number' ||
    typeof r.deliveryDaysMax === 'number' ||
    r.deliveryDaysMin === null;
  const d = already
    ? {
        min: typeof r.deliveryDaysMin === 'number' ? r.deliveryDaysMin : null,
        max: typeof r.deliveryDaysMax === 'number' ? r.deliveryDaysMax : null,
        raw:
          typeof r.deliveryDaysRaw === 'string' ? r.deliveryDaysRaw : undefined,
      }
    : parseLegacyDayString(
        typeof r.deliveryDays === 'string' ? r.deliveryDays : null,
      );
  return {
    iso: typeof r.iso === 'string' ? r.iso.toUpperCase() : '',
    priceMajor:
      typeof r.priceMajor === 'string' && r.priceMajor !== ''
        ? r.priceMajor
        : null,
    deliveryDaysMin: d.min,
    deliveryDaysMax: d.max,
    ...(d.raw ? { deliveryDaysRaw: d.raw } : {}),
  };
}

/**
 * Deep-clone a known-current ShopProfile without JSON round-tripping
 * (preserves undefined-valued optional keys as absent, not null).
 */
function deepCloneCurrent(src: ShopProfile): ShopProfile {
  const clone: ShopProfile = {
    baseCurrency: src.baseCurrency,
    baseCurrencyIsExplicit: src.baseCurrencyIsExplicit,
    homeCountry: src.homeCountry,
    offersLocalDelivery: src.offersLocalDelivery,
    offersInternationalShipping: src.offersInternationalShipping,
    offersPickup: src.offersPickup,
    localScope: src.localScope,
    localFlatPriceMajor: src.localFlatPriceMajor,
    localFlatDeliveryDaysMin: src.localFlatDeliveryDaysMin,
    localFlatDeliveryDaysMax: src.localFlatDeliveryDaysMax,
    cityZones: src.cityZones.map((z_) => ({ ...z_ })),
    exportCountries: src.exportCountries.map((z_) => ({ ...z_ })),
    pickupIsFree: src.pickupIsFree,
    pickupFeeMajor: src.pickupFeeMajor,
    pickupNotes: src.pickupNotes,
    updatedAt: src.updatedAt,
  };
  if (src.localFlatDeliveryDaysRaw !== undefined) {
    clone.localFlatDeliveryDaysRaw = src.localFlatDeliveryDaysRaw;
  }
  if (src._legacy !== undefined) {
    clone._legacy = { ...src._legacy };
  }
  return clone;
}

// ─────────────────────────── Product defaults ──────────────────────────

/**
 * Subset of ShopProfile that ProductEditor inherits on a GENUINELY NEW
 * product (and never on an existing product). See ProductEditor.tsx
 * for the six-point inheritance contract. Both HQ and seller
 * shop/new/[dept]/[cat] pages use this helper so they can never
 * diverge on which fields propagate.
 */
export interface ProductDefaults {
  readonly baseCurrency: Currency;
  readonly offersLocalDelivery: boolean;
  readonly offersPickup: boolean;
  readonly localFlatPriceMajor: string | null;
  readonly localFlatDeliveryDaysMin: number | null;
  readonly localFlatDeliveryDaysMax: number | null;
}

export function extractProductDefaults(
  profile: ShopProfile | null | undefined,
): ProductDefaults | null {
  if (!profile) return null;
  return {
    baseCurrency: profile.baseCurrency,
    offersLocalDelivery: profile.offersLocalDelivery,
    offersPickup: profile.offersPickup,
    localFlatPriceMajor:
      profile.offersLocalDelivery && profile.localScope === 'all_country'
        ? profile.localFlatPriceMajor
        : null,
    localFlatDeliveryDaysMin:
      profile.offersLocalDelivery && profile.localScope === 'all_country'
        ? profile.localFlatDeliveryDaysMin
        : null,
    localFlatDeliveryDaysMax:
      profile.offersLocalDelivery && profile.localScope === 'all_country'
        ? profile.localFlatDeliveryDaysMax
        : null,
  };
}

// Side-door for the editor when it needs to invoke the currency helper
// through a single module import.
export { suggestCurrencyForCountry };
