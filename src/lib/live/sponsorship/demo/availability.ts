/**
 * NEX Live Sponsorship — per-creator availability view-model.
 *
 * Joins the creator catalog (static JSON) with live campaign state from
 * the sponsorship store, producing the shape the UI renders:
 *   - current band + current monthly rate for new sponsors
 *   - active (confirmed, unexpired) locked sponsors
 *   - remaining Early Bird positions
 *
 * The campaign store remains the source of truth for availability —
 * this helper is a read-side projection. Capacity is NOT enforced here;
 * `confirmCampaign` on the store is the single authoritative check.
 */

import {
  MAX_ACTIVE_SPONSORS_PER_CREATOR,
  BAND_LABEL,
  type SponsorshipBandId,
} from '../config.ts';
import { computeBand } from '../bands.ts';
import { listCampaigns } from '../store/index.ts';
import type { EarlyBirdCreatorCampaign } from '../types.ts';
import {
  listDemoCreators,
  getDemoCreator,
  type DemoCreator,
} from './catalog.ts';

export interface ActiveLockRow {
  readonly campaignId: string;
  readonly advertiserId: string;
  readonly lockedMonthlyRate: number;
  readonly lockedBand: SponsorshipBandId;
  readonly lockedBandLabel: string;
  readonly lockedAt: string;
  readonly lockExpiresAt: string;
}

export interface CreatorAvailability {
  readonly creator: DemoCreator;
  readonly currentBand: SponsorshipBandId;
  readonly currentBandLabel: string;
  readonly currentMonthlyRate: number;
  readonly activeLockCount: number;
  readonly maxLocks: number;
  readonly remainingSlots: number;
  readonly activeLocks: readonly ActiveLockRow[];
}

function isActiveLock(
  c: EarlyBirdCreatorCampaign,
  now: Date,
): boolean {
  if (c.status !== 'confirmed') return false;
  if (!c.expiresAt) return false;
  return new Date(c.expiresAt) > now;
}

async function activeLocksFor(
  creatorId: string,
): Promise<readonly EarlyBirdCreatorCampaign[]> {
  const all = await listCampaigns();
  const now = new Date();
  return all
    .filter(
      (c): c is EarlyBirdCreatorCampaign =>
        c.kind === 'early_bird_creator' && c.creatorId === creatorId,
    )
    .filter((c) => isActiveLock(c, now));
}

function toRow(c: EarlyBirdCreatorCampaign): ActiveLockRow {
  return {
    campaignId: c.id,
    advertiserId: c.advertiserId,
    lockedMonthlyRate: c.lock.lockedMonthlyRate,
    lockedBand: c.lock.lockedBand,
    lockedBandLabel: BAND_LABEL[c.lock.lockedBand],
    lockedAt: c.lock.lockedAt,
    lockExpiresAt: c.lock.lockExpiresAt,
  };
}

export async function availabilityForCreator(
  creatorId: string,
): Promise<CreatorAvailability | undefined> {
  const creator = await getDemoCreator(creatorId);
  if (!creator) return undefined;
  const locks = await activeLocksFor(creatorId);
  const band = computeBand(creator.metrics);
  const remaining = Math.max(
    0,
    MAX_ACTIVE_SPONSORS_PER_CREATOR - locks.length,
  );
  return {
    creator,
    currentBand: band.band,
    currentBandLabel: BAND_LABEL[band.band],
    currentMonthlyRate: band.monthlyRate,
    activeLockCount: locks.length,
    maxLocks: MAX_ACTIVE_SPONSORS_PER_CREATOR,
    remainingSlots: remaining,
    activeLocks: locks.map(toRow),
  };
}

export async function availabilityIndex(): Promise<readonly CreatorAvailability[]> {
  const creators = await listDemoCreators();
  const rows: CreatorAvailability[] = [];
  for (const c of creators) {
    const row = await availabilityForCreator(c.id);
    if (row) rows.push(row);
  }
  return rows;
}
