/**
 * NEX Live — durationMonths LEGACY back-compat tests.
 *
 * Owner-sealed 2026-12-24 (revised): the active UI is day-based. These
 * tests assert that the state-machine still accepts the legacy
 * `durationMonths` input as an on-ramp from older callers, and that the
 * persistence migrator back-fills both `durationMonths` and
 * `durationDays` on records written before the day-based seal.
 *
 *   (dm-a) Omitting both duration inputs defaults to 30 days (new
 *          default — the old 3-month default is retired).
 *   (dm-b) Providing durationMonths=1 still sets a 30-day lock window
 *          AND back-fills durationDays=30.
 *   (dm-c) durationMonths=2 → 60-day lock, durationDays=60.
 *   (dm-d) durationMonths=3 → 90-day lock, durationDays=90.
 *   (dm-e) Duration persists through settle → approve → confirm.
 *   (dm-f) Legacy persistence back-compat: a sidecar record with no
 *          durationMonths and no durationDays loads back with
 *          durationMonths=3 AND durationDays=90.
 */
import { test, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const TMP_DIR = mkdtempSync(join(tmpdir(), 'nex-duration-test-'));
process.env.NEX_LIVE_SPONSORSHIP_DATA_FILE = join(TMP_DIR, 'sponsorship.json');
process.env.NEX_LIVE_DEMO = '1';

const storeModule = await import('./index.ts');
const persistence = await import('./persistence.ts');
const stateMachine = await import('./state-machine.ts');

const {
  bookEarlyBirdCreator,
  settlePayment,
  approveModeration,
  confirmCampaign,
  listCampaigns,
} = storeModule;
const { __resetInMemoryForTests, __invalidateForFileReloadInTests } = persistence;
const { DAYS_PER_MONTH } = stateMachine;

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

function makeInput(overrides: Record<string, unknown> = {}) {
  return {
    advertiserId: 'adv_test',
    shopAccountId: 'shop_test',
    featuredProductId: 'prod_test',
    creatorId: `creator_${Math.random().toString(36).slice(2, 8)}`,
    creatorMetrics: BASELINE_METRICS,
    ...overrides,
  };
}

beforeEach(() => __resetInMemoryForTests());

test('(dm-a) omitting both duration inputs defaults to 30 days', async () => {
  const record = await bookEarlyBirdCreator(makeInput());
  assert.equal(record.kind, 'early_bird_creator');
  if (record.kind !== 'early_bird_creator') return;
  assert.equal(record.durationDays, 30);
  // 30 days IS in the courtesy back-fill set {30,60,90}, so the legacy
  // durationMonths field is also stamped — this is the legacy-reader
  // escape hatch, NOT a sign that month packages are still active.
  assert.equal(record.durationMonths, 1);
  const lockedMs = new Date(record.lock.lockedAt).getTime();
  const expiresMs = new Date(record.lock.lockExpiresAt).getTime();
  const days = Math.round((expiresMs - lockedMs) / DAY_MS);
  assert.equal(days, 30);
});

test('(dm-b) legacy durationMonths=1 sets 30-day lock AND back-fills durationDays=30', async () => {
  const record = await bookEarlyBirdCreator(makeInput({ durationMonths: 1 }));
  assert.equal(record.kind, 'early_bird_creator');
  if (record.kind !== 'early_bird_creator') return;
  assert.equal(record.durationMonths, 1);
  assert.equal(record.durationDays, 30);
  const days = Math.round(
    (new Date(record.lock.lockExpiresAt).getTime() -
      new Date(record.lock.lockedAt).getTime()) /
      DAY_MS,
  );
  assert.equal(days, 1 * DAYS_PER_MONTH);
});

test('(dm-c) legacy durationMonths=2 sets 60-day lock AND back-fills durationDays=60', async () => {
  const record = await bookEarlyBirdCreator(makeInput({ durationMonths: 2 }));
  assert.equal(record.kind, 'early_bird_creator');
  if (record.kind !== 'early_bird_creator') return;
  assert.equal(record.durationMonths, 2);
  assert.equal(record.durationDays, 60);
  const days = Math.round(
    (new Date(record.lock.lockExpiresAt).getTime() -
      new Date(record.lock.lockedAt).getTime()) /
      DAY_MS,
  );
  assert.equal(days, 2 * DAYS_PER_MONTH);
});

test('(dm-d) legacy durationMonths=3 sets 90-day lock AND back-fills durationDays=90', async () => {
  const record = await bookEarlyBirdCreator(makeInput({ durationMonths: 3 }));
  assert.equal(record.kind, 'early_bird_creator');
  if (record.kind !== 'early_bird_creator') return;
  assert.equal(record.durationMonths, 3);
  assert.equal(record.durationDays, 90);
  const days = Math.round(
    (new Date(record.lock.lockExpiresAt).getTime() -
      new Date(record.lock.lockedAt).getTime()) /
      DAY_MS,
  );
  assert.equal(days, 3 * DAYS_PER_MONTH);
});

test('(dm-e) durationDays + durationMonths persist through settle → approve → confirm', async () => {
  const record = await bookEarlyBirdCreator(makeInput({ durationMonths: 2 }));
  await settlePayment(record.id);
  await approveModeration(record.id);
  const confirmed = await confirmCampaign(record.id);
  assert.equal(confirmed.kind, 'early_bird_creator');
  if (confirmed.kind !== 'early_bird_creator') return; // type narrowing
  assert.equal(confirmed.durationMonths, 2);
  assert.equal(confirmed.durationDays, 60);
  // expiry is the lock expiry for early-bird — still 60 days from lockedAt.
  const days = Math.round(
    (new Date(confirmed.lock.lockExpiresAt).getTime() -
      new Date(confirmed.lock.lockedAt).getTime()) /
      DAY_MS,
  );
  assert.equal(days, 2 * DAYS_PER_MONTH);
});

test('(dm-f) legacy sidecar WITHOUT durationMonths or durationDays back-fills BOTH', async () => {
  // Write a legacy-shaped record directly to the sidecar — NO durationMonths.
  const legacy = {
    schemaVersion: 1,
    advertisers: {},
    featuredProducts: {},
    campaigns: {
      demo_camp_eb_legacy: {
        id: 'demo_camp_eb_legacy',
        kind: 'early_bird_creator',
        advertiserId: 'adv_old',
        shopAccountId: 'shop_old',
        featuredProductId: 'prod_old',
        creatorId: 'creator_legacy',
        createdAt: '2026-10-01T00:00:00Z',
        status: 'confirmed',
        confirmedAt: '2026-10-01T00:00:00Z',
        expiresAt: '2026-12-30T00:00:00Z',
        creatorBandAtConfirm: 'early_bird',
        lock: {
          lockedAt: '2026-10-01T00:00:00Z',
          lockExpiresAt: '2026-12-30T00:00:00Z',
          lockedMonthlyRate: 8888,
          lockedBand: 'early_bird',
          lockedCreatorId: 'creator_legacy',
        },
        __demo: true,
      },
    },
    renewalOffers: {},
  };
  writeFileSync(
    process.env.NEX_LIVE_SPONSORSHIP_DATA_FILE!,
    JSON.stringify(legacy, null, 2),
    'utf8',
  );
  // Drop the cache so the next load() re-reads from disk and the
  // migrator runs on the on-disk record (not the in-memory empty one).
  __invalidateForFileReloadInTests();

  const campaigns = await listCampaigns();
  const legacyRecord = campaigns.find((c) => c.id === 'demo_camp_eb_legacy');
  assert.ok(legacyRecord, 'legacy record must load from sidecar');
  assert.equal(legacyRecord!.kind, 'early_bird_creator');
  if (legacyRecord!.kind !== 'early_bird_creator') return;
  assert.equal(legacyRecord!.durationMonths, 3, 'legacy record must back-fill durationMonths=3');
  assert.equal(legacyRecord!.durationDays, 90, 'legacy record must back-fill durationDays=90');
  assert.equal(
    legacyRecord!.lockedRateCardVersion,
    'legacy-pre-2026-12-24',
    'legacy record must back-fill lockedRateCardVersion',
  );
  // Lock values must be preserved verbatim — the migrator does NOT mutate
  // the lock.
  assert.equal(legacyRecord!.lock.lockedMonthlyRate, 8888);
  assert.equal(legacyRecord!.lock.lockExpiresAt, '2026-12-30T00:00:00Z');
});
