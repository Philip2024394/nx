/**
 * Pure helpers for the promotional carousel. Extracted from the
 * /api/promotions route so they can be unit-tested without the
 * Next.js runtime or the store.
 *
 * Shop-domination rule: one shop must not sweep adjacent carousel
 * slots. Within each shop the ordering is highest-discount first
 * (resolved upstream); here we only interleave across shops so a
 * single shop with many offers does not fill the strip.
 */

/**
 * Round-robin interleave across shops. Takes items already sorted by
 * priority within each shop, yields up to `limit` items alternating
 * by `shopUserId`. If only one shop is eligible, it is still fully
 * represented (we do not falsely diversify against an empty pool).
 */
export function interleaveByShop<T extends { shopUserId: string }>(items: T[], limit: number): T[] {
  if (limit <= 0) return [];
  const buckets = new Map<string, T[]>();
  for (const it of items) {
    const b = buckets.get(it.shopUserId) ?? [];
    b.push(it);
    buckets.set(it.shopUserId, b);
  }
  const queues = [...buckets.values()];
  const out: T[] = [];
  let progressed = true;
  while (progressed && out.length < limit) {
    progressed = false;
    for (const q of queues) {
      const next = q.shift();
      if (next) {
        out.push(next);
        progressed = true;
        if (out.length >= limit) break;
      }
    }
  }
  return out;
}

/**
 * Soft category derivation from existing fields. The owner directive
 * calls for a short category label beneath each thumbnail; the
 * Product type has no structured category field today. This heuristic
 * surfaces the product's first "Category" spec row when present and
 * otherwise falls back to a short literal — it never INVENTS a
 * category from the product name.
 */
export function softCategory(p: {
  specifications?: { label: string; value: string }[];
}): string {
  const row = (p.specifications ?? []).find((s) => /category/i.test(s.label));
  const raw = (row?.value ?? '').trim();
  if (raw) return raw.slice(0, 32);
  return 'Shop';
}
