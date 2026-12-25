/**
 * NEX Live — Creator Sponsorship configuration.
 *
 * Centralises the DEMO constants that drive the Early Bird experience,
 * band thresholds, locked-commitment duration, per-post sponsor caps and
 * copy strings. The runtime reads this module instead of hardcoding
 * values inside components, so country-specific pricing and commercial
 * terms can be approved + swapped in one place later.
 *
 * All monetary figures are ILLUSTRATIVE DEMO VALUES. Currency is not
 * asserted. The owner must approve actual currency, regional pricing,
 * eligibility and commercial terms separately before any real
 * advertising sale.
 */

// ---------------------------------------------------------------------------
// Pricing — demo-only. Do not publish, charge or promise these values.
// ---------------------------------------------------------------------------

/** Performance band identifier. */
export type SponsorshipBandId =
  | 'early_bird'
  | 'growing'
  | 'strong'
  | 'established';

/** Human-readable band label used in the booking + management UI. */
export const BAND_LABEL: Record<SponsorshipBandId, string> = {
  early_bird: 'Early Bird',
  growing: 'Growing audience',
  strong: 'Strong engagement',
  established: 'Established',
};

/** Illustrative monthly rate per band. Currency NOT asserted. */
export const BAND_MONTHLY_RATE: Record<SponsorshipBandId, number> = {
  early_bird: 8_888,
  growing: 10_888,
  strong: 12_888,
  established: 15_888,
};

/** General Shop Shelf demo price — kept here so the sponsor-shelf stage
 *  reads one config module. Illustrative, not approved. */
export const DEMO_SHOP_SHELF_PRICE = 8_888;

/** Illustrative number of days a Free Shop Discovery promotion runs. */
export const FREE_DISCOVERY_DAYS = 7;

// ---------------------------------------------------------------------------
// Commitment + inventory rules.
// ---------------------------------------------------------------------------

/** Early Bird commitment duration — single 90-day locked commitment.
 *  Legacy constants: retained for back-compat with records written before
 *  the 2026-12-24 day-based sponsor-duration seal. The active UI no
 *  longer offers month packages; new bookings use `durationDays` and
 *  the SPONSOR_DURATION_* range below. */
export const EARLY_BIRD_LOCK_MONTHS = 3;
export const EARLY_BIRD_LOCK_DAYS = 90;

/**
 * Day-based sponsor-duration range (owner-sealed 2026-12-24).
 *
 * The pitch dashboard renders a +/- stepper bounded by these values.
 * The booking path accepts any integer in `[MIN, MAX]` inclusive. The
 * legacy 90-day lock remains valid — it is simply `durationDays = 90`
 * now, no longer gated behind a month package.
 */
export const SPONSOR_DURATION_MIN_DAYS = 1;
export const SPONSOR_DURATION_MAX_DAYS = 365;
export const SPONSOR_DURATION_DEFAULT_DAYS = 30;

/**
 * Sponsor pricing rate card (owner-sealed 2026-12-24).
 *
 * Projected cost for `N` verified unique viewers over the booked window:
 *
 *   cost = baseUsd + blockUsd × (ceil(N / blockSize) - 1)
 *
 * Minimum charge `minUsd` applies when `N < blockSize`. The marginal
 * price per additional block never drops below `floorPerBlockUsd`.
 *
 * The rate card is VERSIONED: the version string is recorded onto every
 * confirmed campaign so a future rate change does not retroactively
 * re-price locked bookings. The pitch dashboard labels the number as
 * "Projected unique viewers" because the underlying aggregator counts
 * daily unique viewers per creator (`DailyViewPoint.uniqueViews`), not
 * verified interactions. Callers MUST NOT re-label this estimate as
 * "interactions" unless the signal set is extended to match.
 */
export interface SponsorRateCard {
  readonly version: string;
  readonly baseUsd: number;
  readonly blockUsd: number;
  readonly blockSize: number;
  readonly minUsd: number;
  readonly floorPerBlockUsd: number;
}

export const SPONSOR_RATE_CARD_V1: SponsorRateCard = {
  version: 'v1-2026-12-24',
  baseUsd: 10,
  blockUsd: 5,
  blockSize: 100,
  minUsd: 10,
  floorPerBlockUsd: 5,
};

export const SPONSOR_CURRENT_RATE_CARD: SponsorRateCard = SPONSOR_RATE_CARD_V1;

/** Maximum concurrent sponsors per post (research-mandate seal). */
export const MAX_SPONSORS_PER_POST = 3;

/** Maximum concurrent Early Bird (unexpired) agreements per creator.
 *  Prevents a single advertiser from monopolising a creator and keeps
 *  availability visible in the UI. Configurable. */
export const MAX_ACTIVE_SPONSORS_PER_CREATOR = 3;

/** Maximum active cards in the general Shop Shelf per feed presentation. */
export const MAX_SHOP_SHELF_SLOTS = 6;

// ---------------------------------------------------------------------------
// Performance band thresholds.
//
// The band is a function of a weighted performance score (see bands.ts).
// Thresholds are illustrative demo values chosen so the Stage 8 lifecycle
// scenario runs cleanly:
//   - Day 7, 160 demo likes/shares, no enquiries   → early_bird
//   - after early enquiries + shop clicks arrive    → growing
//   - after a verified purchase lands               → strong
//   - sustained verified purchases + enquiries      → established
// ---------------------------------------------------------------------------

/** Lower bound (inclusive) of the band on the composite score. */
export const BAND_SCORE_FLOOR: Record<SponsorshipBandId, number> = {
  early_bird: 0,
  growing: 200,
  strong: 600,
  established: 1_500,
};

/**
 * Signal weights used by the pure band computer. Chosen so a creator
 * with small but commercially valuable traffic (enquiries + verified
 * purchases) outranks a creator with large passive view counts — the
 * owner's sealed Section-9 principle.
 *
 * Likes / shares / comments use diminishing-returns weighting (see
 * bands.ts) to resist bot inflation: doubling raw likes does NOT double
 * the contribution to the score.
 */
export interface BandSignalWeights {
  readonly verifiedPurchase: number;
  readonly enquiry: number;
  readonly shopClick: number;
  readonly uniqueViewer: number;
  readonly watchTimeMinute: number;
  readonly completedWatch: number;
  readonly likeDiminished: number;
  readonly shareDiminished: number;
  readonly commentDiminished: number;
}

export const DEFAULT_BAND_WEIGHTS: BandSignalWeights = {
  verifiedPurchase: 60,
  enquiry: 20,
  shopClick: 4,
  uniqueViewer: 0.5,
  watchTimeMinute: 1.5,
  completedWatch: 1,
  likeDiminished: 2,
  shareDiminished: 3,
  commentDiminished: 2.5,
};

// ---------------------------------------------------------------------------
// Copy strings — kept with config so disclosure wording is reviewable
// in one place. ASA/FTC-honest phrasing; no guaranteed-impressions
// language; honest Early Bird lock explanation.
// ---------------------------------------------------------------------------

export const SPONSORSHIP_COPY = {
  disclosure: {
    sponsoredLabel: 'Sponsored',
    sponsoredByPrefix: 'Sponsored by',
    demoBanner:
      'Development demonstration — no real campaigns, no payments, no creator payouts.',
  },
  bookingContainer: {
    heading: 'Sponsor this creator',
    subheading: 'Early Bird placement · 3-month agreement',
    pricingNote:
      'Illustrative price — currency and final pricing to be confirmed.',
    noImpressionPromise:
      'NEX does not promise a particular number of views, impressions or sales. Your placement appears alongside this creator\'s content while your agreement is active.',
    lockExplanation:
      'Your agreed monthly price is locked for the full 3-month term. If the creator\'s audience grows during this period, new sponsors pay the current rate; your Early Bird rate remains fixed until renewal.',
    noAutoRenewal:
      'No automatic renewal and no automatic charge at expiry.',
    demoCta: 'Confirm DEMO booking',
    demoReceiptLine:
      'No payment or reservation is made in this development demonstration.',
  },
  creatorAvailableForSponsorship: {
    heading: 'Available for sponsorship',
    lockHonestyLine:
      'Early Bird sponsors pay a fixed introductory rate for 3 months. If your audience grows during the period, new sponsors pay the current rate; your Early Bird sponsor keeps the agreed rate until renewal.',
  },
  shopShelf: {
    sponsoredLine: 'Sponsored · Maximum six Shop cards in this footer.',
    emptyCardInvitation: 'Advertise your Shop on NEX Live — 30 days · 8,888',
    advertiseHeading: 'Advertise on NEX Live',
  },
  freeDiscovery: {
    label: 'New on NEX',
    expiryNotice:
      'Your free discovery promotion has ended. You can explore paid promotion options when commercial advertising is approved.',
  },
} as const;

// ---------------------------------------------------------------------------
// Governance assertions — re-stated as runtime-readable facts so the UI
// can render them inside the DEMO disclosure banner without duplicating
// strings.
// ---------------------------------------------------------------------------

export const SPONSORSHIP_GOVERNANCE = {
  realPaymentsDisabled: true,
  creatorPayoutsDisabled: true,
  paymentArchitectureBlockedBy: 'stripe_indonesia_cross_border_exclusion',
  bandAdvancementDemoControlled: true,
  antiAbusePipelineShipped: false,
} as const;
