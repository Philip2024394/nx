/**
 * NEX Daily Thought™ — deterministic daily selection.
 *
 * Owner invariant (2026-12-20): "The daily display state must belong
 * to the viewer, not to an individual contact or contact-status
 * session." and "It must not appear again when the viewer revisits or
 * refreshes the contact-status viewing experience that day."
 *
 * To satisfy that, THREE things must be stable within a given calendar
 * day on the server:
 *
 *   1. Which calendar day "today" is — we resolve it against a fixed
 *      time zone on the server (default: UTC) so that two requests
 *      made at 23:59 and 00:01 don't both receive the same thought
 *      labelled "today" from different corners of the timezone map.
 *
 *   2. Which thought corresponds to that day — a deterministic index
 *      drawn from the date, so the same date always yields the same
 *      thought regardless of which process serves the request or how
 *      many times the module has been reloaded during dev.
 *
 *   3. The viewer's "viewed today" state — handled in `store.ts`, not
 *      here. This module is pure; it never reads a request or a
 *      cookie.
 *
 * Why pure deterministic selection (and not RNG):
 *   - Horizontal scaling: once Supabase lands, two server instances
 *     computing today's thought must agree without a shared cache.
 *   - Reproducibility: tests can assert against a known date.
 *   - Zero storage: we do NOT persist "today's thought" anywhere; it
 *     is a pure function of the date and the catalog contents.
 */

import { DAILY_THOUGHT_CATALOG, type DailyThought } from './catalog';

/**
 * ISO calendar date (YYYY-MM-DD) for a given instant, evaluated in the
 * configured server time zone. Defaults to UTC because every NEX server
 * (dev and future prod) runs on UTC; the viewer's wall-clock timezone
 * does not change the identity of today's thought, which is a deliberate
 * design choice — a globally-consistent "today" avoids the cliff-edge
 * where two timezones briefly see two different thoughts.
 *
 * NEX_DAILY_THOUGHT_TZ may override (e.g. "Asia/Jakarta") if the owner
 * later decides the daily cadence should follow a specific locale.
 */
export function serverLocalDate(now: Date = new Date()): string {
  const tz = process.env.NEX_DAILY_THOUGHT_TZ || 'UTC';
  // `en-CA` renders ISO-style YYYY-MM-DD regardless of locale — avoids
  // reconstructing the string from Date.getUTC* which is error-prone
  // across month boundaries and daylight-savings.
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now);
  } catch {
    // Unknown timezone env var — fall back to UTC rather than crashing
    // the endpoint. The error will show once in server logs and the
    // selection remains stable.
    // eslint-disable-next-line no-console
    console.warn(
      `[daily-thought] invalid NEX_DAILY_THOUGHT_TZ="${tz}" — falling back to UTC.`,
    );
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'UTC',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now);
  }
}

/**
 * Deterministic 32-bit hash of a date string. Uses FNV-1a which is
 * cheap, has good distribution for short ASCII inputs, and does not
 * require a crypto import (this is not a security hash — it selects a
 * row in a static catalog). FNV-1a is a well-known public algorithm.
 */
function fnv1a32(input: string): number {
  // Explicit non-negative u32 arithmetic.
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  // Force unsigned 32-bit.
  return hash >>> 0;
}

/**
 * Pick the thought for a specific ISO calendar date.
 *
 * Contract:
 *  - Same `isoDate` → same thought, always.
 *  - Different `isoDate` → likely a different thought (not guaranteed;
 *    the catalog has ~N entries and hash collisions on the modulo are
 *    possible — the design accepts this because rotation diversity
 *    over a month matters more than per-day uniqueness over a year).
 *  - Throws if the catalog is empty (prevents a silent 500 with a
 *    confusing stack trace later).
 */
export function pickThoughtForDate(isoDate: string): DailyThought {
  if (DAILY_THOUGHT_CATALOG.length === 0) {
    throw new Error('daily-thought catalog is empty');
  }
  const idx = fnv1a32(isoDate) % DAILY_THOUGHT_CATALOG.length;
  // DAILY_THOUGHT_CATALOG is a readonly tuple with length > 0 asserted
  // above; the modulo is in range so the index is always valid.
  // The non-null assertion is sound here because idx is bounded by the
  // non-empty catalog length we just checked.
  return DAILY_THOUGHT_CATALOG[idx]!;
}

/**
 * Pick today's thought on the server. Convenience helper so callers
 * don't have to pass the date around.
 */
export function pickThoughtForToday(now: Date = new Date()): {
  thought: DailyThought;
  isoDate: string;
} {
  const isoDate = serverLocalDate(now);
  return { thought: pickThoughtForDate(isoDate), isoDate };
}
