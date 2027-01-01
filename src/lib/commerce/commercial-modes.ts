/**
 * Commercial-modes schema — a product's selling capability vector.
 *
 * Owner-sealed 2027-01-01 (Master Commercial Discovery Build):
 *   One product record supports many selling methods. The seller enables
 *   the selling methods their business actually offers, and NEX decides
 *   which discovery destinations the product appears in from that vector.
 *
 * Guiding principles:
 *   • Defaults are SAFE: a product with no configured modes defaults to
 *     { retail: { enabled: true } } so existing Sample 2 products keep
 *     behaving exactly as they do today. No silent removal from retail.
 *   • Optional ≠ invented. When a field is not set we do NOT fabricate
 *     a value; we surface "Price on request", "Contact for MOQ", etc.
 *   • Eligibility logic lives in {@link ./eligibility.ts}. This file is
 *     pure types + defaults + validation — no discovery decisions here.
 *
 * Storage footprint: this is an additive optional field on
 * {@link Sample2OwnerProduct}. A record without `commercialModes` is
 * treated as retail-only (the historical behaviour).
 */

// ─── Commercial-capability classification (business-level) ─────────

/**
 * Business-level commercial capabilities. A single business can hold
 * many — e.g. X Rated Boss can be both `retail_seller` and
 * `wholesale_supplier`. We intentionally do NOT force a single exclusive
 * category; the discovery engine looks at per-product modes anyway.
 */
export const COMMERCIAL_CAPABILITIES = [
  'retail_seller',
  'wholesale_supplier',
  'manufacturer',
  'distributor',
  'dropshipping_supplier',
  'reseller',
  'private_label_supplier',
  'service_provider',
] as const;

export type CommercialCapability = (typeof COMMERCIAL_CAPABILITIES)[number];

export const COMMERCIAL_CAPABILITY_LABELS: Record<CommercialCapability, string> = {
  retail_seller: 'Retail seller',
  wholesale_supplier: 'Wholesale supplier',
  manufacturer: 'Manufacturer',
  distributor: 'Distributor',
  dropshipping_supplier: 'Dropshipping supplier',
  reseller: 'Reseller',
  private_label_supplier: 'Private-label supplier',
  service_provider: 'Service provider',
};

export function isCommercialCapability(v: unknown): v is CommercialCapability {
  return (
    typeof v === 'string' &&
    (COMMERCIAL_CAPABILITIES as readonly string[]).includes(v)
  );
}

/**
 * Sanitise an unknown value into a commercialCapabilities array.
 * Drops duplicates and unknown values. Returns [] if input is not
 * recognisable, so callers never have to null-check.
 */
export function sanitiseCapabilities(
  raw: unknown,
): CommercialCapability[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<CommercialCapability>();
  for (const v of raw) {
    if (isCommercialCapability(v)) seen.add(v);
  }
  return [...seen];
}

// ─── Product-level commercial modes ────────────────────────────────

export interface RetailConfig {
  /** Retail is enabled by default for backward compatibility. */
  enabled: boolean;
}

export interface WholesaleTier {
  /** Inclusive lower bound of this tier (units). Must be ≥ 1. */
  minQty: number;
  /**
   * Inclusive upper bound, or null for "∞" (the final tier). Strictly
   * greater than `minQty` when set.
   */
  maxQty: number | null;
  /** Per-unit price in minor currency units (matches the product's). */
  unitPriceMinor: number;
}

export interface WholesaleConfig {
  enabled: boolean;
  /** Minimum order quantity (units). Must be ≥ 1 when enabled. */
  moq: number | null;
  /**
   * Quantity price tiers. Must be non-overlapping and ordered by
   * `minQty`. An empty array is valid (the seller may choose to list
   * the product as trade-enquiry-only with no public price).
   */
  tiers: WholesaleTier[];
  /**
   * Pack / carton / pallet labelling (free-text, max 60 chars), e.g.
   * "Packs of 12 · Cartons of 144". Shown verbatim on the product card.
   */
  packNote: string | null;
  /** Delivery terms free-text (max 200). */
  deliveryTerms: string | null;
  /** Lead time free-text (max 80). */
  leadTime: string | null;
  /** Whether the seller accepts trade enquiries / RFQs. */
  acceptsRfq: boolean;
}

export interface DropshipConfig {
  enabled: boolean;
  /**
   * Does the supplier dispatch directly to the end customer's address?
   * When false, this product is NOT eligible for Source & Dropship
   * discovery even if `enabled` is true — dropshipping requires direct
   * dispatch by definition.
   */
  dispatchesDirect: boolean;
  /** ISO2 destination countries the supplier ships to. */
  destinations: string[];
  /** Dispatch time free-text (max 80), e.g. "Next business day". */
  dispatchTime: string | null;
  /**
   * Per-unit reseller price in minor currency units. When null we
   * show "Contact for reseller pricing" — never fabricate a value.
   */
  resellerPriceMinor: number | null;
  /** Neutral / unbranded packaging available? */
  neutralPackaging: boolean;
  /** Reseller may use the supplier's product imagery? */
  imageryLicensed: boolean;
}

export interface ResellerConfig {
  enabled: boolean;
  acceptsResellers: boolean;
  acceptsDistributors: boolean;
  /** Minimum annual purchase requirement (free-text, max 80). */
  minimumPurchase: string | null;
  /**
   * Territory / region free-text restriction (max 120), e.g.
   * "UK and Ireland only". Empty → no territory restriction.
   */
  territory: string | null;
  applicationRequired: boolean;
}

export interface PrivateLabelConfig {
  enabled: boolean;
  customBrandingAvailable: boolean;
  /** Minimum run quantity for a private-label order. */
  minRun: number | null;
  /** Production lead time free-text (max 80). */
  productionLead: string | null;
  quotationRequired: boolean;
}

export interface CommercialModes {
  retail: RetailConfig;
  wholesale?: WholesaleConfig;
  dropship?: DropshipConfig;
  reseller?: ResellerConfig;
  privateLabel?: PrivateLabelConfig;
}

// ─── Defaults ──────────────────────────────────────────────────────

/**
 * Safe default — retail-only. Used when loading a product record
 * written before the 2027-01-01 schema extension.
 */
export const DEFAULT_COMMERCIAL_MODES: CommercialModes = {
  retail: { enabled: true },
};

export function defaultWholesaleConfig(): WholesaleConfig {
  return {
    enabled: false,
    moq: null,
    tiers: [],
    packNote: null,
    deliveryTerms: null,
    leadTime: null,
    acceptsRfq: true,
  };
}

export function defaultDropshipConfig(): DropshipConfig {
  return {
    enabled: false,
    dispatchesDirect: false,
    destinations: [],
    dispatchTime: null,
    resellerPriceMinor: null,
    neutralPackaging: false,
    imageryLicensed: false,
  };
}

export function defaultResellerConfig(): ResellerConfig {
  return {
    enabled: false,
    acceptsResellers: false,
    acceptsDistributors: false,
    minimumPurchase: null,
    territory: null,
    applicationRequired: true,
  };
}

export function defaultPrivateLabelConfig(): PrivateLabelConfig {
  return {
    enabled: false,
    customBrandingAvailable: false,
    minRun: null,
    productionLead: null,
    quotationRequired: true,
  };
}

// ─── Shape guards + load-time sanitisation ─────────────────────────

function isFiniteInt(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && Number.isInteger(v);
}

function isFinitePositiveInt(v: unknown): v is number {
  return isFiniteInt(v) && v > 0;
}

function sanitiseTier(raw: unknown): WholesaleTier | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (!isFinitePositiveInt(r.minQty)) return null;
  if (!isFinitePositiveInt(r.unitPriceMinor)) return null;
  const maxQty =
    r.maxQty === null ? null : isFinitePositiveInt(r.maxQty) ? r.maxQty : null;
  if (maxQty !== null && maxQty <= r.minQty) return null;
  return { minQty: r.minQty, maxQty, unitPriceMinor: r.unitPriceMinor };
}

function sanitiseTiers(raw: unknown): WholesaleTier[] {
  if (!Array.isArray(raw)) return [];
  const tiers = raw
    .map(sanitiseTier)
    .filter((t): t is WholesaleTier => t !== null);
  // Sort by minQty ascending.
  tiers.sort((a, b) => a.minQty - b.minQty);
  // Drop overlaps (later tier wins).
  const cleaned: WholesaleTier[] = [];
  for (const t of tiers) {
    const prev = cleaned[cleaned.length - 1];
    if (prev && (prev.maxQty === null || prev.maxQty >= t.minQty)) {
      // Overlap — drop previous.
      cleaned.pop();
    }
    cleaned.push(t);
  }
  return cleaned;
}

function sanitiseIsoList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  for (const v of raw) {
    if (typeof v !== 'string') continue;
    const s = v.trim().toUpperCase();
    if (/^[A-Z]{2}$/.test(s)) seen.add(s);
  }
  return [...seen];
}

function sanitiseStringOrNull(raw: unknown, maxLen: number): string | null {
  if (typeof raw !== 'string') return null;
  const s = raw.trim();
  if (s.length === 0) return null;
  return s.slice(0, maxLen);
}

export function sanitiseCommercialModes(raw: unknown): CommercialModes {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_COMMERCIAL_MODES };
  const r = raw as Record<string, unknown>;

  // Retail defaults to enabled when the field is absent — a safe
  // backwards-compatible stance that keeps existing products shopable.
  const retailEnabled =
    r.retail && typeof r.retail === 'object' &&
    typeof (r.retail as Record<string, unknown>).enabled === 'boolean'
      ? (r.retail as Record<string, unknown>).enabled === true
      : true;

  const modes: CommercialModes = { retail: { enabled: retailEnabled } };

  if (r.wholesale && typeof r.wholesale === 'object') {
    const w = r.wholesale as Record<string, unknown>;
    modes.wholesale = {
      enabled: w.enabled === true,
      moq: isFinitePositiveInt(w.moq) ? w.moq : null,
      tiers: sanitiseTiers(w.tiers),
      packNote: sanitiseStringOrNull(w.packNote, 60),
      deliveryTerms: sanitiseStringOrNull(w.deliveryTerms, 200),
      leadTime: sanitiseStringOrNull(w.leadTime, 80),
      acceptsRfq: w.acceptsRfq !== false, // default true when enabled
    };
  }

  if (r.dropship && typeof r.dropship === 'object') {
    const d = r.dropship as Record<string, unknown>;
    modes.dropship = {
      enabled: d.enabled === true,
      dispatchesDirect: d.dispatchesDirect === true,
      destinations: sanitiseIsoList(d.destinations),
      dispatchTime: sanitiseStringOrNull(d.dispatchTime, 80),
      resellerPriceMinor: isFinitePositiveInt(d.resellerPriceMinor)
        ? d.resellerPriceMinor
        : null,
      neutralPackaging: d.neutralPackaging === true,
      imageryLicensed: d.imageryLicensed === true,
    };
  }

  if (r.reseller && typeof r.reseller === 'object') {
    const re = r.reseller as Record<string, unknown>;
    modes.reseller = {
      enabled: re.enabled === true,
      acceptsResellers: re.acceptsResellers === true,
      acceptsDistributors: re.acceptsDistributors === true,
      minimumPurchase: sanitiseStringOrNull(re.minimumPurchase, 80),
      territory: sanitiseStringOrNull(re.territory, 120),
      applicationRequired: re.applicationRequired !== false,
    };
  }

  if (r.privateLabel && typeof r.privateLabel === 'object') {
    const pl = r.privateLabel as Record<string, unknown>;
    modes.privateLabel = {
      enabled: pl.enabled === true,
      customBrandingAvailable: pl.customBrandingAvailable === true,
      minRun: isFinitePositiveInt(pl.minRun) ? pl.minRun : null,
      productionLead: sanitiseStringOrNull(pl.productionLead, 80),
      quotationRequired: pl.quotationRequired !== false,
    };
  }

  return modes;
}
