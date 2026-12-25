/**
 * NEX Live — booking-duration end-to-end survival test
 * (owner-sealed 2026-12-24, Batch C focused-verification scope).
 *
 * Guards the specific "silent fallback" risk the owner called out:
 * the pitch dashboard can show one duration while the booking flow
 * silently defaults to another. These tests simulate the EXACT request
 * shape the BookingFlow component POSTs (minus the HTTP envelope),
 * driving it through the public store API — the same functions the
 * `/api/live/sponsorship/book` and `/api/live/sponsorship/transition`
 * routes call — and verifying that:
 *
 *   (bd-1) durationDays submitted via the client body appears verbatim
 *          on the DRAFT record (the field is not dropped or reshaped
 *          by `sanitiseIncomingPayload` → `createEarlyBirdDraft`).
 *   (bd-2) durationDays survives the settle → approve → confirm chain
 *          — i.e. the state-machine writes `confirmedAt` + `expiresAt`
 *          without overwriting `durationDays`.
 *   (bd-3) `lockedRateCardVersion` is likewise present on the confirmed
 *          record, matching the current rate-card version.
 *   (bd-4) The expiry window the server writes exactly matches
 *          `durationDays × 86 400 000 ms` from `lockedAt`. Covers:
 *          1, 7, 30, 90, 365 days — the owner's named test cases.
 *   (bd-5) If the client omits `durationDays`, the state-machine
 *          falls back to the configured default (currently 30). This
 *          is a DEMONSTRATION of the fallback path, so a future
 *          regression where the UI silently drops the field would
 *          be visible as a 30-day record in the sidecar instead of
 *          whatever the pitch dashboard showed.
 */
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const TMP_DIR = mkdtempSync(join(tmpdir(), 'nex-booking-duration-test-'));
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
const { SPONSOR_CURRENT_RATE_CARD, SPONSOR_DURATION_DEFAULT_DAYS } = configModule;

const DAY_MS = 86_400_000;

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
 * Exact shape BookingFlow POSTs to `/api/live/sponsorship/book`. The
 * fields are copied verbatim — do NOT change them to match the resolver
 * contract; the point of this test is to prove the client shape
 * survives.
 */
function clientBookingBody(durationDays: number | undefined) {
  return {
    kind: 'early_bird_creator',
    advertiserId: 'adv_test',
    shopAccountId: 'shop_test',
    featuredProductId: 'prod_test',
    creatorId: `creator_${Math.random().toString(36).slice(2, 8)}`,
    creatorMetrics: BASELINE_METRICS,
    ...(durationDays !== undefined ? { durationDays } : {}),
  };
}

beforeEach(() => __resetInMemoryForTests());

for (const days of [1, 7, 30, 90, 365]) {
  test(`(bd-1/2/3/4) durationDays=${days} survives book → settle → approve → confirm`, async () => {
    const body = clientBookingBody(days);

    // (bd-1) draft already carries durationDays.
    const draft = await bookEarlyBirdCreator(body);
    assert.equal(draft.kind, 'early_bird_creator');
    if (draft.kind !== 'early_bird_creator') return;
    assert.equal(draft.durationDays, days);
    assert.equal(draft.lockedRateCardVersion, SPONSOR_CURRENT_RATE_CARD.version);

    // (bd-4) lock window = days × DAY_MS from lockedAt.
    const draftDelta =
      new Date(draft.lock.lockExpiresAt).getTime() -
      new Date(draft.lock.lockedAt).getTime();
    assert.equal(draftDelta, days * DAY_MS);

    // Transition chain.
    await settlePayment(draft.id);
    await approveModeration(draft.id);
    const confirmed = await confirmCampaign(draft.id);
    assert.equal(confirmed.kind, 'early_bird_creator');
    if (confirmed.kind !== 'early_bird_creator') return;

    // (bd-2) durationDays preserved after confirm.
    assert.equal(confirmed.durationDays, days);

    // (bd-3) rate-card version preserved after confirm.
    assert.equal(
      confirmed.lockedRateCardVersion,
      SPONSOR_CURRENT_RATE_CARD.version,
    );

    // (bd-4) lock window unchanged by confirm.
    const confirmedDelta =
      new Date(confirmed.lock.lockExpiresAt).getTime() -
      new Date(confirmed.lock.lockedAt).getTime();
    assert.equal(confirmedDelta, days * DAY_MS);

    // Re-read via the public API (same path the GET /list route uses).
    // This proves the values survive serialisation to the sidecar and
    // the in-memory round-trip, not just the single-process state.
    const reread = await getCampaign(draft.id);
    assert.ok(reread, 'campaign must be readable after confirm');
    assert.equal(reread!.kind, 'early_bird_creator');
    if (reread!.kind !== 'early_bird_creator') return;
    assert.equal(reread!.durationDays, days);
    assert.equal(
      reread!.lockedRateCardVersion,
      SPONSOR_CURRENT_RATE_CARD.version,
    );
  });
}

test('(bd-5) omitting durationDays in the client body falls back to the configured default', async () => {
  const body = clientBookingBody(undefined);
  const draft = await bookEarlyBirdCreator(body);
  assert.equal(draft.kind, 'early_bird_creator');
  if (draft.kind !== 'early_bird_creator') return;
  assert.equal(draft.durationDays, SPONSOR_DURATION_DEFAULT_DAYS);

  await settlePayment(draft.id);
  await approveModeration(draft.id);
  const confirmed = await confirmCampaign(draft.id);
  if (confirmed.kind !== 'early_bird_creator') return;
  assert.equal(confirmed.durationDays, SPONSOR_DURATION_DEFAULT_DAYS);
});
