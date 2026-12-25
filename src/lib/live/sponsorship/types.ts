/**
 * NEX Live — Creator Sponsorship + Shop Shelf + Free Discovery types.
 *
 * Single typed surface for the three advertising SKUs on NEX Live. Kept
 * under one module so the ranking function (see bands.ts + the shelf
 * ranker) can reason about mixed inventory without reaching into three
 * parallel type trees.
 *
 * All records live under the DEMO manifest. Never co-mingled with any
 * real-ads table. See `SPONSORSHIP_GOVERNANCE.realPaymentsDisabled`.
 */

import type { SponsorshipBandId } from './config.ts';

// ---------------------------------------------------------------------------
// Primitives.
// ---------------------------------------------------------------------------

/** ISO8601 timestamp string. */
export type IsoTimestamp = string;

/** Opaque creator id — reuses the demo creator registry id namespace. */
export type CreatorId = string;

/** Opaque advertiser (business) id. */
export type AdvertiserId = string;

/** Opaque campaign id. Used as the stable tie-breaker in shelf ranking. */
export type CampaignId = string;

/** Opaque shop account id. Used by Free Discovery one-promotion-per-shop
 *  eligibility check. */
export type ShopAccountId = string;

/** Opaque product id — the single featured product the advertiser pins to
 *  the Shop-card slot. */
export type ProductId = string;

// ---------------------------------------------------------------------------
// Campaign discriminator — three SKUs under one ranker.
// ---------------------------------------------------------------------------

/**
 * Campaign kind.
 *
 * - `shop_shelf`         : Paid general Shop Shelf card (30-day).
 * - `early_bird_creator` : Paid Creator Sponsorship pinned to one creator,
 *                          90-day locked commitment, banded pricing.
 * - `free_discovery`     : Unpaid introductory Shop promotion for new
 *                          shops. Shares the Shop Shelf. Labelled
 *                          `New on NEX`, never `Sponsored`.
 */
export type CampaignKind =
  | 'shop_shelf'
  | 'early_bird_creator'
  | 'free_discovery';

/**
 * Lifecycle state.
 *
 * `confirmed` is the ONLY state that occupies active inventory. It
 * requires the compound gate: payment settled AND moderation approved
 * AND campaign start reached. Free Discovery uses `confirmed` too — its
 * "payment" gate is vacuously true but moderation + eligibility + start
 * date still apply.
 */
export type CampaignStatus =
  | 'draft'
  | 'pending_payment'
  | 'pending_moderation'
  | 'scheduled'
  | 'confirmed'
  | 'expired'
  | 'cancelled'
  | 'rejected';

// ---------------------------------------------------------------------------
// Performance metrics — the only inputs to band advancement.
//
// Likes / shares / comments are deliberately present so the banding
// code stays authoritative, but they feed the score through diminishing
// returns (see bands.ts) and never through a flat multiplier.
// ---------------------------------------------------------------------------

export interface PerformanceMetrics {
  /** Count of DISTINCT viewers over the measurement window. */
  readonly uniqueViewers: number;
  /** Total watch-minutes across all viewers. */
  readonly watchTimeMinutes: number;
  /** Count of watches that reached the natural end of the piece. */
  readonly completedWatches: number;
  /** Shop-card taps attributed to the creator's content. */
  readonly shopClicks: number;
  /** Product enquiries opened into Chat from the creator's content. */
  readonly enquiries: number;
  /** Verified customer purchases attributed to the creator's content. */
  readonly verifiedPurchases: number;
  /** Raw like count. Diminishing-returns weighted. */
  readonly likes: number;
  /** Raw share count. Diminishing-returns weighted. */
  readonly shares: number;
  /** Raw comment count. Diminishing-returns weighted. */
  readonly comments: number;
}

/** Composite score + derived band, produced by `computeBand(metrics)`. */
export interface BandComputation {
  readonly score: number;
  readonly band: SponsorshipBandId;
  readonly monthlyRate: number;
}

// ---------------------------------------------------------------------------
// Early Bird lock — single 90-day commitment.
//
// The lock protects THREE things: price, placement (specific creator),
// and duration. If any of those change, the lock is broken and a new
// agreement is needed. `lockedAt` + `lockExpiresAt` make the window
// renderable in the UI without recomputation.
// ---------------------------------------------------------------------------

export interface BookingLock {
  readonly lockedAt: IsoTimestamp;
  readonly lockExpiresAt: IsoTimestamp;
  /** Monthly rate agreed at lock time. Never mutated. */
  readonly lockedMonthlyRate: number;
  /** Band at lock time — recorded for reporting, not pricing. */
  readonly lockedBand: SponsorshipBandId;
  /** The creator this lock binds to. */
  readonly lockedCreatorId: CreatorId;
}

// ---------------------------------------------------------------------------
// Campaign records — one discriminated union per kind.
// ---------------------------------------------------------------------------

/** Fields common to every campaign record. */
interface CampaignBase {
  readonly id: CampaignId;
  readonly advertiserId: AdvertiserId;
  readonly shopAccountId: ShopAccountId;
  readonly featuredProductId: ProductId;
  readonly createdAt: IsoTimestamp;
  readonly status: CampaignStatus;
  /** Written ONLY when the compound confirmed gate passes. Undefined
   *  while draft / pending / scheduled / rejected / expired. */
  readonly confirmedAt?: IsoTimestamp;
  /** Campaign window end — inclusive. */
  readonly expiresAt?: IsoTimestamp;
  /** DEMO marker. Every record in the demo manifest MUST carry this. */
  readonly __demo: true;
}

/** Shop Shelf (general) — paid 30-day placement, not pinned to a creator. */
export interface ShopShelfCampaign extends CampaignBase {
  readonly kind: 'shop_shelf';
  readonly monthlyPrice: number;
}

/**
 * Legacy sponsorship-duration unit.
 *
 * Owner-sealed 2026-12-24 (revised): the active UI is day-based (see
 * `SponsorshipDurationDays`). This type is retained ONLY for back-compat
 * with persisted records written before the day-based seal — the
 * state-machine still accepts it as a legacy input and the on-disk
 * migrator preserves the field. New callers MUST pass `durationDays`.
 *
 * Do not re-introduce month-based UI. See
 * `src/components/live/sponsorship/DurationStepper.tsx`.
 */
export type SponsorshipDurationMonths = 1 | 2 | 3;

/**
 * Supported sponsorship booking duration in days (owner-sealed 2026-12-24).
 *
 * Any integer in `[SPONSOR_DURATION_MIN_DAYS, SPONSOR_DURATION_MAX_DAYS]`.
 * The 90-day Early Bird lock remains valid — it is `durationDays = 90`.
 */
export type SponsorshipDurationDays = number;

/** Creator Sponsorship — paid locked commitment, banded pricing. The
 *  lock window is `durationDays` days. The 90-day commitment that used
 *  to be the sealed "3-month" package is now simply `durationDays: 90`.
 *
 *  `durationMonths` is retained OPTIONALLY on new records only when the
 *  booking happens to land on a multiple of 30 days AND equals one of
 *  the legacy 1/2/3 month values — this is a transition courtesy and
 *  MUST NOT be read as the active duration unit. Always prefer
 *  `durationDays`. See `persistence.ts` migrator for back-compat read
 *  rules. */
export interface EarlyBirdCreatorCampaign extends CampaignBase {
  readonly kind: 'early_bird_creator';
  readonly creatorId: CreatorId;
  readonly lock: BookingLock;
  /** Snapshot of the creator's band + score at confirmation. Reporting
   *  only — price is driven by `lock.lockedMonthlyRate`. */
  readonly creatorBandAtConfirm: SponsorshipBandId;
  /** Owner-sealed 2026-12-24 (revised): authoritative duration unit. */
  readonly durationDays: SponsorshipDurationDays;
  /** Rate-card version frozen at booking (owner-sealed 2026-12-24). */
  readonly lockedRateCardVersion: string;
  /** Legacy field — present on records written before the day-based
   *  seal, and on new records only when `durationDays` is a multiple of
   *  30 and equals 30/60/90. Optional so new 1-365 day records remain
   *  valid without it. */
  readonly durationMonths?: SponsorshipDurationMonths;
}

/** Free Discovery — unpaid 7-day Shop promotion for new shops. */
export interface FreeDiscoveryCampaign extends CampaignBase {
  readonly kind: 'free_discovery';
  /** No price field by design — reviewers must not be able to
   *  accidentally charge for a free-discovery slot. */
}

export type SponsorshipCampaign =
  | ShopShelfCampaign
  | EarlyBirdCreatorCampaign
  | FreeDiscoveryCampaign;

// ---------------------------------------------------------------------------
// Renewal — recorded so the lifecycle demo can show "at expiry, the
// current rate is offered" without reconstructing state.
// ---------------------------------------------------------------------------

export interface RenewalOffer {
  readonly forCampaignId: CampaignId;
  readonly offeredAt: IsoTimestamp;
  readonly offeredBand: SponsorshipBandId;
  readonly offeredMonthlyRate: number;
  /** Advertiser has NOT accepted — the owner principle is "no automatic
   *  renewal and no automatic charge at expiry". */
  readonly accepted: false;
}

// ---------------------------------------------------------------------------
// Demo registry types — the business + product rows the manifest exposes.
// ---------------------------------------------------------------------------

export interface DemoAdvertiserBusiness {
  readonly id: AdvertiserId;
  readonly shopAccountId: ShopAccountId;
  readonly displayName: string;
  readonly tagline: string;
  readonly cardImageUrl: string;
  readonly shopHref: string;
  readonly __demo: true;
}

export interface DemoFeaturedProduct {
  readonly id: ProductId;
  readonly advertiserId: AdvertiserId;
  readonly title: string;
  readonly priceMinor: number;
  readonly currency: string;
  readonly imageUrl: string;
  readonly __demo: true;
}

// ---------------------------------------------------------------------------
// Shelf ranking — output shape consumed by the renderer.
// ---------------------------------------------------------------------------

export interface ShelfSlot {
  readonly index: number;
  readonly campaign: SponsorshipCampaign;
  readonly label: 'Sponsored' | 'New on NEX';
}

export interface ShelfRankResult {
  readonly slots: readonly ShelfSlot[];
  /** Count of empty invitation-card slots to render (6 − paid − free). */
  readonly emptyInvitationSlots: number;
}
