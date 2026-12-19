/**
 * In-memory token-bucket rate limiter — DEV / SINGLE-PROCESS GRADE.
 *
 * ┌─ HONEST LIMITS ─────────────────────────────────────────────────────┐
 * │ Scope: PER NODE PROCESS. On a multi-worker deploy (clustered node,  │
 * │ multiple serverless instances, horizontal scale behind a load       │
 * │ balancer) each worker keeps its own bucket map and the effective    │
 * │ limit becomes N_workers × the configured value. True distributed    │
 * │ rate limiting requires a shared store (Redis / Durable Object /     │
 * │ equivalent) and is deferred until the real deployment target is     │
 * │ decided. The owner has asked us NOT to introduce new third-party    │
 * │ services; this file explicitly documents the gap so no caller is    │
 * │ misled.                                                             │
 * │                                                                     │
 * │ Atomicity: `allow()` is fully synchronous (no await), so Node's     │
 * │ single-threaded event loop serialises contending callers inside     │
 * │ one process. Lost-update patterns against the token-bucket are      │
 * │ not possible here. Proven by `ratelimit.test.ts`.                   │
 * │                                                                     │
 * │ Pruning: previously the bucket map grew unboundedly as callers      │
 * │ churned through keys (one entry per guest session was never         │
 * │ reclaimed). We now evict buckets whose `updatedAt` is older than    │
 * │ `2 × windowMs` whenever the map exceeds `PRUNE_AT` entries. Because │
 * │ an expired bucket has fully refilled to the configured max, its     │
 * │ removal is behaviourally identical to keeping it — the next caller  │
 * │ gets a fresh bucket with the same starting allowance.               │
 * └─────────────────────────────────────────────────────────────────────┘
 */

interface Bucket {
  tokens: number;
  /** Last update, ms since epoch. */
  updatedAt: number;
  /** Window used at last top-up. Needed so pruning can decide expiry
   *  even when callers use multiple window sizes against the same key
   *  (not currently the case, but defensive). */
  windowMs: number;
}

const buckets = new Map<string, Bucket>();

/** Evict buckets no caller has touched for 2× their window size.
 *  Called opportunistically when the map gets large. */
const PRUNE_AT = 10_000;
function pruneIfLarge(now: number): void {
  if (buckets.size < PRUNE_AT) return;
  for (const [k, b] of buckets) {
    // 2× the window is the point at which the bucket would already be
    // fully refilled; keeping the entry adds nothing.
    if (now - b.updatedAt > 2 * b.windowMs) buckets.delete(k);
  }
}

/**
 * Consume one token from the bucket keyed by `key`. Returns true if the
 * call is allowed; false if the caller is over budget.
 *
 * `maxPerWindow`: maximum tokens the bucket holds.
 * `windowMs`: time over which a bucket refills from 0 to full.
 */
export function allow(key: string, maxPerWindow: number, windowMs: number): boolean {
  const now = Date.now();
  pruneIfLarge(now);
  const b = buckets.get(key);
  if (!b) {
    buckets.set(key, { tokens: maxPerWindow - 1, updatedAt: now, windowMs });
    return true;
  }
  // `elapsed` is clamped to 0 so a backwards clock jump cannot grant
  // free refills. If the clock steps forward we rely on the Math.min
  // below to cap the bucket at maxPerWindow.
  const elapsed = Math.max(0, now - b.updatedAt);
  const refill = (elapsed / windowMs) * maxPerWindow;
  const tokens = Math.min(maxPerWindow, b.tokens + refill);
  if (tokens < 1) {
    buckets.set(key, { tokens, updatedAt: now, windowMs });
    return false;
  }
  buckets.set(key, { tokens: tokens - 1, updatedAt: now, windowMs });
  return true;
}

/**
 * Richer variant of `allow` that returns a retry-after hint when the
 * caller is over budget. Prefer this on new call sites so the 429
 * response can carry a `Retry-After` header; existing callers of
 * `allow()` continue to work unchanged.
 *
 * `retryAfterMs` is the time until ONE token is available again,
 * rounded up to the next millisecond. When `ok=true` it is 0.
 */
export function check(
  key: string,
  maxPerWindow: number,
  windowMs: number,
): { ok: boolean; retryAfterMs: number } {
  const now = Date.now();
  pruneIfLarge(now);
  const b = buckets.get(key);
  if (!b) {
    buckets.set(key, { tokens: maxPerWindow - 1, updatedAt: now, windowMs });
    return { ok: true, retryAfterMs: 0 };
  }
  const elapsed = Math.max(0, now - b.updatedAt);
  const refill = (elapsed / windowMs) * maxPerWindow;
  const tokens = Math.min(maxPerWindow, b.tokens + refill);
  if (tokens < 1) {
    buckets.set(key, { tokens, updatedAt: now, windowMs });
    // Deficit (always < 1 when we hit this branch).
    const deficit = 1 - tokens;
    const retryAfterMs = Math.max(1, Math.ceil((deficit / maxPerWindow) * windowMs));
    return { ok: false, retryAfterMs };
  }
  buckets.set(key, { tokens: tokens - 1, updatedAt: now, windowMs });
  return { ok: true, retryAfterMs: 0 };
}

/**
 * Test-only: clear the bucket map so one test's state does not leak
 * into the next. Not exported from an index barrel; callers import
 * directly from this file. */
export function __resetRateLimitForTests(): void {
  buckets.clear();
}

/**
 * Test-only: inspect current bucket count without exposing the map.
 */
export function __rateLimitBucketCountForTests(): number {
  return buckets.size;
}
