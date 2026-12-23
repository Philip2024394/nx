/**
 * NEX Live — Creator Sponsorship CLI journey harness.
 *
 * Diagnostic tool, NOT acceptance (owner safeguard 2026-12-23 #7 —
 * browser e2e is still a hard requirement for stage completion).
 *
 * Walks:
 *   1. Book a Shop Shelf campaign  → settle payment → approve → confirm.
 *   2. Book an Early Bird Creator campaign at the introductory band.
 *   3. Grow the creator's metrics; list pricing shows LOCKED vs CURRENT.
 *   4. Rewrite expiresAt to the past; run expire sweep; verify slot freed.
 *   5. Request a renewal offer; verify accepted:false + current band.
 *   6. Reset demo records; verify the sidecar is emptied.
 *
 * Prints the actual persisted records at each step, satisfying the
 * owner's "evidence of persisted records, not file manifest" rule.
 *
 * Run with:
 *   NEX_LIVE_DEMO=1 \
 *   NEX_LIVE_SPONSORSHIP_DATA_FILE=/tmp/nex-sponsorship-harness.json \
 *   node --experimental-strip-types scripts/demo-sponsorship-journey.ts
 */

import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

if (!process.env.NEX_LIVE_SPONSORSHIP_DATA_FILE) {
  const dir = mkdtempSync(join(tmpdir(), 'nex-sponsorship-harness-'));
  process.env.NEX_LIVE_SPONSORSHIP_DATA_FILE = join(dir, 'sponsorship.json');
}
process.env.NEX_LIVE_DEMO = '1';

const store = await import('../src/lib/live/sponsorship/store/index.ts');
const persistence = await import(
  '../src/lib/live/sponsorship/store/persistence.ts'
);
const config = await import('../src/lib/live/sponsorship/config.ts');

const SEP = '─'.repeat(72);

function section(title: string): void {
  console.log(`\n${SEP}\n▶ ${title}\n${SEP}`);
}

function show(label: string, value: unknown): void {
  console.log(`\n${label}:\n${JSON.stringify(value, null, 2)}`);
}

// ---------------------------------------------------------------------------
// Journey.
// ---------------------------------------------------------------------------

console.log(
  `[Harness] Using sidecar at ${process.env.NEX_LIVE_SPONSORSHIP_DATA_FILE}`,
);

section('Step 1 — Shop Shelf: book → settle → approve → confirm');
const shelfDraft = await store.bookShopShelf({
  kind: 'shop_shelf',
  advertiserId: 'demo_adv_coffee',
  shopAccountId: 'demo_shop_coffee',
  featuredProductId: 'demo_prod_coffee',
  monthlyPrice: config.DEMO_SHOP_SHELF_PRICE,
});
show('Draft', shelfDraft);
await store.settlePayment(shelfDraft.id);
await store.approveModeration(shelfDraft.id);
const shelfConfirmed = await store.confirmCampaign(shelfDraft.id);
show('Confirmed', shelfConfirmed);

section('Step 2 — Early Bird Creator: book at introductory band');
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
const ebDraft = await store.bookEarlyBirdCreator({
  kind: 'early_bird_creator',
  advertiserId: 'demo_adv_studio',
  shopAccountId: 'demo_shop_studio',
  featuredProductId: 'demo_prod_studio',
  creatorId: 'demo_creator_sarah',
  creatorMetrics: zeroMetrics,
});
show('Early Bird draft (locked rate shown)', ebDraft);
await store.settlePayment(ebDraft.id);
await store.approveModeration(ebDraft.id);
const ebConfirmed = await store.confirmCampaign(ebDraft.id);
show('Early Bird confirmed', ebConfirmed);

section('Step 3 — creator grows to strong; locked vs current pricing');
const strongMetrics = { ...zeroMetrics, verifiedPurchases: 15 };
const pricingRows = await store.pricingSummaryForCreator(
  'demo_creator_sarah',
  strongMetrics,
);
show('Pricing rows (observe lockedBand=early_bird, currentBand=strong)', pricingRows);

section('Step 4 — force shelf expiry; sweep; check slot freed');
await persistence.withSerializedWrite((snap) => {
  const confirmedId = shelfConfirmed.id;
  const confirmed = snap.campaigns[confirmedId];
  if (!confirmed || confirmed.status !== 'confirmed') {
    throw new Error('expected confirmed shelf campaign to be present');
  }
  snap.campaigns[confirmedId] = {
    ...confirmed,
    expiresAt: new Date(Date.now() - 1000).toISOString(),
  };
});
const sweptIds = await store.sweepExpiredCampaigns();
show('Expired ids', sweptIds);
const afterSweep = await store.listCampaigns();
show(
  'Campaign statuses after sweep',
  afterSweep.map((c) => ({ id: c.id, kind: c.kind, status: c.status })),
);

section('Step 5 — renewal offer for the still-confirmed Early Bird');
const renewal = await store.offerRenewal(ebConfirmed.id, strongMetrics);
show('Renewal offer (accepted=false, current band)', renewal);

section('Step 6 — reset demo records');
const resetReport = await store.resetDemoRecords();
show('Reset report', resetReport);
const afterReset = await store.listCampaigns();
show('Campaigns after reset', afterReset);

console.log(`\n${SEP}\n[Harness] journey complete.\n${SEP}\n`);
