/**
 * Per-session persistent daily write-op bucket (v5.2 §5).
 *
 * Guards against a single compromised guest session burning through the
 * process-local in-memory rate limit by rotating request shape. The
 * counter lives on the `Session` row (see `src/lib/types.ts` Session)
 * and is therefore durable across the file-backed store's persistSoon()
 * cycle — unlike `src/lib/ratelimit.ts` which is process-local only.
 *
 * Semantics:
 *   - `date` is the server's current UTC day as `YYYY-MM-DD`.
 *   - `count` increments on every accepted mutation.
 *   - When the stored `date` is older than today, the bucket rolls
 *     over: new date, count resets to 0.
 *   - A write is rejected when the ROLLED-OVER count would exceed
 *     `DAILY_LINK_PAGE_WRITE_CAP`.
 *
 * Note: this is a safety net, NOT the primary rate limit. The in-memory
 * `allow()` gate in `src/lib/ratelimit.ts` handles bursts; the bucket
 * handles sustained abuse within a UTC day.
 */
import type { Session } from '../types.ts';

/** v5.2: pick a generous ceiling. Real editor use peaks ~50/day; 300
 *  leaves room for heavy content migration without masking abuse. */
export const DAILY_LINK_PAGE_WRITE_CAP = 300;

type Clock = () => number;
let clock: Clock = () => Date.now();

/** Test seam — v5.2 D-V51-4. Never called from production code. */
export function __setClockForTests(fn: Clock | null): void {
  clock = fn ?? (() => Date.now());
}

function utcDayString(ms: number): string {
  const d = new Date(ms);
  // Same format on every platform (UTC, no locale drift).
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export interface BucketResult {
  accepted: boolean;
  count: number;
  cap: number;
  date: string;
}

/**
 * Attempt to consume one write-op slot on the given session. Mutates
 * `session.writeOpsBucket` in place. The caller is expected to be
 * inside the data store's load() context so the mutation is captured
 * by the next persistSoon() cycle.
 *
 * Returns `accepted:false` when the daily cap is exhausted, WITHOUT
 * advancing the count. Returns `accepted:true` and advances the count
 * otherwise.
 */
export function tryConsumeWriteOp(session: Session): BucketResult {
  const today = utcDayString(clock());
  const bucket = session.writeOpsBucket;
  if (!bucket || bucket.date !== today) {
    // Roll over (or seed).
    session.writeOpsBucket = { date: today, count: 1 };
    return { accepted: true, count: 1, cap: DAILY_LINK_PAGE_WRITE_CAP, date: today };
  }
  if (bucket.count >= DAILY_LINK_PAGE_WRITE_CAP) {
    return { accepted: false, count: bucket.count, cap: DAILY_LINK_PAGE_WRITE_CAP, date: today };
  }
  bucket.count += 1;
  return { accepted: true, count: bucket.count, cap: DAILY_LINK_PAGE_WRITE_CAP, date: today };
}

/** Readback helper for audit / observability. Non-mutating. */
export function peekWriteOpBucket(session: Session): BucketResult {
  const today = utcDayString(clock());
  const bucket = session.writeOpsBucket;
  if (!bucket) return { accepted: true, count: 0, cap: DAILY_LINK_PAGE_WRITE_CAP, date: today };
  if (bucket.date !== today) return { accepted: true, count: 0, cap: DAILY_LINK_PAGE_WRITE_CAP, date: today };
  return {
    accepted: bucket.count < DAILY_LINK_PAGE_WRITE_CAP,
    count: bucket.count,
    cap: DAILY_LINK_PAGE_WRITE_CAP,
    date: today,
  };
}
