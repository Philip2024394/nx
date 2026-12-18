/**
 * Promotional pricing — pure functions, zero I/O.
 *
 * The owner directive on pricing:
 *   - The promotional price is ALWAYS computed from the genuine
 *     original price and a whole-percentage discount. Never trust
 *     a client-submitted promotional price.
 *   - All math is in INTEGER minor currency units (pence, cents,
 *     rupiah), so there is no floating-point drift.
 *   - The original price is never overwritten. The promo is a
 *     derived view, not a replacement.
 *   - A zero or negative promotional price is invalid and the
 *     caller must reject the write.
 *   - Expired promotions are inert — the product displays at its
 *     normal price with no badge.
 *
 * This file holds the whitelist of discount percentages. The UI
 * reads it to render the dropdown; the server reads it to validate
 * incoming requests. One source of truth, no drift.
 */

/**
 * The only discount percentages the UI offers and the server accepts.
 * A zero entry represents "No discount" and must round-trip
 * cleanly without inventing a promo record.
 */
export const DISCOUNT_OPTIONS = [0, 5, 10, 15, 20, 25, 30, 40, 50] as const;
export type DiscountPct = typeof DISCOUNT_OPTIONS[number];

export function isDiscountPct(n: unknown): n is DiscountPct {
  return typeof n === 'number' && (DISCOUNT_OPTIONS as readonly number[]).includes(n);
}

export interface PromoBreakdown {
  /** Original price in minor units — unchanged, preserved. */
  originalMinor: number;
  /** Whole-percent discount, 0–50. 0 ⇒ no promo. */
  discountPct: DiscountPct;
  /** Server-computed promo price in minor units. */
  promoMinor: number;
  /** Amount saved vs original, in minor units. */
  savedMinor: number;
}

/**
 * Round-half-up to a whole minor unit. Banker's rounding (the JS
 * default) would systematically favour one side and would produce
 * prices that do not match what the owner sees in the preview.
 */
function roundHalfUp(n: number): number {
  return Math.floor(n + 0.5);
}

/**
 * Compute the promotional breakdown. Throws on invalid inputs so
 * callers cannot accidentally persist a silently-wrong number.
 *
 * Invariants proved by the test suite:
 *   - 0% returns the original price and zero savings.
 *   - The saved amount is always `originalMinor - promoMinor`.
 *   - The promo price is never below zero.
 *   - The promo price is never above the original.
 */
export function calculatePromoPrice(originalMinor: number, discountPct: number): PromoBreakdown {
  if (!Number.isInteger(originalMinor) || originalMinor < 0) {
    throw new Error('originalMinor must be a non-negative integer');
  }
  if (!isDiscountPct(discountPct)) {
    throw new Error(`discountPct must be one of ${DISCOUNT_OPTIONS.join(', ')}`);
  }
  if (discountPct === 0) {
    return { originalMinor, discountPct: 0, promoMinor: originalMinor, savedMinor: 0 };
  }
  const savedMinor = roundHalfUp((originalMinor * discountPct) / 100);
  const promoMinor = Math.max(0, originalMinor - savedMinor);
  return { originalMinor, discountPct, promoMinor, savedMinor };
}

/**
 * Is a promotion currently active for a product?
 *
 * A promo is active if a non-zero `discountPct` is set AND the
 * `discountEndsAt` is either absent (open-ended) or strictly in
 * the future. An ended promotion must disappear from the carousel
 * automatically — the caller is responsible for not displaying it.
 *
 * `now` is injected so tests do not depend on wall-clock time.
 */
export function isPromoActive(
  product: { discountPct?: number | null; discountEndsAt?: string | null },
  now: Date = new Date(),
): boolean {
  const pct = product.discountPct ?? 0;
  if (pct <= 0) return false;
  if (!product.discountEndsAt) return true;
  const ends = Date.parse(product.discountEndsAt);
  if (Number.isNaN(ends)) return false;
  return ends > now.getTime();
}
