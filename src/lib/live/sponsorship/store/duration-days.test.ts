/**
 * NEX Live — day-based sponsorship-duration tests (owner-sealed 2026-12-24).
 *
 * The active UI is day-based. `durationDays` is the authoritative input.
 * These tests pin the state-machine behaviour that:
 *
 *   (dd-a) No duration input → default = SPONSOR_DURATION_DEFAULT_DAYS (30).
 *   (dd-b) durationDays precedes legacy durationMonths when both present.
 *   (dd-c) Below-min clamps up to SPONSOR_DURATION_MIN_DAYS (1).
 *   (dd-d) Above-max clamps down to SPONSOR_DURATION_MAX_DAYS (365).
 *   (dd-e) Non-finite input (NaN, Infinity) falls back to the default.
 *   (dd-f) Fractional input floors (45.9 → 45).
 *   (dd-g) Lock expiry exactly = `durationDays × 86_400_000 ms` from `lockedAt`.
 *   (dd-h) 30/60/90-day days ALSO back-fill the legacy durationMonths field.
 *   (dd-i) Non-30/60/90 days (e.g. 45) write NO legacy durationMonths field.
 *   (dd-j) lockedRateCardVersion stamped with SPONSOR_CURRENT_RATE_CARD.version.
 *   (dd-k) durationDays persists through settle → approve → confirm.
 */
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const TMP_DIR = mkdtempSync(join(tmpdir(), 'nex-duration-days-test-'));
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
} = storeModule;
const { __resetInMemoryForTests } = persistence;
const {
  SPONSOR_DURATION_DEFAULT_DAYS,
  SPONSOR_DURATION_MIN_DAYS,
  SPONSOR_DURATION_MAX_DAYS,
  SPONSOR_CURRENT_RATE_CARD,
} = configModule;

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

function lockDays(record: {
  readonly lock: { readonly lockedAt: string; readonly lockExpiresAt: string };
}): number {
  return Math.round(
    (new Date(record.lock.lockExpiresAt).getTime() -
      new Date(record.lock.lockedAt).getTime()) /
      DAY_MS,
  );
}

beforeEach(() => __resetInMemoryForTests());

test('(dd-a) omitting all duration inputs defaults to 30 days', async () => {
  const record = await bookEarlyBirdCreator(makeInput());
  assert.equal(record.kind, 'early_bird_creator');
  if (record.kind !== 'early_bird_creator') return;
  assert.equal(record.durationDays, SPONSOR_DURATION_DEFAULT_DAYS);
  assert.equal(lockDays(record), SPONSOR_DURATION_DEFAULT_DAYS);
});

test('(dd-b) durationDays precedes legacy durationMonths when both are passed', async () => {
  const record = await bookEarlyBirdCreator(
    makeInput({ durationDays: 45, durationMonths: 3 }),
  );
  assert.equal(record.kind, 'early_bird_creator');
  if (record.kind !== 'early_bird_creator') return;
  // durationDays wins; durationMonths legacy field should NOT be written
  // for a non-{30,60,90} day value.
  assert.equal(record.durationDays, 45);
  assert.equal(record.durationMonths, undefined);
  assert.equal(lockDays(record), 45);
});

test('(dd-c) below-minimum durationDays clamps up to the configured min', async () => {
  const record = await bookEarlyBirdCreator(makeInput({ durationDays: 0 }));
  assert.equal(record.kind, 'early_bird_creator');
  if (record.kind !== 'early_bird_creator') return;
  assert.equal(record.durationDays, SPONSOR_DURATION_MIN_DAYS);
  assert.equal(lockDays(record), SPONSOR_DURATION_MIN_DAYS);
});

test('(dd-d) above-maximum durationDays clamps down to the configured max', async () => {
  const record = await bookEarlyBirdCreator(
    makeInput({ durationDays: 10_000 }),
  );
  assert.equal(record.kind, 'early_bird_creator');
  if (record.kind !== 'early_bird_creator') return;
  assert.equal(record.durationDays, SPONSOR_DURATION_MAX_DAYS);
  assert.equal(lockDays(record), SPONSOR_DURATION_MAX_DAYS);
});

test('(dd-e) non-finite durationDays falls back to the default', async () => {
  const recordNaN = await bookEarlyBirdCreator(
    makeInput({ durationDays: Number.NaN }),
  );
  assert.equal(recordNaN.kind, 'early_bird_creator');
  if (recordNaN.kind !== 'early_bird_creator') return;
  assert.equal(recordNaN.durationDays, SPONSOR_DURATION_DEFAULT_DAYS);

  const recordInf = await bookEarlyBirdCreator(
    makeInput({ durationDays: Number.POSITIVE_INFINITY }),
  );
  assert.equal(recordInf.kind, 'early_bird_creator');
  if (recordInf.kind !== 'early_bird_creator') return;
  // Infinity is non-finite → resolver returns the default (not clamped
  // to max), since Infinity is not a meaningful duration request.
  assert.equal(recordInf.durationDays, SPONSOR_DURATION_DEFAULT_DAYS);
});

test('(dd-f) fractional durationDays floors to an integer', async () => {
  const record = await bookEarlyBirdCreator(makeInput({ durationDays: 45.9 }));
  assert.equal(record.kind, 'early_bird_creator');
  if (record.kind !== 'early_bird_creator') return;
  assert.equal(record.durationDays, 45);
  assert.equal(lockDays(record), 45);
});

test('(dd-g) lock expiry exactly matches durationDays × 86_400_000 ms', async () => {
  const record = await bookEarlyBirdCreator(makeInput({ durationDays: 180 }));
  assert.equal(record.kind, 'early_bird_creator');
  if (record.kind !== 'early_bird_creator') return;
  const deltaMs =
    new Date(record.lock.lockExpiresAt).getTime() -
    new Date(record.lock.lockedAt).getTime();
  assert.equal(deltaMs, 180 * DAY_MS);
});

test('(dd-h) days ∈ {30, 60, 90} back-fill legacy durationMonths', async () => {
  const d30 = await bookEarlyBirdCreator(makeInput({ durationDays: 30 }));
  const d60 = await bookEarlyBirdCreator(makeInput({ durationDays: 60 }));
  const d90 = await bookEarlyBirdCreator(makeInput({ durationDays: 90 }));
  if (d30.kind !== 'early_bird_creator') return assert.fail('kind');
  if (d60.kind !== 'early_bird_creator') return assert.fail('kind');
  if (d90.kind !== 'early_bird_creator') return assert.fail('kind');
  assert.equal(d30.durationMonths, 1);
  assert.equal(d60.durationMonths, 2);
  assert.equal(d90.durationMonths, 3);
});

test('(dd-i) days NOT in {30, 60, 90} write NO legacy durationMonths', async () => {
  const record = await bookEarlyBirdCreator(makeInput({ durationDays: 45 }));
  if (record.kind !== 'early_bird_creator') return assert.fail('kind');
  assert.equal(record.durationMonths, undefined);
});

test('(dd-j) lockedRateCardVersion stamped with the current rate-card version', async () => {
  const record = await bookEarlyBirdCreator(makeInput({ durationDays: 30 }));
  if (record.kind !== 'early_bird_creator') return assert.fail('kind');
  assert.equal(record.lockedRateCardVersion, SPONSOR_CURRENT_RATE_CARD.version);
});

test('(dd-k) durationDays persists through settle → approve → confirm', async () => {
  const record = await bookEarlyBirdCreator(makeInput({ durationDays: 120 }));
  await settlePayment(record.id);
  await approveModeration(record.id);
  const confirmed = await confirmCampaign(record.id);
  if (confirmed.kind !== 'early_bird_creator') return assert.fail('kind');
  assert.equal(confirmed.durationDays, 120);
  assert.equal(lockDays(confirmed), 120);
});
