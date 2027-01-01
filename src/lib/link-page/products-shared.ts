/**
 * NEX Link Page — client-safe product types + formatting (2026-12-30).
 *
 * This module is deliberately detached from `src/lib/data/store.ts` so
 * that client components (LinkPageView, LinkPageEditor) can import the
 * snapshot shape + the currency formatter + the size cap without
 * dragging the server-only HQ audit chain into the client bundle.
 *
 * The server resolver (`./products.ts`) re-exports the shared types +
 * depends on this module; the client-side modules import from here
 * directly.
 */

import type { Currency } from '../types.ts';

/**
 * Resolved snapshot the renderer consumes. Deliberately minimal — only
 * the fields the public surface needs to display + navigate to the
 * authoritative product page.
 */
export interface LinkPageProductSnapshot {
  id: string;
  name: string;
  priceMinor: number;
  currency: Currency;
  /** First image URL from the product record, or null. */
  image: string | null;
  /** Destination on tap — the live NEX product detail page. */
  href: string;
}

/** Maximum products shown. Guards against monster showcases. */
export const PRODUCT_SHOWCASE_MAX = 24;

/**
 * Lightweight format helper used by both the public page and the editor
 * preview. Keeps all pricing presentation in one place so a future
 * currency-formatting change lands once.
 */
export function formatProductPrice(priceMinor: number, currency: Currency): string {
  const major = priceMinor / 100;
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency,
      maximumFractionDigits: 2,
    }).format(major);
  } catch {
    // Unknown currency code — fall back to a bare numeric with the code
    // appended so we never render NaN or crash the render.
    return `${major.toFixed(2)} ${currency}`;
  }
}
