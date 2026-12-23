/**
 * NEX Live footer — eligible-products loader (mock-or-real swap point).
 *
 * Owner-stated 2026-12-23:
 *   > "use mock until owner has first products uploaded or user to their shop"
 *
 * The mock catalogue lives at `public/demo-seed/footer/eligible-products.json`
 * and is read at request time via Node `fs`. The real catalogue (not
 * implemented in Batch D) will read from the Shop product table.
 *
 * Both branches return the same `FooterCardView` shape; the rotation,
 * fair-exposure, persistence, and UI layers are source-agnostic.
 */
import { promises as fs } from 'node:fs';
import path from 'node:path';

import { isProductEligible } from './eligibility.ts';
import { FOOTER_SOURCE_ORGANIC } from './config.ts';
import type { FooterCardView } from './types.ts';

interface MockCatalogueEntry {
  readonly productId: string;
  readonly shopUserId: string;
  readonly shopDisplayName: string;
  readonly name: string;
  readonly priceMinor: number;
  readonly currency: string;
  readonly landscapeImage: string;
  readonly productUrl: string;
}

interface MockCatalogue {
  readonly __schema: string;
  readonly __demo: true;
  readonly products: readonly MockCatalogueEntry[];
}

export async function loadEligibleProducts(): Promise<readonly FooterCardView[]> {
  // Single swap point. When real users have uploaded products, flip
  // the branch below to call `loadRealEligibleProducts()`. Keeping both
  // paths co-located so the swap is obvious in review.
  return loadMockEligibleProducts();
}

export async function loadMockEligibleProducts(): Promise<
  readonly FooterCardView[]
> {
  const filePath = path.join(
    process.cwd(),
    'public',
    'demo-seed',
    'footer',
    'eligible-products.json',
  );
  let raw: string;
  try {
    raw = await fs.readFile(filePath, 'utf8');
  } catch {
    return [];
  }
  const parsed = JSON.parse(raw) as MockCatalogue;
  const eligible = parsed.products.filter((p) =>
    // Mock catalogue entries are always treated as published + not-deleted,
    // but we still run the predicate on the common `landscapeImage` check
    // so the eligibility rule is single-source-of-truth.
    isProductEligible({ published: true, landscapeImage: p.landscapeImage }),
  );
  return eligible.map(
    (p): FooterCardView => ({
      productId: p.productId,
      shopUserId: p.shopUserId,
      shopDisplayName: p.shopDisplayName,
      name: p.name,
      priceMinor: p.priceMinor,
      currency: p.currency,
      landscapeImage: p.landscapeImage,
      productUrl: ensureSourceTag(p.productUrl, FOOTER_SOURCE_ORGANIC),
    }),
  );
}

/**
 * Ensure the product URL carries `source=<tag>` so downstream Shop
 * analytics can tell paid-footer clicks apart from organic-footer clicks.
 * Preserves any other query params.
 */
export function ensureSourceTag(url: string, tag: string): string {
  if (url.includes(`source=${tag}`)) return url;
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}source=${tag}`;
}
