/**
 * U5 — rankShopsForFairExposure.
 * U6 — 7-day window math moved here for proximity to the pure tests.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  rankShopsForFairExposure,
  seededPrng,
} from './fair-exposure.ts';
import { ORGANIC_WINDOW_DAYS } from './config.ts';
import type { ShopExposureRecord } from './types.ts';

function exposure(
  shopUserId: string,
  active: number,
  lastSelectedAt: string | null,
): ShopExposureRecord {
  return {
    shopUserId,
    activePlacementCount: active,
    lifetimePlacementCount: active,
    lastSelectedAt,
  };
}

test('U5a: lowest active count wins', () => {
  const now = new Date('2026-12-23T12:00:00Z');
  const ranked = rankShopsForFairExposure({
    candidates: [
      { shopUserId: 'A', exposure: exposure('A', 2, '2026-12-01T00:00:00Z') },
      { shopUserId: 'B', exposure: exposure('B', 0, null) },
      { shopUserId: 'C', exposure: exposure('C', 1, null) },
    ],
    now,
    cooldownHours: 24,
    seed: 1,
  });
  assert.deepEqual(ranked, ['B', 'C', 'A']);
});

test('U5b: tie on active count → earliest lastSelectedAt wins; null sorts first', () => {
  const now = new Date('2026-12-23T12:00:00Z');
  const ranked = rankShopsForFairExposure({
    candidates: [
      { shopUserId: 'A', exposure: exposure('A', 1, '2026-12-15T00:00:00Z') },
      { shopUserId: 'B', exposure: exposure('B', 1, null) },
      { shopUserId: 'C', exposure: exposure('C', 1, '2026-12-10T00:00:00Z') },
    ],
    now,
    cooldownHours: 0, // disable cooldown for this check
    seed: 1,
  });
  // B (never selected) first; C (earlier) second; A (later) third.
  assert.deepEqual(ranked, ['B', 'C', 'A']);
});

test('U5c: seeded PRNG stable — same seed → same order on full ties', () => {
  const now = new Date('2026-12-23T12:00:00Z');
  const run = (seed: number) =>
    rankShopsForFairExposure({
      candidates: [
        { shopUserId: 'A', exposure: exposure('A', 0, null) },
        { shopUserId: 'B', exposure: exposure('B', 0, null) },
        { shopUserId: 'C', exposure: exposure('C', 0, null) },
      ],
      now,
      cooldownHours: 24,
      seed,
    });
  assert.deepEqual(run(42), run(42));
  // Different seed may produce different order; just verify stability.
});

test('U5d: cooldown pushes a recently-selected owner back', () => {
  const now = new Date('2026-12-23T12:00:00Z');
  const recent = new Date(now.getTime() - 60 * 60 * 1000).toISOString(); // 1h ago
  const ranked = rankShopsForFairExposure({
    candidates: [
      { shopUserId: 'A', exposure: exposure('A', 0, recent) }, // in cooldown
      { shopUserId: 'B', exposure: exposure('B', 1, null) }, // never selected but higher active
    ],
    now,
    cooldownHours: 24,
    seed: 1,
  });
  // B wins despite higher activeCount because A is inside cooldown window.
  assert.equal(ranked[0], 'B');
});

test('U5e: universal cooldown → waived (no one starves)', () => {
  const now = new Date('2026-12-23T12:00:00Z');
  const recent = new Date(now.getTime() - 60 * 60 * 1000).toISOString();
  const ranked = rankShopsForFairExposure({
    candidates: [
      { shopUserId: 'A', exposure: exposure('A', 0, recent) },
      { shopUserId: 'B', exposure: exposure('B', 1, recent) },
    ],
    now,
    cooldownHours: 24,
    seed: 1,
  });
  // Cooldown universal — lowest active wins.
  assert.equal(ranked[0], 'A');
});

test('U5f: seededPrng is deterministic across invocations', () => {
  const r1 = seededPrng(123);
  const r2 = seededPrng(123);
  const seqA = [r1(), r1(), r1()];
  const seqB = [r2(), r2(), r2()];
  assert.deepEqual(seqA, seqB);
});

test('U6: expiry = start + 7 days exactly (UTC)', () => {
  const start = new Date('2026-12-23T12:00:00Z');
  const expectedMs = start.getTime() + ORGANIC_WINDOW_DAYS * 86_400_000;
  const expected = new Date(expectedMs).toISOString();
  assert.equal(expected, '2026-12-30T12:00:00.000Z');
});
