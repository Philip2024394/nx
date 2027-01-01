/**
 * NEX Find It — discovery adapters.
 *
 * Owner-sealed 2027-01-01. One Find It matching engine, many content
 * sources. Each adapter implements the same {@link FindItCatalogueAdapter}
 * shape so new content types (menus, service listings, digital goods)
 * can light up without duplicating the matcher.
 *
 * Today's wiring:
 *   • `sample2ProductAdapter` — fully implemented. Reads effective
 *     Sample 2 catalogue and exposes each product as a typed candidate.
 *   • `menuAdapter`, `serviceAdapter`, `digitalAdapter` — present but
 *     **unwired**: `list()` returns []. This is deliberate. The specs
 *     for these content types exist (confirmed by repo recon — see
 *     `src/lib/products/catalogue/specs/{food-delivery-restaurants,
 *     services-marketplace,digital-products-software}.ts`) but none of
 *     them have a concrete authoritative listing store yet. Returning
 *     [] is honest — it surfaces zero matches rather than fabricating.
 *
 * When the real menu / service / digital stores arrive, their adapters
 * just swap `list()` for the real read. Matcher and UI don't change.
 */

import type {
  CommercialDestination,
  FindItCandidate,
} from './matching';
import type { FindItDetail } from './types';
import {
  destinationsForProduct,
  isEligibleForDropship,
  isEligibleForPrivateLabel,
  isEligibleForRetail,
  isEligibleForWholesale,
} from '../commerce/eligibility';
import {
  SAMPLE_2_PRODUCTS,
  type Sample2Product,
} from '../sample-2/catalogue';

/**
 * Some Sample 2 products — the owner-authored ones — carry a
 * department/categoryId taxonomy id lifted from the NX Shop sealed
 * taxonomy (see {@link ../products/catalogue/departments.ts}). The
 * static scaffolder catalogue doesn't, hence these fields are optional
 * at the adapter boundary rather than on {@link Sample2Product} itself.
 */
type Sample2ProductWithTaxonomy = Sample2Product & {
  readonly department?: string;
  readonly categoryId?: string;
};

/* ─── Adapter contract ─────────────────────────────────────────── */

export interface FindItCatalogueAdapter {
  /** Stable identifier for the adapter — surfaces in telemetry. */
  source: FindItCandidate['source'];
  /**
   * Narrows the candidate pool for a given request. Must be a pure
   * function — side-effect-free — so the matcher can be tested
   * without mocking storage.
   */
  list(detail: FindItDetail): FindItCandidate[];
}

/* ─── Sample 2 — the one fully-wired adapter today ─────────────── */

/**
 * Build a Sample 2 product adapter over the given product list. The
 * matcher passes only products that are destination-eligible for the
 * request kind — we never leak a retail-only product into a wholesale
 * Find It.
 */
export function createSample2ProductAdapter(
  catalogue: readonly Sample2Product[] = SAMPLE_2_PRODUCTS,
): FindItCatalogueAdapter {
  return {
    source: 'sample2_product',
    list(detail) {
      const requiredDest = destinationForKind(detail.kind);
      if (requiredDest === null) return [];

      const candidates: FindItCandidate[] = [];
      for (const raw of catalogue) {
        const p = raw as Sample2ProductWithTaxonomy;
        const destinations = destinationsForProduct(p);
        // Never leak a product into a destination it doesn't support.
        if (!destinations.includes(requiredDest)) continue;
        // Specific per-kind hard gates beyond destination membership.
        if (requiredDest === 'retail' && !isEligibleForRetail(p)) continue;
        if (requiredDest === 'wholesale' && !isEligibleForWholesale(p)) continue;
        if (requiredDest === 'source') {
          // 'source' means dropship OR private label — the caller
          // decides which one matters for the request.
          if (!isEligibleForDropship(p) && !isEligibleForPrivateLabel(p)) {
            continue;
          }
        }
        candidates.push({
          source: 'sample2_product',
          id: p.slug,
          /**
           * Sample 2 today = single owner per Link Page. This is the
           * business-ref shape the inbox code reads. When multi-shop
           * lands, the adapter swaps this for the real business id.
           */
          businessRef: 'sample-2',
          title: p.name,
          description: p.tagline,
          country: null, // Sample 2 has no country on product yet.
          priceMinor: p.priceMinor,
          currency: 'GBP',
          departmentId: p.department,
          categoryId: p.categoryId,
          /**
           * Attributes lifted from the product record so the matcher
           * can score them without a second read.
           */
          attributes: {
            features: p.features,
          },
          raw: p,
        });
      }
      return candidates;
    },
  };
}

/** Kind → required destination. `null` ⇒ adapter skipped for that kind. */
function destinationForKind(
  kind: FindItDetail['kind'],
): CommercialDestination | null {
  switch (kind) {
    case 'product':
      return 'retail';
    case 'wholesale':
      return 'wholesale';
    case 'custom':
      return 'source';
    // Food/service/digital don't live in the product catalogue.
    case 'food':
    case 'service':
    case 'digital':
      return null;
  }
}

/* ─── Not-yet-wired adapters — honest zero results ─────────────── */

/**
 * Menu-item adapter.
 *
 * Status: **unwired** (no authoritative menu-item store exists). The
 * food-delivery-restaurants category spec exists, but actual menu-item
 * records are not a persisted entity in this repo today. Returning []
 * tells the matcher "no candidates" honestly. When the real menu
 * store lands, replace the body of `list()` with the real query.
 */
export const menuAdapter: FindItCatalogueAdapter = {
  source: 'menu_item',
  list(detail) {
    // Deliberate no-op. Guard against accidental calls from a
    // mistyped request kind.
    if (detail.kind !== 'food') return [];
    return [];
  },
};

/**
 * Service-listing adapter. Same unwired status — services category
 * spec exists, no authoritative listing store yet.
 */
export const serviceAdapter: FindItCatalogueAdapter = {
  source: 'service_listing',
  list(detail) {
    if (detail.kind !== 'service') return [];
    return [];
  },
};

/**
 * Digital-listing adapter. Same unwired status.
 */
export const digitalAdapter: FindItCatalogueAdapter = {
  source: 'digital_listing',
  list(detail) {
    if (detail.kind !== 'digital') return [];
    return [];
  },
};

/**
 * Convenience — the default adapter set used by the server-side
 * matching entry point. Ordered so that fully-wired adapters come
 * first, which keeps the match ordering stable once other adapters
 * light up.
 */
export function defaultAdapters(): FindItCatalogueAdapter[] {
  return [
    createSample2ProductAdapter(),
    menuAdapter,
    serviceAdapter,
    digitalAdapter,
  ];
}

/** Honest "is this adapter live yet?" signal surfaced in the UI. */
export function adapterIsLive(source: FindItCandidate['source']): boolean {
  return source === 'sample2_product';
}
