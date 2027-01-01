/**
 * Commerce discovery eligibility — shared server-side logic that
 * decides which of the four NEX discovery destinations a product is
 * eligible to appear in.
 *
 * Owner-sealed 2027-01-01 (Master Commercial Discovery Build):
 *   "One business uploads one product, configures the selling methods
 *    it genuinely supports, and NEX makes it discoverable to the right
 *    customers and businesses through the four commercial destinations."
 *
 * Contracts:
 *   • Pure — no IO, no storage, no randomness. Same input → same output.
 *   • No fabrication — if the seller has not configured a mode, the
 *     product does NOT appear there. We do not assume that a wholesale
 *     seller also drop-ships, or that a retailer accepts distributors.
 *   • Cheap — each predicate is O(1). Safe to call inside list filters.
 *
 * The test table in {@link ./eligibility.test.ts} locks the per-mode
 * truth table so regressions fail CI.
 */
import {
  DEFAULT_COMMERCIAL_MODES,
  sanitiseCommercialModes,
  type CommercialModes,
  type DropshipConfig,
  type PrivateLabelConfig,
  type ResellerConfig,
  type WholesaleConfig,
} from './commercial-modes.ts';

/** Convenience shape for products whose modes field is optional. */
export interface HasCommercialModes {
  readonly commercialModes?: CommercialModes | null | undefined;
}

/**
 * Resolve the commercial modes for a product, applying the safe default
 * (retail-only) when the product predates the 2027-01-01 extension.
 * Always returns a fully populated object; never null.
 */
export function resolveCommercialModes(
  product: HasCommercialModes | null | undefined,
): CommercialModes {
  if (!product) return { ...DEFAULT_COMMERCIAL_MODES };
  if (!product.commercialModes) return { ...DEFAULT_COMMERCIAL_MODES };
  return sanitiseCommercialModes(product.commercialModes);
}

// ─── Per-destination eligibility predicates ────────────────────────

/**
 * Shop Retail: the product is offered to end customers as an individual
 * purchase. Retail is enabled by default for backward compatibility —
 * a seller must explicitly disable retail (e.g. trade-only line) for
 * the product to drop out of Shop Retail.
 */
export function isEligibleForRetail(
  product: HasCommercialModes | null | undefined,
): boolean {
  const modes = resolveCommercialModes(product);
  return modes.retail.enabled === true;
}

/**
 * Wholesale & Bulk: the seller has enabled wholesale mode AND has
 * provided at least one of (MOQ, tiers, acceptsRfq) so that the
 * listing carries real trade information.
 *
 * Rationale: an "enabled but empty" wholesale config would show up in
 * Wholesale with no MOQ, no tiers and no enquiry action — useless for
 * the retailer / trade buyer. The floor is "publishable trade info".
 */
export function isEligibleForWholesale(
  product: HasCommercialModes | null | undefined,
): boolean {
  const w = resolveCommercialModes(product).wholesale;
  if (!w || !w.enabled) return false;
  return hasPublishableTradeInfo(w);
}

function hasPublishableTradeInfo(w: WholesaleConfig): boolean {
  return (
    (typeof w.moq === 'number' && w.moq > 0) ||
    w.tiers.length > 0 ||
    w.acceptsRfq === true
  );
}

/**
 * Source & Dropship: the seller has enabled dropship mode AND
 * dispatches directly to the end customer. A seller that sells
 * wholesale but does NOT dispatch directly is not a dropshipping
 * supplier — they're a trade supplier. We refuse to blur the two.
 *
 * Additionally requires at least one supported destination country
 * so the listing is actionable ("ships to where?").
 */
export function isEligibleForDropship(
  product: HasCommercialModes | null | undefined,
): boolean {
  const d = resolveCommercialModes(product).dropship;
  if (!d || !d.enabled) return false;
  return isPublishableDropship(d);
}

function isPublishableDropship(d: DropshipConfig): boolean {
  return d.dispatchesDirect === true && d.destinations.length > 0;
}

/**
 * Resellers & Distributors opportunity (surfaced within the Source &
 * Dropship destination, and on the shop's trade tabs). The seller has
 * enabled reseller mode AND flagged at least one of the two roles.
 */
export function isEligibleForResellerOpportunity(
  product: HasCommercialModes | null | undefined,
): boolean {
  const r = resolveCommercialModes(product).reseller;
  if (!r || !r.enabled) return false;
  return hasPublishableResellerRole(r);
}

function hasPublishableResellerRole(r: ResellerConfig): boolean {
  return r.acceptsResellers === true || r.acceptsDistributors === true;
}

/**
 * Private-label / custom manufacturing opportunity (surfaced in Source
 * & Dropship alongside dropshipping, and on the shop's manufacturer
 * tabs). Requires that custom branding is genuinely available.
 */
export function isEligibleForPrivateLabel(
  product: HasCommercialModes | null | undefined,
): boolean {
  const pl = resolveCommercialModes(product).privateLabel;
  if (!pl || !pl.enabled) return false;
  return isPublishablePrivateLabel(pl);
}

function isPublishablePrivateLabel(pl: PrivateLabelConfig): boolean {
  return pl.customBrandingAvailable === true;
}

// ─── Destination mapping ───────────────────────────────────────────

export type CommercialDestination =
  | 'retail'
  | 'find-local'
  | 'wholesale'
  | 'source';

/**
 * Which of the four commercial destinations does this product appear in?
 *
 * Find Local is a geo lens over the business, not a product-mode
 * decision — if the parent business has a geographical location it
 * participates in Find Local regardless of the product's modes. That
 * decision belongs to {@link isBusinessEligibleForFindLocal} in a
 * business-level call site; this helper only considers product modes.
 */
export function destinationsForProduct(
  product: HasCommercialModes | null | undefined,
): CommercialDestination[] {
  const out: CommercialDestination[] = [];
  if (isEligibleForRetail(product)) out.push('retail');
  if (isEligibleForWholesale(product)) out.push('wholesale');
  if (isEligibleForDropship(product) || isEligibleForPrivateLabel(product)) {
    out.push('source');
  }
  return out;
}

/**
 * Convenience filter — keep only products that appear in `destination`.
 * Provided as a standalone filter so destination pages can write
 * `products.filter(filterByDestination('wholesale'))`.
 */
export function filterByDestination(destination: CommercialDestination) {
  return (product: HasCommercialModes | null | undefined): boolean => {
    switch (destination) {
      case 'retail':
        return isEligibleForRetail(product);
      case 'wholesale':
        return isEligibleForWholesale(product);
      case 'source':
        return (
          isEligibleForDropship(product) || isEligibleForPrivateLabel(product)
        );
      case 'find-local':
        // Find Local is business-scoped; at the product level we just
        // let retail-eligible products through so the destination can
        // show "products sold at nearby shops".
        return isEligibleForRetail(product);
    }
  };
}

// ─── Business-level eligibility (Find Local) ───────────────────────

export interface HasGeoLocation {
  readonly latitude?: number | null;
  readonly longitude?: number | null;
}

/**
 * Find Local: the business has a real geographical coordinate (not a
 * virtual NEX City storefront position). We refuse to treat virtual
 * shopfront coordinates as physical premises.
 */
export function isBusinessEligibleForFindLocal(
  business: HasGeoLocation | null | undefined,
): boolean {
  if (!business) return false;
  const { latitude, longitude } = business;
  if (typeof latitude !== 'number' || typeof longitude !== 'number') return false;
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return false;
  if (latitude < -90 || latitude > 90) return false;
  if (longitude < -180 || longitude > 180) return false;
  return true;
}
