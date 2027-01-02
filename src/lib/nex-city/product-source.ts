/**
 * NEX City v3 — `MerchantProductSource` adapter contract.
 *
 * Doctrine (sealed 2027-01-01 with the NEX City v3 authorisation):
 *
 *   • NEX City has **one** shared world, but merchants inside it may
 *     source their products from **different** systems — the main
 *     `data/store.json` shop, a static design catalogue used for demos,
 *     a future Supabase-backed product service, etc.
 *   • We MUST NOT duplicate product data into a second "city products"
 *     table. The city reads what the merchant owns; it does not own a
 *     parallel catalogue.
 *   • To satisfy both, every `CityMerchantPlacement` names a product
 *     source by id (`placement.productSourceId`). At read time the
 *     city looks up the registered adapter and asks it for the
 *     placement's products — projected into the small shape needed for
 *     search + the entrance screen. The adapter never writes.
 *   • `isDemo` is surfaced on every projected product so the UI can
 *     show an honest "Demo catalogue" badge. A merchant with no real
 *     catalogue yet is ALLOWED into the city (the owner may authorise a
 *     demo catalogue per-placement) but must be labelled as such —
 *     never as a real shop.
 *
 * What an adapter MUST NOT do:
 *
 *   • Return fabricated products. `loadForPlacement` returns [] if the
 *     underlying catalogue is empty.
 *   • Route a demo product's click target into the merchant's real
 *     `/[slug]/p/<productId>` tree. Those pages may not exist. Demo
 *     adapters route clicks back to the entrance (placementHref), where
 *     the visitor sees the honest demo state.
 */

import type { CityMerchantPlacement } from './types.ts';
import type { CommercialModes } from '../commerce/commercial-modes.ts';

export interface CityIndexedProduct {
  /**
   * Opaque product id. Uniqueness is only required per `placementId` —
   * two different adapters may issue the same id for different placements.
   */
  id: string;
  placementId: string;
  businessId: string;
  /** Display name — never fabricated; pulled from the source record. */
  name: string;
  /** One-line summary for the card. May be empty. */
  tagline: string;
  /** Longer description — used for keyword matches, not always rendered. */
  description: string;
  /** Price in the currency's minor unit (pence, cents, sen, …). */
  priceMinor: number;
  /** ISO 4217 code ("GBP", "IDR"). Uppercase. */
  currency: string;
  /** Hero image URL; null when the source record has no image. */
  imageUrl: string | null;
  /**
   * The absolute path clicking this product should navigate to.
   *
   *   • Real published products → `/[slug]/p/<id>` on the merchant's
   *     canonical shop route.
   *   • Demo products → the placement entrance, so the visitor lands on
   *     the honest "demo catalogue" state rather than a 404.
   */
  productHref: string;
  /** Demo/placeholder flag. UI MUST show an "Demo" marker when true. */
  isDemo: boolean;
  /**
   * Pre-lowercased, deduplicated keyword tokens used by `product-search`
   * for keyword matching. Typically the name + tagline + features +
   * description, already broken into single-word tokens.
   */
  keywords: readonly string[];
  /**
   * Seller-declared commercial modes — which channels this product is
   * offered through (retail / wholesale / dropship / reseller /
   * private-label). Sealed 2027-01-02 (owner directive: "one data layer,
   * two experiences").
   *
   *   • Null / absent ⇒ the eligibility library applies the safe
   *     default of retail-only (`DEFAULT_COMMERCIAL_MODES`). Legacy
   *     adapters that can't populate this field can leave it null.
   *   • Present ⇒ carries the full commercial-modes record (MOQ, tiers,
   *     dispatch terms, etc.) so the NEX City search + shop-front
   *     surfaces can render honest per-channel facets without a
   *     second database read.
   *
   * The adapter boundary is the single place that decides whether a
   * product's modes are surfaceable in the city; downstream consumers
   * trust this field.
   */
  commercialModes?: CommercialModes | null;
  /**
   * Seller-declared stock status (in stock / low stock / made-to-order /
   * sold out). Null when the underlying record hasn't set it. Surfaces
   * on search cards so the shopper sees availability honestly — no
   * fabricated "In stock" when the seller didn't declare one.
   */
  stockStatus?: 'in_stock' | 'low_stock' | 'made_to_order' | 'sold_out' | null;
}

export interface MerchantProductSource {
  /**
   * Stable id — matches `CityMerchantPlacement.productSourceId`. Names
   * are sealed strings (`'lib-data-store'`, `'sample-2'`, …) so HQ can
   * audit exactly which adapter is feeding which placement.
   */
  readonly id: string;
  /**
   * Load the placement's products. MUST resolve to `[]` (not throw)
   * when the adapter does not apply to this placement (e.g. the
   * sample-2 adapter only fires for the X-Rated Boss businessId).
   */
  loadForPlacement(
    placement: CityMerchantPlacement,
  ): Promise<CityIndexedProduct[]>;
}

// ---------------------------------------------------------------------------
// Registry
// ---------------------------------------------------------------------------

const REGISTRY = new Map<string, MerchantProductSource>();

/**
 * Register a product-source adapter. Throws on duplicate id — adapters
 * are platform code, not runtime data; a duplicate id is a bug, not a
 * recoverable state.
 */
export function registerProductSource(source: MerchantProductSource): void {
  if (REGISTRY.has(source.id)) {
    throw new Error(
      `NEX City product-source registry: duplicate id "${source.id}"`,
    );
  }
  REGISTRY.set(source.id, source);
}

export function getProductSource(id: string): MerchantProductSource | null {
  return REGISTRY.get(id) ?? null;
}

export function listRegisteredProductSourceIds(): string[] {
  return [...REGISTRY.keys()].sort();
}

/**
 * Test-only — reset the registry between unit tests. Not exported from
 * any barrel; callers must import this path directly. In production
 * code the registry is populated at module load and never cleared.
 */
export function clearProductSourceRegistryForTesting(): void {
  REGISTRY.clear();
}

// ---------------------------------------------------------------------------
// Small tokenisation helper reused by adapters
// ---------------------------------------------------------------------------

/**
 * Break a string into lowercased alphanumeric tokens. Two or more
 * character runs, so single-letter noise (e.g. "a", stray hyphens)
 * doesn't end up in the keyword index.
 */
export function buildKeywordIndex(...fields: Array<string | null | undefined>): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const field of fields) {
    if (!field) continue;
    for (const token of field.toLowerCase().split(/[^a-z0-9]+/)) {
      if (token.length < 2) continue;
      if (seen.has(token)) continue;
      seen.add(token);
      out.push(token);
    }
  }
  return out;
}
