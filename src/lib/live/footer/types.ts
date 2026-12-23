/**
 * NEX Live footer — typed surface.
 *
 * Three layers of types:
 *   1. `FooterCardView` — the pure view model a card presents (paid or
 *      organic). Produced by the loader; consumed by the renderer.
 *   2. `OrganicPlacement` / `CompletedPlacement` / `ShopExposureRecord` —
 *      the persisted shape in the footer sidecar.
 *   3. `FooterSlot` — the discriminated union emitted by `composeFooterSlots`.
 *
 * Organic placements are PHYSICALLY SEPARATE from the Batch C sponsorship
 * store. This file deliberately does NOT re-export sponsorship types.
 */

import type { FOOTER_SOURCE_ORGANIC, FOOTER_SOURCE_PAID } from './config.ts';

export type IsoTimestamp = string;

export type PlacementId = string;

/** View shape of an eligible Shop product — the one unit the renderer
 *  understands. Mock and real sources both produce this. */
export interface FooterCardView {
  readonly productId: string;
  readonly shopUserId: string;
  readonly shopDisplayName: string;
  readonly name: string;
  readonly priceMinor: number;
  readonly currency: string;
  /** Hex colour, CDN URL, or data URL — the card renders it as background.
   *  Mock catalogue uses hex until the media sublayer lands. */
  readonly landscapeImage: string;
  /** Deep link into the Shop product page, carrying the source context. */
  readonly productUrl: string;
}

/** An active organic placement — one card currently visible in rotation. */
export interface OrganicPlacement {
  readonly id: PlacementId;
  readonly productId: string;
  readonly shopUserId: string;
  /** ISO — owner-binding. Persisted per cycle, not per view. */
  readonly placementStartedAt: IsoTimestamp;
  /** startedAt + ORGANIC_WINDOW_DAYS. Never recomputed on read. */
  readonly placementExpiresAt: IsoTimestamp;
  readonly selectedBy: 'random' | 'fair-exposure-override';
  readonly __demo: true;
}

/** A placement that has left rotation. Preserved for audit + fair-exposure. */
export interface CompletedPlacement extends OrganicPlacement {
  readonly completedAt: IsoTimestamp;
  readonly completionReason:
    | 'window_expired'
    | 'product_became_ineligible'
    | 'manual_evict';
}

/** Per-shop-owner exposure state. Updated inside the serialized write. */
export interface ShopExposureRecord {
  readonly shopUserId: string;
  readonly activePlacementCount: number;
  readonly lifetimePlacementCount: number;
  readonly lastSelectedAt: IsoTimestamp | null;
}

/** Composition result — paid first, organic next, discovery sentinel last. */
export type FooterSlot =
  | {
      readonly kind: 'paid';
      readonly card: FooterCardView;
      readonly source: typeof FOOTER_SOURCE_PAID;
    }
  | {
      readonly kind: 'organic';
      readonly card: FooterCardView;
      readonly placementId: PlacementId;
      readonly source: typeof FOOTER_SOURCE_ORGANIC;
    }
  | {
      readonly kind: 'discovery';
    };

/** Sidecar shape persisted to `footer-placements.json`. */
export interface FooterPlacementStore {
  readonly schemaVersion: 1;
  activePlacements: Record<PlacementId, OrganicPlacement>;
  placementHistory: Record<PlacementId, CompletedPlacement>;
  fairExposureTally: Record<string, ShopExposureRecord>;
}
