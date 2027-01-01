/**
 * Deterministic unit tests for `computeEstimate` + `formatMinutesRemaining`.
 *
 * `computeEstimate` is intentionally pure — decoupled from React — so
 * every honesty guard required by the owner seal can be exercised with
 * synthetic sample sequences.
 *
 * Guards covered:
 *   • unsupported / error  → `unsupported`
 *   • loading / !active / mode=null → `idle`
 *   • charging → `charging` (no number even if samples would allow)
 *   • <2 samples            → `learning`
 *   • <2 minutes elapsed    → `learning`
 *   • <0.5% drop            → `learning`
 *   • trend contradiction   → `learning`  (level jumped up)
 *   • valid window          → `ready` with sane numbers
 *   • mode-switch isolation → simulated via sample-buffer reset (hook
 *     responsibility, verified at the compute layer by feeding the
 *     empty buffer and confirming `learning` with samples=0)
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeEstimate, formatMinutesRemaining, type DrainSample } from './useBatteryEstimate.ts';
import type { BatteryStatus } from './useBattery.ts';

const READY = (level: number, charging = false): BatteryStatus => ({
  status: 'ready',
  level,
  charging,
});

const T0 = 1_700_000_000_000;

function samplesOver(minutesAndDrop: Array<[minutes: number, level: number]>): DrainSample[] {
  return minutesAndDrop.map(([m, level]) => ({ t: T0 + m * 60_000, level }));
}

const ACTIVE_VOICE = { active: true, mode: 'voice' as const };
const ACTIVE_VIDEO = { active: true, mode: 'video' as const };

/* -------------------------------------------------------------------------- *
 *  Capability-gate guards
 * -------------------------------------------------------------------------- */

test('unsupported battery → unsupported estimate', () => {
  const out = computeEstimate([], { status: 'unsupported' }, ACTIVE_VOICE);
  assert.equal(out.status, 'unsupported');
});

test('battery error → unsupported estimate', () => {
  const out = computeEstimate([], { status: 'error' }, ACTIVE_VOICE);
  assert.equal(out.status, 'unsupported');
});

test('battery loading → idle', () => {
  const out = computeEstimate([], { status: 'loading' }, ACTIVE_VOICE);
  assert.equal(out.status, 'idle');
});

test('not active → idle', () => {
  const out = computeEstimate(
    samplesOver([[0, 0.8], [3, 0.77]]),
    READY(0.77),
    { active: false, mode: 'voice' },
  );
  assert.equal(out.status, 'idle');
});

test('mode null → idle', () => {
  const out = computeEstimate(
    samplesOver([[0, 0.8], [3, 0.77]]),
    READY(0.77),
    { active: true, mode: null },
  );
  assert.equal(out.status, 'idle');
});

test('charging short-circuits to charging — even with enough samples', () => {
  const out = computeEstimate(
    samplesOver([[0, 0.8], [3, 0.77]]),
    READY(0.77, true),
    ACTIVE_VOICE,
  );
  assert.equal(out.status, 'charging');
});

/* -------------------------------------------------------------------------- *
 *  Learning guards
 * -------------------------------------------------------------------------- */

test('<2 samples → learning with samples count', () => {
  const out = computeEstimate(samplesOver([[0, 0.8]]), READY(0.8), ACTIVE_VOICE);
  assert.equal(out.status, 'learning');
  if (out.status === 'learning') assert.equal(out.samples, 1);
});

test('<2 minutes elapsed → learning', () => {
  const out = computeEstimate(
    samplesOver([[0, 0.8], [1.5, 0.79]]),
    READY(0.79),
    ACTIVE_VOICE,
  );
  assert.equal(out.status, 'learning');
});

test('<0.5% drop → learning (even with sufficient time)', () => {
  const out = computeEstimate(
    samplesOver([[0, 0.8], [5, 0.797]]),
    READY(0.797),
    ACTIVE_VOICE,
  );
  // drop is 0.3pp which is < 0.5pp threshold
  assert.equal(out.status, 'learning');
});

test('trend contradiction (current > first) → learning', () => {
  // first=0.80, last=0.79, but current reading 0.82 → suspicious jump
  const out = computeEstimate(
    samplesOver([[0, 0.8], [5, 0.79]]),
    READY(0.82),
    ACTIVE_VOICE,
  );
  assert.equal(out.status, 'learning');
});

/* -------------------------------------------------------------------------- *
 *  Ready path — numeric correctness
 * -------------------------------------------------------------------------- */

test('valid window → ready with drain% and minutesRemaining projected from CURRENT level', () => {
  // first=0.80, last=0.79, 5 min elapsed → drop ≈ 0.01 over 5 min
  // drainPerMin ≈ 0.002 → drain%/hr ≈ 12.0
  // current=0.78 → minutesRemaining ≈ floor(0.78 / 0.002) ≈ 390 (± FP)
  const out = computeEstimate(
    samplesOver([[0, 0.8], [5, 0.79]]),
    READY(0.78),
    ACTIVE_VOICE,
  );
  assert.equal(out.status, 'ready');
  if (out.status === 'ready') {
    assert.equal(Math.round(out.drainPercentPerHour * 10) / 10, 12.0);
    // Allow ±1 min for IEEE-754 imprecision on 0.80 - 0.79.
    assert.ok(
      Math.abs(out.minutesRemaining - 390) <= 1,
      `expected ~390, got ${out.minutesRemaining}`,
    );
    assert.ok(out.measuredMinutes >= 5);
    assert.equal(out.samples, 2);
  }
});

test('ready: realistic 15-minute window produces plausible numbers', () => {
  // Drain 2.5 percentage points over 15 min → 10%/hr
  // current = 0.60 → floor(0.60 / 0.00166..) ≈ 360 min
  const out = computeEstimate(
    samplesOver([[0, 0.65], [5, 0.642], [10, 0.634], [15, 0.625]]),
    READY(0.60),
    ACTIVE_VIDEO,
  );
  assert.equal(out.status, 'ready');
  if (out.status === 'ready') {
    assert.ok(out.drainPercentPerHour > 8 && out.drainPercentPerHour < 12);
    assert.ok(out.minutesRemaining >= 350 && out.minutesRemaining <= 370);
  }
});

test('ready: minutesRemaining floors to 0, never negative', () => {
  // current level = 0 (phone about to die)
  const out = computeEstimate(
    samplesOver([[0, 0.05], [5, 0.04]]),
    READY(0),
    ACTIVE_VOICE,
  );
  assert.equal(out.status, 'ready');
  if (out.status === 'ready') assert.equal(out.minutesRemaining, 0);
});

/* -------------------------------------------------------------------------- *
 *  Mode-switch isolation — hook responsibility surfaced at compute layer
 * -------------------------------------------------------------------------- */

test('empty samples + ready battery → learning with samples=0 (post-reset state)', () => {
  // Simulates the state immediately after the hook resets drain samples
  // on a voice→video switch. No drain history should ever be reused.
  const out = computeEstimate([], READY(0.60), ACTIVE_VIDEO);
  assert.equal(out.status, 'learning');
  if (out.status === 'learning') {
    assert.equal(out.samples, 0);
    assert.equal(out.measuredMinutes, 0);
  }
});

/* -------------------------------------------------------------------------- *
 *  formatMinutesRemaining — honest string output
 * -------------------------------------------------------------------------- */

test('formatMinutesRemaining: non-finite / negative → em-dash', () => {
  assert.equal(formatMinutesRemaining(Number.NaN), '—');
  assert.equal(formatMinutesRemaining(-1), '—');
  assert.equal(formatMinutesRemaining(Number.POSITIVE_INFINITY), '—');
});

test('formatMinutesRemaining: <1 → "<1m"', () => {
  assert.equal(formatMinutesRemaining(0), '<1m');
  assert.equal(formatMinutesRemaining(0.4), '<1m');
});

test('formatMinutesRemaining: <60 → "~Xm"', () => {
  assert.equal(formatMinutesRemaining(1), '~1m');
  assert.equal(formatMinutesRemaining(42), '~42m');
  assert.equal(formatMinutesRemaining(59.9), '~59m');
});

test('formatMinutesRemaining: ≥60 → bucketed to nearest 5 min', () => {
  assert.equal(formatMinutesRemaining(60), '~1h');
  assert.equal(formatMinutesRemaining(63), '~1h');
  assert.equal(formatMinutesRemaining(65), '~1h 5m');
  assert.equal(formatMinutesRemaining(127), '~2h 5m');
  assert.equal(formatMinutesRemaining(185), '~3h 5m');
});
