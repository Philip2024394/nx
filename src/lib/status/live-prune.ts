/**
 * Pure (React-free) helpers for live status-feed expiry.
 *
 * Split out from `live.ts` so a headless Node harness can import these
 * functions directly without dragging in React/DOM. The behaviour here
 * is the single source of truth for the "expire while open" rule —
 * `useLiveStatusFeed` in `live.ts` composes these with React state.
 */

import type { StatusFeed, StatusFeedGroup } from './client';

/**
 * Drop expired statuses + empty groups. Caller passes `nowIso` so
 * tests can advance the clock deterministically; production code
 * passes `new Date().toISOString()`.
 */
export function pruneExpiredFeed(feed: StatusFeed, nowIso: string): StatusFeed {
  const groups: StatusFeedGroup[] = [];
  for (const g of feed.groups) {
    const kept = g.statuses.filter((s) => s.expiresAt > nowIso);
    if (kept.length === 0) continue;
    groups.push({ ...g, statuses: kept });
  }
  return { groups };
}

/**
 * Milliseconds until the next-soonest `expiresAt` boundary. Null when
 * no status is pending. Clamped to ≥1 so a boundary that has just
 * passed fires on the next tick, not in a 0-ms busy loop.
 */
export function msToNextExpiry(feed: StatusFeed, now: number): number | null {
  let next = Infinity;
  for (const g of feed.groups) {
    for (const s of g.statuses) {
      const t = Date.parse(s.expiresAt);
      if (Number.isFinite(t) && t > now && t < next) next = t;
    }
  }
  if (!Number.isFinite(next)) return null;
  return Math.max(1, next - now);
}
