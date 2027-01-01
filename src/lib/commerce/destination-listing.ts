/**
 * NEX Commerce — Destination listing merge.
 *
 * Owner-sealed 2027-01-01 (Master Commercial Discovery — Phase 2).
 *
 * Purpose
 * -------
 * The four destination pages (Shop Retail / Wholesale & Bulk / Source &
 * Dropship / Find Local) historically read only from the Sample 2
 * static catalogue plus localStorage. Different customers on different
 * devices could not see the same published products — a correctness
 * gap flagged by the owner on 2027-01-01.
 *
 * This module merges:
 *   1. **Real shop products** — the cross-shop server store
 *      ({@link listAllPublishedProducts}). Authoritative source once
 *      sellers upload products through the real product form.
 *   2. **Sample 2 catalogue** — the static scaffolder tool-belt demo.
 *      Preserved as a preview while the real shop surface is still
 *      filling up. Clearly labelled at the destination page.
 *
 * Eligibility is delegated to the existing
 * {@link ../commerce/eligibility} truth table so one predicate layer
 * decides what appears in each destination.
 *
 * Honesty posture
 * ---------------
 *   • Never fabricate commercial modes. Products without a saved
 *     `commercialModes` field apply `DEFAULT_COMMERCIAL_MODES`
 *     (retail-enabled-only) — which hides them from wholesale / source
 *     by design. This is the safe default; the opposite would spam
 *     wholesale buyers with retail-only listings.
 *   • Clearly tag each item's source so the UI can explain provenance
 *     ("Sample preview" vs "NEX shop").
 *   • Published + not-soft-deleted filter applied upstream so this
 *     helper cannot accidentally surface drafts.
 *   • Migration 0056 is AUTHORED but NOT APPLIED — real shop products
 *     won't carry `commercialModes` until the migration is applied and
 *     the product form writes the field. Until then, this helper is
 *     "architecture-ready"; real shops contribute zero rows to
 *     wholesale / source because retail-only is the default.
 */

import { listAllPublishedProducts } from '../data/store';
import {
  filterByDestination,
  resolveCommercialModes,
} from './eligibility';
import type { CommercialDestination } from './eligibility';
import { SAMPLE_2_PRODUCTS, type Sample2Product } from '../sample-2/catalogue';
import type { Product } from '../types';

/**
 * Discriminator on source so the UI can show a "Sample preview" badge
 * on the static demo products and a real "NEX shop" badge on the
 * server-backed rows.
 */
export type DestinationItemSource = 'nex_shop' | 'sample2_static';

export interface DestinationListingItem {
  source: DestinationItemSource;
  /** Stable id — product id for NEX shops, slug for Sample 2 static. */
  id: string;
  /** Shop-owner user id for NEX-shop rows; null for Sample 2. */
  shopUserId: string | null;
  name: string;
  tagline: string;
  priceMinor: number;
  currency: string;
  imageUrl: string | null;
  /** Radial gradient fallback for Sample 2. Null for server products. */
  gradient: string | null;
  departmentId: string | null;
  categoryId: string | null;
  /** Router destination for the item's detail page. */
  href: string;
  /** Original record — the destination page may introspect further. */
  raw: Product | Sample2Product;
}

/**
 * Normalises a server-backed {@link Product} into a
 * {@link DestinationListingItem}. The server record is the source of
 * truth for real shops.
 */
function fromServerProduct(p: Product): DestinationListingItem {
  return {
    source: 'nex_shop',
    id: p.id,
    shopUserId: p.shopUserId,
    name: p.name,
    tagline: truncate(p.description, 120),
    priceMinor: p.priceMinor,
    currency: p.currency,
    imageUrl: p.images[0] ?? null,
    gradient: null,
    departmentId: p.departmentId ?? null,
    categoryId: p.categoryId ?? null,
    // Real NEX shop → product page under the shop's public surface.
    href: `/nex-city/shop/${p.shopUserId}?product=${encodeURIComponent(p.id)}`,
    raw: p,
  };
}

/**
 * Normalises a Sample 2 catalogue entry. Sample 2 is a preview surface
 * until real shops upload products — the destination page labels it
 * "Sample preview" so the visitor sees the source honestly.
 */
function fromSample2(p: Sample2Product): DestinationListingItem {
  return {
    source: 'sample2_static',
    id: p.slug,
    shopUserId: null,
    name: p.name,
    tagline: p.tagline,
    priceMinor: p.priceMinor,
    currency: 'GBP',
    imageUrl: p.imageDataUrl ?? null,
    gradient: p.gradient,
    // Sample 2 taxonomy fields carried on owner-authored demo records,
    // not on the static scaffolder catalogue. Accept either shape.
    departmentId:
      (p as Sample2Product & { department?: string }).department ?? null,
    categoryId:
      (p as Sample2Product & { categoryId?: string }).categoryId ?? null,
    href: `/link-page/sample-2/shop/${encodeURIComponent(p.slug)}`,
    raw: p,
  };
}

function truncate(s: string, n: number): string {
  if (s.length <= n) return s;
  return `${s.slice(0, n - 1).trimEnd()}…`;
}

/**
 * Build the merged listing for a destination.
 *
 * @param destination Destination to filter for — 'retail', 'wholesale',
 *   'source', or 'find-local'. The eligibility library owns the per-
 *   destination predicate; we do not re-encode the rules here.
 * @returns Items already filtered by destination eligibility, ordered
 *   newest-first for server items and original-catalogue-order for
 *   Sample 2. Server items come first so real shops are always above
 *   the preview block.
 */
export async function buildDestinationListing(
  destination: CommercialDestination,
): Promise<DestinationListingItem[]> {
  const pass = filterByDestination(destination);

  // Real shop products — the load is safe: listAllPublishedProducts
  // already pre-filters to published & not-soft-deleted.
  let serverItems: DestinationListingItem[] = [];
  try {
    const serverProducts = await listAllPublishedProducts();
    serverItems = serverProducts.filter(pass).map(fromServerProduct);
  } catch {
    // The server store is optional during prerender in some routes;
    // fall back to an empty real-shop list rather than failing the
    // whole page. The Sample 2 preview keeps the surface usable.
    serverItems = [];
  }

  const sampleItems = SAMPLE_2_PRODUCTS.filter(pass).map(fromSample2);

  return [...serverItems, ...sampleItems];
}

/**
 * Summary card the destination page shows above the grid so visitors
 * can see *why* the listing contains what it does. Addresses the
 * recommendation to surface match provenance.
 */
export interface DestinationListingSummary {
  serverCount: number;
  sampleCount: number;
  totalCount: number;
}

export function summariseListing(
  items: DestinationListingItem[],
): DestinationListingSummary {
  let serverCount = 0;
  let sampleCount = 0;
  for (const it of items) {
    if (it.source === 'nex_shop') serverCount++;
    else sampleCount++;
  }
  return { serverCount, sampleCount, totalCount: serverCount + sampleCount };
}

/**
 * Re-export so the destination pages don't need two imports. The
 * eligibility library is still the canonical home of the shape.
 */
export { resolveCommercialModes };
export type { CommercialDestination };
