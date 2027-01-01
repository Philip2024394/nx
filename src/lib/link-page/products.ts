/**
 * NEX Link Page — product snapshot resolver (owner directive 2026-12-30).
 *
 * The Link Page `productShowcase` stores ONLY an ordered list of
 * product ids that reference the owner's existing NEX Shop
 * (`listProductsByShop`). This module converts that id list into a
 * render-ready list of snapshots AT RENDER TIME, so:
 *
 *   - Price changes in the Shop are visible on the Link Page without
 *     any Link Page edit.
 *   - Unpublished / soft-deleted / sold-out products are filtered out.
 *   - The owner's chosen display order is preserved; ids missing in the
 *     Shop are dropped (never render as blank cards).
 *
 * Deliberately a thin layer over `listProductsByShop(..., { onlyPublished: true })`
 * so there is no duplicate product database.
 *
 * ⚠ Server-only. This module imports `../data/store.ts` which transitively
 * pulls `src/lib/hq/audit/*` (server-only). Client components MUST import
 * `./products-shared` instead for the snapshot type + formatter + cap.
 */

import type { LinkPage } from './types.ts';
import { listProductsByShop } from '../data/store.ts';
import type { Product } from '../types.ts';
import {
  PRODUCT_SHOWCASE_MAX,
  formatProductPrice,
  type LinkPageProductSnapshot,
} from './products-shared.ts';

export { PRODUCT_SHOWCASE_MAX, formatProductPrice };
export type { LinkPageProductSnapshot };

/**
 * Resolve `page.productShowcase.productIds` into an ordered snapshot
 * list, using the owner's Shop as source of truth. Returns an empty
 * array when the showcase is absent / disabled / empty — the public
 * renderer treats empty as "do not display this section".
 */
export async function resolveProductShowcase(
  page: Pick<LinkPage, 'ownerUserId' | 'productShowcase' | 'publishedSlug'>,
  opts?: { slug?: string | null },
): Promise<LinkPageProductSnapshot[]> {
  const showcase = page.productShowcase;
  if (!showcase || !showcase.enabled) return [];
  const ids = showcase.productIds;
  if (!ids || ids.length === 0) return [];

  // Pull every published product the owner has, then index by id so we
  // can preserve the owner-chosen order without re-querying.
  const products = await listProductsByShop(page.ownerUserId, { onlyPublished: true });
  const byId = new Map<string, Product>();
  for (const p of products) byId.set(p.id, p);

  // 2026-12-30 slug resolution: the public product page lives at
  // `/{slug}/p/{productId}`. On the public Link Page `slug` is the
  // route segment the visitor landed on; on the editor preview we fall
  // back to `publishedSlug`. If neither is known we still emit `/p/{id}`
  // relative to current host so a tap is never a dead end (the shop
  // router will resolve it).
  const slug = opts?.slug ?? page.publishedSlug ?? '';
  const base = slug ? `/${slug}/p/` : '/p/';

  const out: LinkPageProductSnapshot[] = [];
  for (const id of ids.slice(0, PRODUCT_SHOWCASE_MAX)) {
    const p = byId.get(id);
    if (!p) continue; // missing / unpublished / soft-deleted → silently drop
    // Policy per owner directive: never surface a sold-out product as if
    // it's purchasable. Everything else (in_stock / low_stock /
    // made_to_order / null) remains visible.
    if (p.stockStatus === 'sold_out') continue;
    out.push({
      id: p.id,
      name: p.name,
      priceMinor: p.priceMinor,
      currency: p.currency,
      image: p.images[0] ?? null,
      href: `${base}${p.id}`,
    });
  }
  return out;
}
