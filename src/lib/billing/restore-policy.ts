import type { ShopSubscription } from '../types.ts';

/**
 * CC-W3-1 — persistence restore policy (Option C, owner-sealed 2026-12-19).
 *
 * Until NEX has a properly designed, independently verified provider
 * confirmation record, no persisted subscription row may establish paid
 * status merely because `billingActive: true` (or a paid planId / active
 * status) appears in the on-disk JSON.
 *
 * Rules applied here:
 *  1. Restore MUST fail closed for paid status. A persisted row that looks
 *     paid is rewritten to a Free, non-entitled row before it enters the
 *     in-memory store.
 *  2. Unrelated subscription info (userId) is preserved. Billing-specific
 *     fields (planId/market/status/renewedAt/expiresAt/billingActive) are
 *     deliberately replaced — these ARE the suspect fields, so there is
 *     no "unrelated" subset to retain.
 *  3. The decision is NOT silent. Every rewrite logs a diagnostic naming
 *     the userId and the rejected (planId, market, status, billingActive)
 *     tuple so an operator can diagnose why a user downgraded on boot.
 *  4. No confirmation-receipt schema is added in this task. Any future
 *     paid-write path is a separately authorised workstream.
 *
 * This file is a PURE function with no store dependency so the policy can
 * be exercised in isolation by `restore-policy.test.ts`. The in-memory
 * store calls it once per row during `load()`.
 */

type RawRow = unknown;

export interface RestoreDiagnostic {
  userId: string;
  reason: 'paid_looking_rejected' | 'malformed_dropped';
  rejected?: {
    planId?: unknown;
    market?: unknown;
    status?: unknown;
    billingActive?: unknown;
  };
}

/**
 * Normalise one persisted subscription row. Returns:
 *  - the row unchanged when it is a well-formed Free non-entitled row
 *  - a replacement Free non-entitled row when the input looks paid
 *  - `null` when the input is malformed beyond repair (caller should drop)
 *
 * The second return slot carries a diagnostic the caller logs. Pure — no
 * side effects.
 */
export function sanitiseRestoredSubscription(
  userIdKey: string,
  row: RawRow,
): { row: ShopSubscription | null; diagnostic: RestoreDiagnostic | null } {
  if (!row || typeof row !== 'object') {
    return {
      row: null,
      diagnostic: { userId: userIdKey, reason: 'malformed_dropped' },
    };
  }
  const r = row as Record<string, unknown>;
  const userId = typeof r.userId === 'string' && r.userId.length > 0 ? r.userId : userIdKey;

  const planId = r.planId;
  const status = r.status;
  const billingActive = r.billingActive;
  const market = r.market;

  const looksPaid =
    billingActive === true ||
    planId === 'uk_monthly' ||
    planId === 'asia_monthly' ||
    status === 'active' ||
    market === 'UK' ||
    market === 'ASIA';

  if (looksPaid) {
    const safe: ShopSubscription = {
      userId,
      planId: 'free',
      market: null,
      status: 'none',
      billingActive: false,
    };
    return {
      row: safe,
      diagnostic: {
        userId,
        reason: 'paid_looking_rejected',
        rejected: { planId, market, status, billingActive },
      },
    };
  }

  // Well-formed Free row path. Normalise the shape so downstream code can
  // trust the invariant (planId:'free', market:null, status:'none',
  // billingActive:false). We do not pass through raw unknown fields —
  // Option C's guarantee is that nothing beyond this boundary can read a
  // paid-looking value from a persisted record.
  const safe: ShopSubscription = {
    userId,
    planId: 'free',
    market: null,
    status: typeof status === 'string' && (status === 'none' || status === 'expired' || status === 'cancelled') ? status : 'none',
    billingActive: false,
  };
  return { row: safe, diagnostic: null };
}

/**
 * Persist-boundary sanitiser (owner-sealed 2026-12-19, extending Option C
 * from the load boundary to the write boundary). Walks the in-memory
 * subscriptions map and demotes any paid-looking row IN PLACE to Free
 * non-entitled. Returns the diagnostics so the caller can log them.
 *
 * This closes the escape-hatch concern: even if `__unsafe_loadStore()` is
 * used to write `store.subscriptions[x] = paidRow`, the row will be
 * demoted on the very next persist, preventing paid state from reaching
 * disk AND preventing it from being observed on the next load.
 *
 * Pure except for the in-place mutation of the passed map. Tested in
 * isolation by `restore-policy.test.ts`.
 */
export function sanitiseInMemorySubscriptionsForPersist(
  subscriptions: Record<string, ShopSubscription>,
): RestoreDiagnostic[] {
  const diags: RestoreDiagnostic[] = [];
  for (const [key, row] of Object.entries(subscriptions)) {
    const r = row as unknown as Record<string, unknown>;
    const looksPaid =
      r.billingActive === true ||
      r.planId === 'uk_monthly' ||
      r.planId === 'asia_monthly' ||
      r.status === 'active' ||
      r.market === 'UK' ||
      r.market === 'ASIA';
    if (!looksPaid) continue;
    const userId = typeof r.userId === 'string' && r.userId.length > 0 ? r.userId : key;
    const planId = r.planId;
    const status = r.status;
    const billingActive = r.billingActive;
    const market = r.market;
    subscriptions[key] = {
      userId,
      planId: 'free',
      market: null,
      status: 'none',
      billingActive: false,
    };
    diags.push({
      userId,
      reason: 'paid_looking_rejected',
      rejected: { planId, market, status, billingActive },
    });
  }
  return diags;
}
