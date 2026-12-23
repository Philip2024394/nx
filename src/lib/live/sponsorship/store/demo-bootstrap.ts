/**
 * NEX Live — Creator Sponsorship demo bootstrap.
 *
 * Idempotently seeds the Sarah pre-existing locked Early Bird agreement
 * so the first visit to the booking UI already shows the locked-vs-current
 * contrast (owner's "central commercial proposition" demo case).
 *
 * Only runs when:
 *   - `isDemoEnabled()` is true (NEX_LIVE_DEMO=1)
 *   - The sponsorship store has NO confirmed early_bird_creator campaigns
 *     for `demo_creator_sarah` already.
 *
 * Re-callable: safe to invoke on every page load; no-ops if the seed
 * record is already present. Does NOT touch non-demo records (the store
 * layer enforces this invariant anyway).
 *
 * This file is a DEMO FIXTURE. It is not part of the production campaign
 * surface. A real sponsorship booking goes through the full state machine
 * from the UI — this helper just creates one pre-existing confirmed
 * record so the renewal + locked-rate demo doesn't require operator setup.
 */

import { isDemoEnabled } from '../../demo/enabled.ts';
import { listCampaigns } from './index.ts';
import { withSerializedWrite } from './persistence.ts';
import {
  createEarlyBirdDraft,
  markPaymentSettled,
  markModerationApproved,
  confirm as smConfirm,
} from './state-machine.ts';
import type { PerformanceMetrics } from '../types.ts';

// Sarah's SEED metrics at the moment her original advertiser (Studio North)
// booked her — low enough to land in `early_bird` band.
const SARAH_SEED_METRICS: PerformanceMetrics = {
  uniqueViewers: 10,
  watchTimeMinutes: 2,
  completedWatches: 1,
  shopClicks: 0,
  enquiries: 0,
  verifiedPurchases: 0,
  likes: 5,
  shares: 0,
  comments: 0,
};

export interface SeedReport {
  readonly seeded: boolean;
  readonly reason: string;
  readonly campaignId?: string;
}

/**
 * Idempotently create the pre-existing locked Sarah × Studio North
 * Early Bird campaign.
 */
export async function ensureDemoSeed(): Promise<SeedReport> {
  if (!isDemoEnabled()) {
    return { seeded: false, reason: 'NEX_LIVE_DEMO is not enabled' };
  }

  // Short-circuit if Studio North already has a confirmed sponsorship
  // of Sarah. We identify by (advertiserId, creatorId) rather than a
  // deterministic id because ids carry a timestamp + random suffix.
  const existing = await listCampaigns();
  const alreadySeeded = existing.find(
    (c) =>
      c.kind === 'early_bird_creator' &&
      c.advertiserId === 'demo_adv_studio' &&
      c.creatorId === 'demo_creator_sarah' &&
      (c.status === 'confirmed' ||
        c.status === 'draft' ||
        c.status === 'pending_payment' ||
        c.status === 'pending_moderation'),
  );
  if (alreadySeeded) {
    return {
      seeded: false,
      reason: 'Sarah seed campaign already present',
      campaignId: alreadySeeded.id,
    };
  }

  // Create draft → settle → approve → confirm inside a single serialized
  // transaction so the UI never observes a half-written seed record.
  const confirmed = await withSerializedWrite(async (store) => {
    const draft = createEarlyBirdDraft(store, {
      advertiserId: 'demo_adv_studio',
      shopAccountId: 'demo_shop_studio',
      featuredProductId: 'demo_prod_studio_poster',
      creatorId: 'demo_creator_sarah',
      creatorMetrics: SARAH_SEED_METRICS,
    });
    markPaymentSettled(store, draft.id);
    markModerationApproved(store, draft.id);
    return smConfirm(store, draft.id);
  });

  return {
    seeded: true,
    reason: 'Sarah × Studio North locked Early Bird written',
    campaignId: confirmed.id,
  };
}
