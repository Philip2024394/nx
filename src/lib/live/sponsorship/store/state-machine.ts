/**
 * NEX Live — Creator Sponsorship campaign state machine.
 *
 * ──────────────────────────────────────────────────────────────────────────
 *  Single source of truth for every lifecycle transition.
 * ──────────────────────────────────────────────────────────────────────────
 *
 * Owner safeguard 2026-12-23: capacity enforcement runs INSIDE the
 * `confirmed` transition, reading limits from `../config`. No API
 * route, renderer, or test file hardcodes `6` or `3`.
 *
 * Lock immutability: once `lock.lockedMonthlyRate` is written, no
 * exported function mutates it. Renewal creates a NEW campaign at
 * the then-current rate — it does not edit the existing lock.
 *
 * Expiry + cancellation release capacity in the SAME critical section
 * as the state transition — callers wrap both in `withSerializedWrite`.
 */

import {
  BAND_MONTHLY_RATE,
  MAX_ACTIVE_SPONSORS_PER_CREATOR,
  MAX_SHOP_SHELF_SLOTS,
  SPONSOR_CURRENT_RATE_CARD,
  SPONSOR_DURATION_DEFAULT_DAYS,
  SPONSOR_DURATION_MAX_DAYS,
  SPONSOR_DURATION_MIN_DAYS,
  type SponsorshipBandId,
} from '../config.ts';
import { computeBand } from '../bands.ts';
import type {
  CampaignId,
  CampaignStatus,
  EarlyBirdCreatorCampaign,
  FreeDiscoveryCampaign,
  PerformanceMetrics,
  RenewalOffer,
  ShopShelfCampaign,
  SponsorshipCampaign,
  SponsorshipDurationDays,
  SponsorshipDurationMonths,
} from '../types.ts';
import type { SponsorshipStore } from './persistence.ts';
import { newDemoId, stampDemo } from './demo-guard.ts';

// ---------------------------------------------------------------------------
// Transition errors — distinct types so API routes can map to HTTP codes.
// ---------------------------------------------------------------------------

export class CapacityExhaustedError extends Error {
  readonly scope: 'shop_shelf' | 'creator';
  constructor(scope: 'shop_shelf' | 'creator') {
    super(`Capacity exhausted for scope: ${scope}`);
    this.name = 'CapacityExhaustedError';
    this.scope = scope;
  }
}

export class InvalidTransitionError extends Error {
  readonly from: CampaignStatus;
  readonly to: CampaignStatus;
  constructor(from: CampaignStatus, to: CampaignStatus) {
    super(`Invalid campaign transition: ${from} → ${to}`);
    this.name = 'InvalidTransitionError';
    this.from = from;
    this.to = to;
  }
}

export class CampaignNotFoundError extends Error {
  readonly id: CampaignId;
  constructor(id: CampaignId) {
    super(`Campaign not found: ${id}`);
    this.name = 'CampaignNotFoundError';
    this.id = id;
  }
}

export class LockImmutabilityError extends Error {
  constructor() {
    super('Early Bird lock values are immutable once written.');
    this.name = 'LockImmutabilityError';
  }
}

// ---------------------------------------------------------------------------
// Valid transitions.
// ---------------------------------------------------------------------------

const VALID_TRANSITIONS: Record<CampaignStatus, readonly CampaignStatus[]> = {
  // `draft → pending_moderation` represents the compound-gate step
  // "payment settled" — in the demo there is no real payment latency, so
  // the two states collapse. `pending_payment` is kept in the type so a
  // future real-payment integration can land cleanly.
  draft: ['pending_payment', 'pending_moderation', 'cancelled'],
  pending_payment: ['pending_moderation', 'cancelled'],
  pending_moderation: ['scheduled', 'rejected', 'cancelled'],
  scheduled: ['confirmed', 'cancelled'],
  confirmed: ['expired', 'cancelled'],
  expired: [],
  cancelled: [],
  rejected: [],
};

export function canTransition(
  from: CampaignStatus,
  to: CampaignStatus,
): boolean {
  return VALID_TRANSITIONS[from].includes(to);
}

// ---------------------------------------------------------------------------
// Capacity queries — read from the store, never from literals.
// ---------------------------------------------------------------------------

function countConfirmedShopShelf(store: SponsorshipStore): number {
  let count = 0;
  for (const campaign of Object.values(store.campaigns)) {
    if (
      campaign.status === 'confirmed' &&
      (campaign.kind === 'shop_shelf' || campaign.kind === 'free_discovery')
    ) {
      count += 1;
    }
  }
  return count;
}

function countConfirmedForCreator(
  store: SponsorshipStore,
  creatorId: string,
): number {
  let count = 0;
  for (const campaign of Object.values(store.campaigns)) {
    if (
      campaign.status === 'confirmed' &&
      campaign.kind === 'early_bird_creator' &&
      campaign.creatorId === creatorId
    ) {
      count += 1;
    }
  }
  return count;
}

// ---------------------------------------------------------------------------
// Draft creation.
// ---------------------------------------------------------------------------

export interface DraftShopShelfInput {
  readonly advertiserId: string;
  readonly shopAccountId: string;
  readonly featuredProductId: string;
  readonly monthlyPrice: number;
}

export function createShopShelfDraft(
  store: SponsorshipStore,
  input: DraftShopShelfInput,
  nowIso: string = new Date().toISOString(),
): ShopShelfCampaign {
  const record: ShopShelfCampaign = stampDemo({
    id: newDemoId('camp_ss'),
    kind: 'shop_shelf' as const,
    advertiserId: input.advertiserId,
    shopAccountId: input.shopAccountId,
    featuredProductId: input.featuredProductId,
    monthlyPrice: input.monthlyPrice,
    createdAt: nowIso,
    status: 'draft' as const,
  });
  store.campaigns[record.id] = record;
  return record;
}

export interface DraftEarlyBirdInput {
  readonly advertiserId: string;
  readonly shopAccountId: string;
  readonly featuredProductId: string;
  readonly creatorId: string;
  readonly creatorMetrics: PerformanceMetrics;
  /** Owner-sealed 2026-12-24 (revised): authoritative duration unit.
   *  Any integer in [SPONSOR_DURATION_MIN_DAYS, SPONSOR_DURATION_MAX_DAYS].
   *  Precedence: if present, overrides any legacy `durationMonths`. */
  readonly durationDays?: SponsorshipDurationDays;
  /** Legacy input — accepted for back-compat with pre-day-based callers.
   *  Converted to days by `× DAYS_PER_MONTH`. New callers MUST use
   *  `durationDays`. */
  readonly durationMonths?: SponsorshipDurationMonths;
}

/** Days-per-month constant used for the LEGACY `durationMonths → days`
 *  conversion. Flat 30 so lock expiry stays deterministic. */
export const DAYS_PER_MONTH = 30;

function resolveDurationDays(input: DraftEarlyBirdInput): number {
  if (input.durationDays !== undefined) {
    const d = Math.floor(input.durationDays);
    if (!Number.isFinite(d)) return SPONSOR_DURATION_DEFAULT_DAYS;
    if (d < SPONSOR_DURATION_MIN_DAYS) return SPONSOR_DURATION_MIN_DAYS;
    if (d > SPONSOR_DURATION_MAX_DAYS) return SPONSOR_DURATION_MAX_DAYS;
    return d;
  }
  if (input.durationMonths !== undefined) {
    // Legacy path: 1/2/3 months → 30/60/90 days.
    return input.durationMonths * DAYS_PER_MONTH;
  }
  return SPONSOR_DURATION_DEFAULT_DAYS;
}

function legacyMonthsFromDays(days: number): SponsorshipDurationMonths | undefined {
  // Courtesy back-fill: if days is exactly 30/60/90, also record the
  // legacy field so older readers that still look for durationMonths
  // continue to work. Anything else (e.g. 45 days) has no legacy
  // representation — leave durationMonths undefined.
  if (days === 30) return 1;
  if (days === 60) return 2;
  if (days === 90) return 3;
  return undefined;
}

export function createEarlyBirdDraft(
  store: SponsorshipStore,
  input: DraftEarlyBirdInput,
  nowIso: string = new Date().toISOString(),
): EarlyBirdCreatorCampaign {
  const { band, monthlyRate } = computeBand(input.creatorMetrics);
  const durationDays = resolveDurationDays(input);
  const legacyMonths = legacyMonthsFromDays(durationDays);
  const lockExpiresAt = new Date(
    new Date(nowIso).getTime() + durationDays * 86_400_000,
  ).toISOString();

  const record: EarlyBirdCreatorCampaign = stampDemo({
    id: newDemoId('camp_eb'),
    kind: 'early_bird_creator' as const,
    advertiserId: input.advertiserId,
    shopAccountId: input.shopAccountId,
    featuredProductId: input.featuredProductId,
    creatorId: input.creatorId,
    createdAt: nowIso,
    status: 'draft' as const,
    creatorBandAtConfirm: band,
    durationDays,
    lockedRateCardVersion: SPONSOR_CURRENT_RATE_CARD.version,
    ...(legacyMonths !== undefined ? { durationMonths: legacyMonths } : {}),
    lock: {
      lockedAt: nowIso,
      lockExpiresAt,
      lockedMonthlyRate: monthlyRate,
      lockedBand: band,
      lockedCreatorId: input.creatorId,
    },
  });
  store.campaigns[record.id] = record;
  return record;
}

export interface DraftFreeDiscoveryInput {
  readonly advertiserId: string;
  readonly shopAccountId: string;
  readonly featuredProductId: string;
}

export function createFreeDiscoveryDraft(
  store: SponsorshipStore,
  input: DraftFreeDiscoveryInput,
  nowIso: string = new Date().toISOString(),
): FreeDiscoveryCampaign {
  // Eligibility: shop account must not have had a previous free-discovery
  // campaign at any status. Owner's seal: one free promotion per account.
  for (const campaign of Object.values(store.campaigns)) {
    if (
      campaign.kind === 'free_discovery' &&
      campaign.shopAccountId === input.shopAccountId
    ) {
      throw new Error(
        `Shop account ${input.shopAccountId} has already received a free discovery promotion.`,
      );
    }
  }

  const record: FreeDiscoveryCampaign = stampDemo({
    id: newDemoId('camp_fd'),
    kind: 'free_discovery' as const,
    advertiserId: input.advertiserId,
    shopAccountId: input.shopAccountId,
    featuredProductId: input.featuredProductId,
    createdAt: nowIso,
    status: 'draft' as const,
  });
  store.campaigns[record.id] = record;
  return record;
}

// ---------------------------------------------------------------------------
// Advance transitions — payment → moderation → scheduled.
// ---------------------------------------------------------------------------

function advance(
  store: SponsorshipStore,
  id: CampaignId,
  to: CampaignStatus,
): SponsorshipCampaign {
  const existing = store.campaigns[id];
  if (!existing) throw new CampaignNotFoundError(id);
  if (!canTransition(existing.status, to)) {
    throw new InvalidTransitionError(existing.status, to);
  }
  const updated = { ...existing, status: to } as SponsorshipCampaign;
  store.campaigns[id] = updated;
  return updated;
}

export function markPaymentSettled(
  store: SponsorshipStore,
  id: CampaignId,
): SponsorshipCampaign {
  return advance(store, id, 'pending_moderation');
}

export function markModerationApproved(
  store: SponsorshipStore,
  id: CampaignId,
): SponsorshipCampaign {
  return advance(store, id, 'scheduled');
}

export function markModerationRejected(
  store: SponsorshipStore,
  id: CampaignId,
): SponsorshipCampaign {
  return advance(store, id, 'rejected');
}

// ---------------------------------------------------------------------------
// CONFIRM — the only transition that occupies inventory. Capacity check
// runs here, inside the critical section the caller establishes via
// `withSerializedWrite`.
// ---------------------------------------------------------------------------

export function confirm(
  store: SponsorshipStore,
  id: CampaignId,
  nowIso: string = new Date().toISOString(),
): SponsorshipCampaign {
  const existing = store.campaigns[id];
  if (!existing) throw new CampaignNotFoundError(id);
  if (!canTransition(existing.status, 'confirmed')) {
    throw new InvalidTransitionError(existing.status, 'confirmed');
  }

  // Capacity enforcement — read limits from config.
  if (existing.kind === 'shop_shelf' || existing.kind === 'free_discovery') {
    if (countConfirmedShopShelf(store) >= MAX_SHOP_SHELF_SLOTS) {
      throw new CapacityExhaustedError('shop_shelf');
    }
  } else if (existing.kind === 'early_bird_creator') {
    const currentForCreator = countConfirmedForCreator(
      store,
      existing.creatorId,
    );
    if (currentForCreator >= MAX_ACTIVE_SPONSORS_PER_CREATOR) {
      throw new CapacityExhaustedError('creator');
    }
  }

  // Compute an expiry window. Shop-shelf campaigns run 30 days;
  // Early-Bird creator campaigns run the full lock window.
  const nowMs = new Date(nowIso).getTime();
  const expiryMs =
    existing.kind === 'early_bird_creator'
      ? new Date(existing.lock.lockExpiresAt).getTime()
      : nowMs + 30 * 86_400_000;
  const expiresAt = new Date(expiryMs).toISOString();

  const confirmed: SponsorshipCampaign = {
    ...existing,
    status: 'confirmed',
    confirmedAt: nowIso,
    expiresAt,
  } as SponsorshipCampaign;

  store.campaigns[id] = confirmed;
  return confirmed;
}

// ---------------------------------------------------------------------------
// Expire sweep — lazy: called by the GET /list route and by the
// explicit expire-sweep endpoint. Releases capacity.
// ---------------------------------------------------------------------------

export function expireSweep(
  store: SponsorshipStore,
  nowIso: string = new Date().toISOString(),
): readonly CampaignId[] {
  const nowMs = new Date(nowIso).getTime();
  const expired: CampaignId[] = [];
  for (const [id, campaign] of Object.entries(store.campaigns)) {
    if (
      campaign.status === 'confirmed' &&
      campaign.expiresAt &&
      new Date(campaign.expiresAt).getTime() <= nowMs
    ) {
      store.campaigns[id] = {
        ...campaign,
        status: 'expired',
      } as SponsorshipCampaign;
      expired.push(id);
    }
  }
  return expired;
}

// ---------------------------------------------------------------------------
// Cancel — releases capacity.
// ---------------------------------------------------------------------------

export function cancel(
  store: SponsorshipStore,
  id: CampaignId,
): SponsorshipCampaign {
  const existing = store.campaigns[id];
  if (!existing) throw new CampaignNotFoundError(id);
  if (!canTransition(existing.status, 'cancelled')) {
    throw new InvalidTransitionError(existing.status, 'cancelled');
  }
  const cancelled = {
    ...existing,
    status: 'cancelled' as const,
  } as SponsorshipCampaign;
  store.campaigns[id] = cancelled;
  return cancelled;
}

// ---------------------------------------------------------------------------
// Renewal — creates a non-accepted RenewalOffer. The owner principle is
// "no automatic renewal and no automatic charge at expiry" — the offer
// records the then-current rate, but the advertiser must create a NEW
// campaign draft to actually re-book.
// ---------------------------------------------------------------------------

export function createRenewalOffer(
  store: SponsorshipStore,
  forCampaignId: CampaignId,
  currentCreatorMetrics: PerformanceMetrics,
  nowIso: string = new Date().toISOString(),
): RenewalOffer {
  const campaign = store.campaigns[forCampaignId];
  if (!campaign) throw new CampaignNotFoundError(forCampaignId);
  if (campaign.kind !== 'early_bird_creator') {
    throw new Error(
      `Renewal offers only apply to Early Bird Creator campaigns. Got kind=${campaign.kind}.`,
    );
  }
  const { band } = computeBand(currentCreatorMetrics);
  const offer: RenewalOffer = {
    forCampaignId,
    offeredAt: nowIso,
    offeredBand: band,
    offeredMonthlyRate: BAND_MONTHLY_RATE[band],
    accepted: false,
  };
  store.renewalOffers[forCampaignId] = offer;
  return offer;
}

// ---------------------------------------------------------------------------
// Lock immutability guard — exported for unit tests. There is NO
// supported code path that mutates `lock.lockedMonthlyRate`.
// ---------------------------------------------------------------------------

export function assertLockUnchanged(
  before: EarlyBirdCreatorCampaign,
  after: EarlyBirdCreatorCampaign,
): void {
  if (
    before.lock.lockedMonthlyRate !== after.lock.lockedMonthlyRate ||
    before.lock.lockedAt !== after.lock.lockedAt ||
    before.lock.lockExpiresAt !== after.lock.lockExpiresAt ||
    before.lock.lockedBand !== after.lock.lockedBand ||
    before.lock.lockedCreatorId !== after.lock.lockedCreatorId
  ) {
    throw new LockImmutabilityError();
  }
}

// ---------------------------------------------------------------------------
// Pricing introspection — "new sponsor sees current price, locked
// sponsor retains agreed price" is a single list call.
// ---------------------------------------------------------------------------

export interface CurrentVsLockedPricingRow {
  readonly campaignId: CampaignId;
  readonly creatorId: string;
  readonly lockedMonthlyRate: number;
  readonly lockedBand: SponsorshipBandId;
  readonly currentBand: SponsorshipBandId;
  readonly currentMonthlyRate: number;
}

export function pricingForCreator(
  store: SponsorshipStore,
  creatorId: string,
  currentMetrics: PerformanceMetrics,
): readonly CurrentVsLockedPricingRow[] {
  const { band: currentBand, monthlyRate: currentMonthlyRate } =
    computeBand(currentMetrics);
  const rows: CurrentVsLockedPricingRow[] = [];
  for (const campaign of Object.values(store.campaigns)) {
    if (
      campaign.kind === 'early_bird_creator' &&
      campaign.status === 'confirmed' &&
      campaign.creatorId === creatorId
    ) {
      rows.push({
        campaignId: campaign.id,
        creatorId,
        lockedMonthlyRate: campaign.lock.lockedMonthlyRate,
        lockedBand: campaign.lock.lockedBand,
        currentBand,
        currentMonthlyRate,
      });
    }
  }
  return rows;
}
