/**
 * NEX Live — Creator Sponsorship store tests.
 *
 * Covers every owner-named commercial rule from the 2026-12-23
 * seven-corrections directive:
 *
 *   (a) MAX_SHOP_SHELF_SLOTS capacity respected
 *   (b) MAX_ACTIVE_SPONSORS_PER_CREATOR capacity respected
 *   (c) 3-month price locks immutable (no mutation path)
 *   (d) cancellation releases capacity
 *   (e) expiry releases capacity
 *   (f) renewal requires explicit confirmation (no auto-charge / no auto-renew)
 *   (g) new sponsor sees current price; locked sponsor retains agreed price
 *   (h) reset cannot touch non-demo records
 *   (i) concurrent confirmations — exactly one wins the last slot
 *   (j) client-supplied `__demo` is stripped server-side
 *
 * Every test reads capacity limits from `../config`, never from literals.
 */
import { test, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Point the module at a throwaway path BEFORE importing anything that
// loads the sidecar. Each test resets the in-memory singleton.
const TMP_DIR = mkdtempSync(join(tmpdir(), 'nex-sponsorship-test-'));
process.env.NEX_LIVE_SPONSORSHIP_DATA_FILE = join(TMP_DIR, 'sponsorship.json');
process.env.NEX_LIVE_DEMO = '1';

const storeModule = await import('./index.ts');
const persistence = await import('./persistence.ts');
const demoGuard = await import('./demo-guard.ts');
const stateMachine = await import('./state-machine.ts');
const config = await import('../config.ts');
const bands = await import('../bands.ts');

const {
  bookShopShelf,
  bookEarlyBirdCreator,
  bookFreeDiscovery,
  settlePayment,
  approveModeration,
  confirmCampaign,
  cancelCampaign,
  sweepExpiredCampaigns,
  offerRenewal,
  resetDemoRecords,
  pricingSummaryForCreator,
  listCampaigns,
} = storeModule;

const { __resetInMemoryForTests } = persistence;
const { sanitiseIncomingPayload, DemoModeDisabledError } = demoGuard;
const { CapacityExhaustedError, LockImmutabilityError, assertLockUnchanged } =
  stateMachine;
const {
  MAX_SHOP_SHELF_SLOTS,
  MAX_ACTIVE_SPONSORS_PER_CREATOR,
  BAND_MONTHLY_RATE,
  BAND_SCORE_FLOOR,
} = config;
const { computeBand } = bands;

// Shared fixtures.
const zeroMetrics = {
  uniqueViewers: 0,
  watchTimeMinutes: 0,
  completedWatches: 0,
  shopClicks: 0,
  enquiries: 0,
  verifiedPurchases: 0,
  likes: 0,
  shares: 0,
  comments: 0,
};

// Metrics with enough verified purchases + enquiries to push the band
// above `growing`. Numbers chosen from `BAND_SCORE_FLOOR` to be
// config-driven, not magic.
function metricsAtOrAbove(band: 'growing' | 'strong' | 'established') {
  const target = BAND_SCORE_FLOOR[band];
  // A single verified purchase is worth 60; dial that until we clear
  // the floor by at least 10%.
  const purchases = Math.ceil((target * 1.1) / 60);
  return { ...zeroMetrics, verifiedPurchases: purchases };
}

async function freshBookingShopShelf(index = 0) {
  const draft = await bookShopShelf({
    kind: 'shop_shelf',
    advertiserId: `demo_adv_${index}`,
    shopAccountId: `demo_shop_${index}`,
    featuredProductId: `demo_prod_${index}`,
    monthlyPrice: config.DEMO_SHOP_SHELF_PRICE,
  });
  await settlePayment(draft.id);
  await approveModeration(draft.id);
  return draft;
}

async function freshConfirmedShopShelf(index = 0) {
  const draft = await freshBookingShopShelf(index);
  const confirmed = await confirmCampaign(draft.id);
  return confirmed;
}

async function freshConfirmedEarlyBird(
  creatorId: string,
  index = 0,
  metrics = zeroMetrics,
) {
  const draft = await bookEarlyBirdCreator({
    kind: 'early_bird_creator',
    advertiserId: `demo_adv_eb_${index}`,
    shopAccountId: `demo_shop_eb_${index}`,
    featuredProductId: `demo_prod_eb_${index}`,
    creatorId,
    creatorMetrics: metrics,
  });
  await settlePayment(draft.id);
  await approveModeration(draft.id);
  return confirmCampaign(draft.id);
}

before(() => {
  // Deferred cleanup — Node runs afterAll-style by shutdown. We use
  // process-exit instead so Windows tmp handles release.
  process.on('exit', () => {
    try {
      rmSync(TMP_DIR, { recursive: true, force: true });
    } catch {
      // best-effort
    }
  });
});

beforeEach(() => {
  __resetInMemoryForTests();
});

// ---------------------------------------------------------------------------
// (j) Client-supplied __demo is stripped server-side.
// ---------------------------------------------------------------------------

test('(j) sanitiseIncomingPayload strips client-supplied __demo and id', () => {
  const input = {
    kind: 'shop_shelf',
    advertiserId: 'demo_a',
    shopAccountId: 'demo_s',
    featuredProductId: 'demo_p',
    monthlyPrice: 8888,
    __demo: false, // client tries to turn this into a real record
    id: 'real_record_42', // client tries to control the id
  };
  const sanitised = sanitiseIncomingPayload(input);
  assert.equal((sanitised as { __demo?: unknown }).__demo, undefined);
  assert.equal((sanitised as { id?: unknown }).id, undefined);
});

test('(j) server-assigned record carries __demo:true and demo_ id prefix', async () => {
  const campaign = await bookShopShelf({
    kind: 'shop_shelf',
    advertiserId: 'demo_a',
    shopAccountId: 'demo_s',
    featuredProductId: 'demo_p',
    monthlyPrice: config.DEMO_SHOP_SHELF_PRICE,
    __demo: 'liar', // still stripped
    id: 'attempted_real_id',
  });
  assert.equal(campaign.__demo, true);
  assert.match(campaign.id, /^demo_camp_ss_/);
  assert.notEqual(campaign.id, 'attempted_real_id');
});

test('(j) requireDemoMode refuses when NEX_LIVE_DEMO is not 1', async () => {
  const prior = process.env.NEX_LIVE_DEMO;
  process.env.NEX_LIVE_DEMO = '0';
  try {
    await assert.rejects(
      () =>
        bookShopShelf({
          kind: 'shop_shelf',
          advertiserId: 'demo_a',
          shopAccountId: 'demo_s',
          featuredProductId: 'demo_p',
          monthlyPrice: config.DEMO_SHOP_SHELF_PRICE,
        }),
      DemoModeDisabledError,
    );
  } finally {
    process.env.NEX_LIVE_DEMO = prior;
  }
});

// ---------------------------------------------------------------------------
// (a) MAX_SHOP_SHELF_SLOTS capacity.
// ---------------------------------------------------------------------------

test('(a) cannot confirm more than MAX_SHOP_SHELF_SLOTS shop shelf campaigns', async () => {
  // Fill the shelf.
  for (let i = 0; i < MAX_SHOP_SHELF_SLOTS; i++) {
    const confirmed = await freshConfirmedShopShelf(i);
    assert.equal(confirmed.status, 'confirmed');
  }
  // The (max+1)-th draft can be prepared but not confirmed.
  const draft = await freshBookingShopShelf(MAX_SHOP_SHELF_SLOTS);
  await assert.rejects(() => confirmCampaign(draft.id), CapacityExhaustedError);
});

// ---------------------------------------------------------------------------
// (b) MAX_ACTIVE_SPONSORS_PER_CREATOR capacity.
// ---------------------------------------------------------------------------

test('(b) cannot confirm more than MAX_ACTIVE_SPONSORS_PER_CREATOR for one creator', async () => {
  const creatorId = 'demo_creator_sarah';
  for (let i = 0; i < MAX_ACTIVE_SPONSORS_PER_CREATOR; i++) {
    const confirmed = await freshConfirmedEarlyBird(creatorId, i);
    assert.equal(confirmed.status, 'confirmed');
  }
  // The (max+1)-th draft can be prepared but not confirmed.
  const draft = await bookEarlyBirdCreator({
    kind: 'early_bird_creator',
    advertiserId: 'demo_adv_eb_overflow',
    shopAccountId: 'demo_shop_eb_overflow',
    featuredProductId: 'demo_prod_eb_overflow',
    creatorId,
    creatorMetrics: zeroMetrics,
  });
  await settlePayment(draft.id);
  await approveModeration(draft.id);
  await assert.rejects(() => confirmCampaign(draft.id), CapacityExhaustedError);
});

// ---------------------------------------------------------------------------
// (c) Lock immutability.
// ---------------------------------------------------------------------------

test('(c) 3-month price locks are immutable after draft creation', async () => {
  const draft = await bookEarlyBirdCreator({
    kind: 'early_bird_creator',
    advertiserId: 'demo_adv_lock',
    shopAccountId: 'demo_shop_lock',
    featuredProductId: 'demo_prod_lock',
    creatorId: 'demo_creator_lock',
    creatorMetrics: zeroMetrics,
  });
  const originalRate = draft.lock.lockedMonthlyRate;
  await settlePayment(draft.id);
  await approveModeration(draft.id);
  const confirmed = await confirmCampaign(draft.id);
  assert.equal(confirmed.kind, 'early_bird_creator');
  if (confirmed.kind !== 'early_bird_creator') return;
  assert.equal(confirmed.lock.lockedMonthlyRate, originalRate);
  // Trying to mutate through the transition machinery must fail the
  // assertion helper.
  assert.throws(
    () =>
      assertLockUnchanged(draft, {
        ...confirmed,
        lock: {
          ...confirmed.lock,
          lockedMonthlyRate: originalRate + 1,
        },
      }),
    LockImmutabilityError,
  );
});

test('(c) lock price reflects the band computed at draft time, not render time', async () => {
  const atGrowing = metricsAtOrAbove('growing');
  const draft = await bookEarlyBirdCreator({
    kind: 'early_bird_creator',
    advertiserId: 'demo_adv_band',
    shopAccountId: 'demo_shop_band',
    featuredProductId: 'demo_prod_band',
    creatorId: 'demo_creator_band',
    creatorMetrics: atGrowing,
  });
  const expected = computeBand(atGrowing);
  assert.equal(draft.lock.lockedBand, expected.band);
  assert.equal(draft.lock.lockedMonthlyRate, expected.monthlyRate);
});

// ---------------------------------------------------------------------------
// (d) Cancellation releases capacity.
// ---------------------------------------------------------------------------

test('(d) cancelling a confirmed shelf campaign lets the next draft confirm', async () => {
  const filled: string[] = [];
  for (let i = 0; i < MAX_SHOP_SHELF_SLOTS; i++) {
    const c = await freshConfirmedShopShelf(i);
    filled.push(c.id);
  }
  // Prepare an overflow draft; confirm must fail.
  const overflowDraft = await freshBookingShopShelf(MAX_SHOP_SHELF_SLOTS);
  await assert.rejects(
    () => confirmCampaign(overflowDraft.id),
    CapacityExhaustedError,
  );
  // Cancel one of the confirmed campaigns.
  const victimId = filled[0];
  if (typeof victimId !== 'string') throw new Error('expected a filled id');
  await cancelCampaign(victimId);
  // Overflow draft now confirms successfully.
  const confirmed = await confirmCampaign(overflowDraft.id);
  assert.equal(confirmed.status, 'confirmed');
});

// ---------------------------------------------------------------------------
// (e) Expiry releases capacity.
// ---------------------------------------------------------------------------

test('(e) expiry sweep releases shelf capacity for the next draft', async () => {
  // Fill the shelf.
  const filled: string[] = [];
  for (let i = 0; i < MAX_SHOP_SHELF_SLOTS; i++) {
    const c = await freshConfirmedShopShelf(i);
    filled.push(c.id);
  }
  // Force an expiry by rewriting the first campaign's expiresAt to the past.
  await persistence.withSerializedWrite((store) => {
    const victimId = filled[0];
    if (typeof victimId !== 'string') throw new Error('victim missing');
    const victim = store.campaigns[victimId];
    if (!victim || victim.status !== 'confirmed') {
      throw new Error('victim not confirmed');
    }
    store.campaigns[victimId] = {
      ...victim,
      expiresAt: new Date(Date.now() - 1000).toISOString(),
    };
  });
  const sweptIds = await sweepExpiredCampaigns();
  assert.equal(sweptIds.length, 1);
  // Now a new confirm must succeed.
  const overflowDraft = await freshBookingShopShelf(MAX_SHOP_SHELF_SLOTS);
  const confirmed = await confirmCampaign(overflowDraft.id);
  assert.equal(confirmed.status, 'confirmed');
});

// ---------------------------------------------------------------------------
// (f) Renewal is non-automatic.
// ---------------------------------------------------------------------------

test('(f) renewal offer is recorded as accepted:false — no auto-charge path', async () => {
  const campaign = await freshConfirmedEarlyBird('demo_creator_renew', 0);
  const offer = await offerRenewal(campaign.id, metricsAtOrAbove('strong'));
  assert.equal(offer.accepted, false);
  assert.equal(offer.forCampaignId, campaign.id);
  // The offer uses the CURRENT (strong) rate, not the locked (early_bird) rate.
  assert.equal(offer.offeredBand, 'strong');
  assert.equal(offer.offeredMonthlyRate, BAND_MONTHLY_RATE.strong);
});

test('(f) no exported helper flips a renewal offer to accepted', () => {
  // A function named `acceptRenewal` or similar must not exist on the
  // public store surface. Advertiser must create a NEW campaign to
  // re-book — the owner's "no automatic renewal" principle.
  const forbidden = ['acceptRenewal', 'autoRenew', 'applyRenewal'];
  for (const name of forbidden) {
    assert.equal(
      (storeModule as Record<string, unknown>)[name],
      undefined,
      `public store must not expose ${name}`,
    );
  }
});

// ---------------------------------------------------------------------------
// (g) Current vs locked pricing in a single query.
// ---------------------------------------------------------------------------

test('(g) pricingSummaryForCreator shows locked and current rates side by side', async () => {
  const creatorId = 'demo_creator_pricing';
  // Early Bird sponsor locks at the introductory band.
  const campaign = await freshConfirmedEarlyBird(creatorId, 0, zeroMetrics);
  // Now the creator grows to `strong`.
  const currentMetrics = metricsAtOrAbove('strong');
  const rows = await pricingSummaryForCreator(creatorId, currentMetrics);
  assert.equal(rows.length, 1);
  const row = rows[0];
  assert.ok(row, 'expected a pricing row');
  assert.equal(row.campaignId, campaign.id);
  assert.equal(row.lockedBand, 'early_bird');
  assert.equal(row.lockedMonthlyRate, BAND_MONTHLY_RATE.early_bird);
  assert.equal(row.currentBand, 'strong');
  assert.equal(row.currentMonthlyRate, BAND_MONTHLY_RATE.strong);
});

// ---------------------------------------------------------------------------
// (h) Reset cannot touch non-demo records.
// ---------------------------------------------------------------------------

test('(h) reset refuses when a non-demo record is detected in the store', async () => {
  // Directly inject a non-demo record to simulate a hypothetical bug.
  await persistence.withSerializedWrite((store) => {
    store.campaigns['real_record_1'] = {
      id: 'real_record_1',
      kind: 'shop_shelf',
      advertiserId: 'real_adv',
      shopAccountId: 'real_shop',
      featuredProductId: 'real_prod',
      monthlyPrice: 0,
      createdAt: new Date().toISOString(),
      status: 'draft',
      // deliberately missing __demo:true
    } as unknown as (typeof store.campaigns)[string];
  });
  await assert.rejects(() => resetDemoRecords(), /non-demo record/);
});

test('(h) reset deletes only demo records when no non-demo rows are present', async () => {
  await freshConfirmedShopShelf(1);
  await freshConfirmedShopShelf(2);
  const beforeCount = (await listCampaigns()).length;
  assert.equal(beforeCount, 2);
  const report = await resetDemoRecords();
  assert.equal(report.deletedCampaigns.length, 2);
  assert.equal(report.preservedNonDemoCount, 0);
  const afterCount = (await listCampaigns()).length;
  assert.equal(afterCount, 0);
});

// ---------------------------------------------------------------------------
// (i) Concurrent confirmations — exactly one wins the last slot.
// ---------------------------------------------------------------------------

test('(i) two concurrent confirmations racing for the last shelf slot — exactly one wins', async () => {
  // Fill the shelf to max-1.
  for (let i = 0; i < MAX_SHOP_SHELF_SLOTS - 1; i++) {
    await freshConfirmedShopShelf(i);
  }
  // Prepare two overflow drafts ready to be confirmed.
  const draftA = await freshBookingShopShelf(MAX_SHOP_SHELF_SLOTS);
  const draftB = await freshBookingShopShelf(MAX_SHOP_SHELF_SLOTS + 1);

  const results = await Promise.allSettled([
    confirmCampaign(draftA.id),
    confirmCampaign(draftB.id),
  ]);
  const fulfilled = results.filter((r) => r.status === 'fulfilled');
  const rejected = results.filter((r) => r.status === 'rejected');
  assert.equal(fulfilled.length, 1, 'exactly one confirm must succeed');
  assert.equal(rejected.length, 1, 'exactly one confirm must fail');
  const rejection = rejected[0];
  assert.ok(rejection && rejection.status === 'rejected');
  if (rejection.status === 'rejected') {
    assert.ok(rejection.reason instanceof CapacityExhaustedError);
  }
});
