/**
 * NEX Live — product-selection + duration survival test
 * (owner-sealed 2026-12-24, composer+picker UX).
 *
 * Guards the "sponsor composer picked product P over N days, but the
 * booking record stored a different product and/or a different duration"
 * silent-fallback risk. These tests simulate the EXACT request shape the
 * BookingFlow component POSTs after the sponsor composes a pitch and
 * picks a product from the ProductPickerPanel.
 *
 *   (ps-1) The chosen advertiser id + its featured product id appear
 *          verbatim on the DRAFT record. Not dropped, not swapped.
 *   (ps-2) Both survive the settle → approve → confirm chain.
 *   (ps-3) `durationDays` is likewise preserved on the same record so
 *          the compound (product, duration) pairing is auditable.
 *   (ps-4) `lockedRateCardVersion` is present after confirm — the
 *          rate-card lock story remains honest with the new UX.
 *   (ps-5) Different advertiser ↔ product pairings persist independently
 *          — concurrent-ish bookings for the same creator keep their
 *          own product references.
 */
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const TMP_DIR = mkdtempSync(join(tmpdir(), 'nex-product-selection-test-'));
process.env.NEX_LIVE_SPONSORSHIP_DATA_FILE = join(TMP_DIR, 'sponsorship.json');
process.env.NEX_LIVE_DEMO = '1';

const storeModule = await import('./index.ts');
const persistence = await import('./persistence.ts');
const configModule = await import('../config.ts');

const {
  bookEarlyBirdCreator,
  settlePayment,
  approveModeration,
  confirmCampaign,
  getCampaign,
} = storeModule;
const { __resetInMemoryForTests } = persistence;
const { SPONSOR_CURRENT_RATE_CARD } = configModule;

const BASELINE_METRICS = {
  uniqueViewers: 100,
  watchTimeMinutes: 50,
  completedWatches: 30,
  shopClicks: 10,
  enquiries: 2,
  verifiedPurchases: 0,
  likes: 20,
  shares: 2,
  comments: 4,
};

/**
 * Exact shape the simplified BookingFlow POSTs. These are the SAME four
 * advertiser-product pairings that live in
 * `public/demo-seed/sponsorship/advertisers.json` — i.e. real catalogue
 * entries, nothing fabricated.
 */
const DEMO_PAIRINGS = [
  { advertiserId: 'demo_adv_studio', productId: 'demo_prod_studio_poster' },
  { advertiserId: 'demo_adv_coffee', productId: 'demo_prod_coffee_bag' },
  { advertiserId: 'demo_adv_florist', productId: 'demo_prod_florist_bouquet' },
  { advertiserId: 'demo_adv_bookshop', productId: 'demo_prod_bookshop_journal' },
] as const;

function clientBookingBody(
  pairing: (typeof DEMO_PAIRINGS)[number],
  days: number,
  creatorSuffix: string,
) {
  return {
    kind: 'early_bird_creator',
    advertiserId: pairing.advertiserId,
    shopAccountId: `${pairing.advertiserId}_shop`,
    featuredProductId: pairing.productId,
    creatorId: `creator_${creatorSuffix}`,
    creatorMetrics: BASELINE_METRICS,
    durationDays: days,
  };
}

beforeEach(() => __resetInMemoryForTests());

for (const pairing of DEMO_PAIRINGS) {
  test(`(ps-1/2/3/4) ${pairing.advertiserId} + ${pairing.productId} survive book → settle → approve → confirm`, async () => {
    const days = 45;
    const draft = await bookEarlyBirdCreator(
      clientBookingBody(pairing, days, pairing.advertiserId),
    );
    assert.equal(draft.kind, 'early_bird_creator');
    if (draft.kind !== 'early_bird_creator') return;
    assert.equal(draft.advertiserId, pairing.advertiserId);
    assert.equal(draft.featuredProductId, pairing.productId);
    assert.equal(draft.durationDays, days);
    assert.equal(draft.lockedRateCardVersion, SPONSOR_CURRENT_RATE_CARD.version);

    await settlePayment(draft.id);
    await approveModeration(draft.id);
    const confirmed = await confirmCampaign(draft.id);
    assert.equal(confirmed.kind, 'early_bird_creator');
    if (confirmed.kind !== 'early_bird_creator') return;

    assert.equal(confirmed.advertiserId, pairing.advertiserId);
    assert.equal(confirmed.featuredProductId, pairing.productId);
    assert.equal(confirmed.durationDays, days);
    assert.equal(confirmed.lockedRateCardVersion, SPONSOR_CURRENT_RATE_CARD.version);

    const reread = await getCampaign(draft.id);
    assert.ok(reread, 'campaign must be readable after confirm');
    assert.equal(reread!.kind, 'early_bird_creator');
    if (reread!.kind !== 'early_bird_creator') return;
    assert.equal(reread!.advertiserId, pairing.advertiserId);
    assert.equal(reread!.featuredProductId, pairing.productId);
    assert.equal(reread!.durationDays, days);
  });
}

test('(ps-5) different pairings for the same creator persist independently', async () => {
  const creatorSuffix = 'shared';
  const first = await bookEarlyBirdCreator(
    clientBookingBody(DEMO_PAIRINGS[0], 30, creatorSuffix),
  );
  const second = await bookEarlyBirdCreator(
    clientBookingBody(DEMO_PAIRINGS[1], 60, creatorSuffix),
  );
  if (first.kind !== 'early_bird_creator') return assert.fail('first kind');
  if (second.kind !== 'early_bird_creator') return assert.fail('second kind');

  assert.notEqual(first.id, second.id);
  assert.equal(first.advertiserId, DEMO_PAIRINGS[0].advertiserId);
  assert.equal(first.featuredProductId, DEMO_PAIRINGS[0].productId);
  assert.equal(first.durationDays, 30);
  assert.equal(second.advertiserId, DEMO_PAIRINGS[1].advertiserId);
  assert.equal(second.featuredProductId, DEMO_PAIRINGS[1].productId);
  assert.equal(second.durationDays, 60);
});
