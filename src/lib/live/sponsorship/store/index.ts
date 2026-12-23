/**
 * NEX Live — Creator Sponsorship store public API.
 *
 * API routes and the CLI harness import from here. Direct imports of
 * `./persistence` or `./state-machine` from outside `store/` are
 * discouraged — they bypass the serialized-write envelope that every
 * state transition relies on.
 *
 * Every write helper here:
 *   1. Calls `requireDemoMode()` first (safeguard 2 — server enforces).
 *   2. Runs the state transition inside `withSerializedWrite()`
 *      (safeguard 3 — atomic from the single process's perspective).
 *   3. Returns the full written record (safeguard 4 — persisted-record
 *      evidence, not `{ok:true}`).
 */

import {
  withSerializedWrite,
  readSnapshot,
  ensureLoaded,
  sponsorshipDataFilePath,
  __resetInMemoryForTests,
  type SponsorshipStore,
} from './persistence.ts';
import {
  requireDemoMode,
  sanitiseIncomingPayload,
  selectDemoRecords,
  selectNonDemoRecords,
} from './demo-guard.ts';
import {
  cancel as smCancel,
  confirm as smConfirm,
  createEarlyBirdDraft,
  createFreeDiscoveryDraft,
  createShopShelfDraft,
  createRenewalOffer,
  expireSweep as smExpireSweep,
  markModerationApproved,
  markModerationRejected,
  markPaymentSettled,
  pricingForCreator,
  type DraftEarlyBirdInput,
  type DraftFreeDiscoveryInput,
  type DraftShopShelfInput,
} from './state-machine.ts';
import type {
  CampaignId,
  EarlyBirdCreatorCampaign,
  FreeDiscoveryCampaign,
  PerformanceMetrics,
  RenewalOffer,
  ShopShelfCampaign,
  SponsorshipCampaign,
} from '../types.ts';

// ---------------------------------------------------------------------------
// Reads.
// ---------------------------------------------------------------------------

export async function listCampaigns(): Promise<readonly SponsorshipCampaign[]> {
  requireDemoMode();
  const snapshot = await readSnapshot();
  return Object.values(snapshot.campaigns);
}

export async function getCampaign(
  id: CampaignId,
): Promise<SponsorshipCampaign | undefined> {
  requireDemoMode();
  const snapshot = await readSnapshot();
  return snapshot.campaigns[id];
}

export async function listRenewalOffers(): Promise<readonly RenewalOffer[]> {
  requireDemoMode();
  const snapshot = await readSnapshot();
  return Object.values(snapshot.renewalOffers);
}

export async function pricingSummaryForCreator(
  creatorId: string,
  currentMetrics: PerformanceMetrics,
) {
  requireDemoMode();
  const snapshot = await readSnapshot();
  return pricingForCreator(snapshot, creatorId, currentMetrics);
}

// ---------------------------------------------------------------------------
// Writes — each inside the serialized-write envelope.
// ---------------------------------------------------------------------------

export async function bookShopShelf(
  rawInput: unknown,
): Promise<ShopShelfCampaign> {
  requireDemoMode();
  const input = sanitiseIncomingPayload(
    (rawInput ?? {}) as Record<string, unknown>,
  ) as unknown as DraftShopShelfInput;
  return withSerializedWrite((store) =>
    createShopShelfDraft(store as SponsorshipStore, input),
  );
}

export async function bookEarlyBirdCreator(
  rawInput: unknown,
): Promise<EarlyBirdCreatorCampaign> {
  requireDemoMode();
  const input = sanitiseIncomingPayload(
    (rawInput ?? {}) as Record<string, unknown>,
  ) as unknown as DraftEarlyBirdInput;
  return withSerializedWrite((store) =>
    createEarlyBirdDraft(store as SponsorshipStore, input),
  );
}

export async function bookFreeDiscovery(
  rawInput: unknown,
): Promise<FreeDiscoveryCampaign> {
  requireDemoMode();
  const input = sanitiseIncomingPayload(
    (rawInput ?? {}) as Record<string, unknown>,
  ) as unknown as DraftFreeDiscoveryInput;
  return withSerializedWrite((store) =>
    createFreeDiscoveryDraft(store as SponsorshipStore, input),
  );
}

export async function settlePayment(
  id: CampaignId,
): Promise<SponsorshipCampaign> {
  requireDemoMode();
  return withSerializedWrite((store) => markPaymentSettled(store, id));
}

export async function approveModeration(
  id: CampaignId,
): Promise<SponsorshipCampaign> {
  requireDemoMode();
  return withSerializedWrite((store) => markModerationApproved(store, id));
}

export async function rejectModeration(
  id: CampaignId,
): Promise<SponsorshipCampaign> {
  requireDemoMode();
  return withSerializedWrite((store) => markModerationRejected(store, id));
}

export async function confirmCampaign(
  id: CampaignId,
): Promise<SponsorshipCampaign> {
  requireDemoMode();
  return withSerializedWrite((store) => smConfirm(store, id));
}

export async function cancelCampaign(
  id: CampaignId,
): Promise<SponsorshipCampaign> {
  requireDemoMode();
  return withSerializedWrite((store) => smCancel(store, id));
}

export async function sweepExpiredCampaigns(): Promise<readonly CampaignId[]> {
  requireDemoMode();
  return withSerializedWrite((store) => smExpireSweep(store));
}

export async function offerRenewal(
  forCampaignId: CampaignId,
  currentMetrics: PerformanceMetrics,
): Promise<RenewalOffer> {
  requireDemoMode();
  return withSerializedWrite((store) =>
    createRenewalOffer(store, forCampaignId, currentMetrics),
  );
}

// ---------------------------------------------------------------------------
// Demo-scoped reset — the predicate is enforced server-side here.
// ---------------------------------------------------------------------------

export interface ResetReport {
  readonly deletedCampaigns: readonly string[];
  readonly deletedRenewals: readonly string[];
  readonly deletedAdvertisers: readonly string[];
  readonly deletedProducts: readonly string[];
  readonly preservedNonDemoCount: number;
}

export async function resetDemoRecords(): Promise<ResetReport> {
  requireDemoMode();
  return withSerializedWrite((store) => {
    // Predicate check: refuse to reset if any non-demo record is
    // somehow present in the sponsorship store. This guards against a
    // future bug silently wiping real data.
    const nonDemoCampaigns = selectNonDemoRecords(store.campaigns);
    const nonDemoAdvertisers = selectNonDemoRecords(store.advertisers);
    const nonDemoProducts = selectNonDemoRecords(store.featuredProducts);
    const nonDemoCount =
      Object.keys(nonDemoCampaigns).length +
      Object.keys(nonDemoAdvertisers).length +
      Object.keys(nonDemoProducts).length;
    if (nonDemoCount > 0) {
      throw new Error(
        `Refusing to reset: ${nonDemoCount} non-demo record(s) detected in sponsorship store.`,
      );
    }

    const demoCampaigns = Object.keys(selectDemoRecords(store.campaigns));
    const demoAdvertisers = Object.keys(selectDemoRecords(store.advertisers));
    const demoProducts = Object.keys(
      selectDemoRecords(store.featuredProducts),
    );
    const demoRenewals = Object.keys(store.renewalOffers); // keyed by
    // campaignId, which is demo-prefixed by construction.

    for (const id of demoCampaigns) delete store.campaigns[id];
    for (const id of demoAdvertisers) delete store.advertisers[id];
    for (const id of demoProducts) delete store.featuredProducts[id];
    for (const id of demoRenewals) delete store.renewalOffers[id];

    return {
      deletedCampaigns: demoCampaigns,
      deletedRenewals: demoRenewals,
      deletedAdvertisers: demoAdvertisers,
      deletedProducts: demoProducts,
      preservedNonDemoCount: 0,
    };
  });
}

// ---------------------------------------------------------------------------
// Re-exports for consumers.
// ---------------------------------------------------------------------------

export {
  ensureLoaded,
  sponsorshipDataFilePath,
  __resetInMemoryForTests,
  type SponsorshipStore,
};
