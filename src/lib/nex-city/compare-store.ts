/**
 * NEX City comparison drawer store — client-only, localStorage-backed.
 *
 * Owner-sealed design (2027-01-01):
 *   • Capped at 4 real products. Adding a 5th shifts out the oldest.
 *   • Key: `nex-city:compare:v1`. Versioned so we can migrate shape
 *     without pretending the old data was v1.
 *   • Comparisons are ephemeral — NEVER persisted server-side, NEVER
 *     leaked into business records. Share links don't pin a compare
 *     set; if the user wants to share, they share the shop URL.
 *   • Prices are shown ONLY when supplied by the real product record.
 *     Never invented, never rounded, never formatted to imply precision
 *     we don't have.
 *
 * This module is pure data — no React. The drawer component imports it.
 */

export interface CompareEntry {
  productId: string;
  businessId: string;
  /** Snapshot at add-time. Re-resolved from the canonical product on
   *  display if stale, but kept here so the drawer can render offline. */
  productName: string;
  businessName: string;
  priceMinor: number | null;
  currency: string | null;
  imageUrl: string | null;
  /** Used for shift-oldest behaviour. */
  addedAt: number;
}

export const COMPARE_KEY = 'nex-city:compare:v1';
export const COMPARE_CAP = 4;

function safeParse(raw: string | null): CompareEntry[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isEntry);
  } catch {
    return [];
  }
}

function isEntry(x: unknown): x is CompareEntry {
  if (!x || typeof x !== 'object') return false;
  const e = x as Record<string, unknown>;
  return (
    typeof e.productId === 'string' &&
    typeof e.businessId === 'string' &&
    typeof e.productName === 'string' &&
    typeof e.businessName === 'string' &&
    typeof e.addedAt === 'number'
  );
}

export function readCompare(storage: Pick<Storage, 'getItem'>): CompareEntry[] {
  return safeParse(storage.getItem(COMPARE_KEY));
}

export function writeCompare(
  storage: Pick<Storage, 'setItem'>,
  entries: CompareEntry[],
): void {
  storage.setItem(COMPARE_KEY, JSON.stringify(entries));
}

/**
 * Add a product to the compare set. If already present (by productId),
 * the existing entry is touched (addedAt updated) — we do NOT duplicate.
 * When the cap is exceeded, the oldest entry is evicted.
 */
export function addToCompare(
  current: CompareEntry[],
  entry: CompareEntry,
): CompareEntry[] {
  const existingIdx = current.findIndex((e) => e.productId === entry.productId);
  let next: CompareEntry[];
  if (existingIdx >= 0) {
    next = current.slice();
    next[existingIdx] = { ...next[existingIdx]!, ...entry, addedAt: entry.addedAt };
  } else {
    next = [...current, entry];
  }
  if (next.length > COMPARE_CAP) {
    next.sort((a, b) => a.addedAt - b.addedAt);
    next = next.slice(next.length - COMPARE_CAP);
  }
  return next;
}

export function removeFromCompare(
  current: CompareEntry[],
  productId: string,
): CompareEntry[] {
  return current.filter((e) => e.productId !== productId);
}

export function clearCompare(): CompareEntry[] {
  return [];
}

/**
 * Honest price formatter. Returns null when either the minor amount or
 * the currency is missing — the caller renders "Price on request"
 * rather than invent a number.
 */
export function formatComparePrice(
  priceMinor: number | null | undefined,
  currency: string | null | undefined,
): string | null {
  if (priceMinor == null || !currency) return null;
  const major = (priceMinor / 100).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${currency} ${major}`;
}
