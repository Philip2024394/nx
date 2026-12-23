/**
 * NEX Live footer — fair-exposure ranking (pure).
 *
 * When multiple shop owners have eligible products and an open slot needs
 * filling, we rank owners by:
 *   1. lowest active placement count (owner with fewest cards in rotation)
 *   2. earliest lastSelectedAt (null sorts first — never-selected wins)
 *   3. seeded PRNG tiebreak (deterministic for tests)
 *
 * Fair ≠ equal: this does NOT guarantee identical lifetime placements. It
 * avoids SYSTEMATIC starvation while the pool stays small.
 *
 * Also implements the D3 cooldown (owner default, 2026-12-23): if
 * `lastSelectedAt` is within `cooldownHours`, that owner is pushed to the
 * back of the queue UNLESS every eligible owner is also inside the window,
 * in which case the cooldown is waived (otherwise a 2-owner pool with
 * fresh selections would starve the footer).
 */

import type { ShopExposureRecord } from './types.ts';

export interface RankCandidate {
  readonly shopUserId: string;
  readonly exposure: ShopExposureRecord | undefined;
}

export interface RankArgs {
  readonly candidates: readonly RankCandidate[];
  readonly now: Date;
  readonly cooldownHours: number;
  readonly seed: number;
}

/**
 * Deterministic xorshift PRNG. 8 lines, no dependency. Seed = any 32-bit int.
 */
export function seededPrng(seed: number): () => number {
  let s = seed | 0;
  if (s === 0) s = 0x9e3779b1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    // Map to [0, 1).
    return ((s >>> 0) % 1_000_000) / 1_000_000;
  };
}

interface RankedRow {
  readonly shopUserId: string;
  readonly activeCount: number;
  readonly lastSelectedMs: number; // -Infinity if never
  readonly inCooldown: boolean;
  readonly jitter: number;
}

export function rankShopsForFairExposure(args: RankArgs): readonly string[] {
  const { candidates, now, cooldownHours, seed } = args;
  if (candidates.length === 0) return [];

  const rand = seededPrng(seed);
  const cooldownMs = cooldownHours * 60 * 60 * 1000;
  const nowMs = now.getTime();

  const rows: RankedRow[] = candidates.map((c) => {
    const active = c.exposure?.activePlacementCount ?? 0;
    const lastMs =
      c.exposure?.lastSelectedAt != null
        ? new Date(c.exposure.lastSelectedAt).getTime()
        : Number.NEGATIVE_INFINITY;
    const inCooldown = Number.isFinite(lastMs) && nowMs - lastMs < cooldownMs;
    return {
      shopUserId: c.shopUserId,
      activeCount: active,
      lastSelectedMs: lastMs,
      inCooldown,
      jitter: rand(),
    };
  });

  const everyoneInCooldown = rows.every((r) => r.inCooldown);
  const effectiveCooldown = (r: RankedRow): number =>
    everyoneInCooldown ? 0 : r.inCooldown ? 1 : 0;

  rows.sort((a, b) => {
    // 1) Cooldown pushed back first (unless universal — then ignored).
    const ca = effectiveCooldown(a);
    const cb = effectiveCooldown(b);
    if (ca !== cb) return ca - cb;
    // 2) Lowest active count wins.
    if (a.activeCount !== b.activeCount) return a.activeCount - b.activeCount;
    // 3) Earliest lastSelectedAt wins (never-selected = -Infinity → first).
    if (a.lastSelectedMs !== b.lastSelectedMs)
      return a.lastSelectedMs - b.lastSelectedMs;
    // 4) Deterministic seeded jitter.
    if (a.jitter !== b.jitter) return a.jitter - b.jitter;
    // 5) Stable final tiebreak: lex id.
    return a.shopUserId.localeCompare(b.shopUserId);
  });

  return rows.map((r) => r.shopUserId);
}
