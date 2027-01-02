/**
 * NEX City — per-channel price / availability display helpers.
 *
 * Sealed 2027-01-02 (owner directive: "one data layer, two
 * experiences"). The shared rule: derive every display string from the
 * seller's declared commercial modes — never fabricate a price,
 * availability, or MOQ.
 *
 * All helpers return plain display strings (no JSX) so both the
 * product-grid cards (Experience A) and the shop-front cards
 * (Experience B) can reuse them without duplicating the fallback
 * wording.
 */
import { resolveCommercialModes } from '../commerce/eligibility.ts';
import type { CommercialDestination } from '../commerce/eligibility.ts';
import type { CityIndexedProduct } from './product-source.ts';

/**
 * Best-effort human price for a single product under a given channel.
 *
 *   • retail    → formatted product price. No fallback when priceMinor
 *                 is zero — an unpriced retail product shows "Price on
 *                 request" rather than "0 GBP".
 *   • wholesale → first tier's unit price when one exists; otherwise
 *                 "Price on request" + a dependent MOQ / RFQ hint.
 *   • source    → reseller price when set; otherwise "Contact for
 *                 reseller pricing".
 *   • find-local → same as retail.
 *   • undefined → retail price path (no channel specified = full
 *                 marketplace view).
 */
export function displayPriceForChannel(
  product: CityIndexedProduct,
  channel: CommercialDestination | undefined,
): string {
  const modes = resolveCommercialModes({ commercialModes: product.commercialModes });
  const currency = product.currency || 'GBP';
  const retailPrice =
    product.priceMinor > 0
      ? formatMoneyMinor(product.priceMinor, currency)
      : null;

  if (channel === 'wholesale') {
    const w = modes.wholesale;
    const firstTier = w?.tiers?.[0];
    if (firstTier && firstTier.unitPriceMinor > 0) {
      return `${formatMoneyMinor(firstTier.unitPriceMinor, currency)} / unit`;
    }
    return 'Price on request';
  }

  if (channel === 'source') {
    const d = modes.dropship;
    if (d?.resellerPriceMinor && d.resellerPriceMinor > 0) {
      return `${formatMoneyMinor(d.resellerPriceMinor, currency)} reseller`;
    }
    return 'Contact for reseller pricing';
  }

  // Retail + find-local + no-channel fall back to the product's retail price.
  return retailPrice ?? 'Price on request';
}

/**
 * Honest availability label. Returns null when the seller didn't
 * declare one, so callers can hide the chip rather than print a
 * guess. Under `wholesale` / `source` we surface the wholesale MOQ
 * and the dropship dispatch time instead of retail stock state —
 * those are what a trade buyer cares about.
 */
export function displayAvailabilityForChannel(
  product: CityIndexedProduct,
  channel: CommercialDestination | undefined,
): string | null {
  const modes = resolveCommercialModes({ commercialModes: product.commercialModes });

  if (channel === 'wholesale') {
    const w = modes.wholesale;
    if (!w) return null;
    if (typeof w.moq === 'number' && w.moq > 0) {
      return `MOQ ${w.moq}`;
    }
    if (w.acceptsRfq) return 'Accepts RFQ';
    return null;
  }

  if (channel === 'source') {
    const d = modes.dropship;
    if (!d) return null;
    if (d.dispatchTime && d.dispatchTime.trim()) return d.dispatchTime.trim();
    if (d.destinations.length > 0) {
      return d.destinations.length === 1
        ? `Ships to ${d.destinations[0]}`
        : `Ships to ${d.destinations.length} countries`;
    }
    return null;
  }

  // Retail / find-local / unfiltered — use the product's stock status.
  switch (product.stockStatus) {
    case 'in_stock':
      return 'In stock';
    case 'low_stock':
      return 'Low stock';
    case 'made_to_order':
      return 'Made to order';
    case 'sold_out':
      return 'Sold out';
    default:
      return null;
  }
}

/** Format a minor-currency integer into a simple "XX.XX CUR" string. */
export function formatMoneyMinor(priceMinor: number, currency: string): string {
  if (!isFinite(priceMinor)) return `— ${currency}`;
  const major = priceMinor / 100;
  // Avoid locale-specific formatting at the server/client boundary — a
  // fixed two-decimal form keeps SSR deterministic.
  return `${major.toFixed(2)} ${currency}`;
}

/** Human label for a CommercialDestination, used in channel breadcrumbs. */
export function channelLabel(
  channel: CommercialDestination | null | undefined,
): string {
  switch (channel) {
    case 'retail':
      return 'Retail';
    case 'wholesale':
      return 'Wholesale';
    case 'source':
      return 'Dropship & private label';
    case 'find-local':
      return 'Local shops';
    default:
      return 'All channels';
  }
}
