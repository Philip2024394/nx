/**
 * In-memory OTP store adapter — Stage G P1.
 *
 * Why in-memory and not Supabase today:
 *   The owner-sealed constraint is "Do not apply migration 0018 or
 *   contact Supabase without separate owner authorisation." That
 *   leaves the OTP flow with no durable backend. Rather than ship a
 *   dead code path, we provide a process-local store so that:
 *     (a) the claim flow is testable end-to-end inside the Node
 *         test suite and Playwright,
 *     (b) the Supabase adapter (same interface, swap one import)
 *         lands as a drop-in replacement the moment 0018 is applied.
 *
 * Operational caveat:
 *   Challenges are lost on server restart. In a single-process dev
 *   environment that is acceptable — a user who kicks off an OTP
 *   just before a reload simply starts a new challenge. In a
 *   multi-process production deploy this backend is NOT suitable;
 *   the production dispatcher env check (`otp-dispatcher-prod.ts`)
 *   gates the whole feature, so the in-memory store is only ever
 *   reached in a context where the dispatcher is also unavailable
 *   and the service short-circuits to `infrastructure_unavailable`.
 */
import type { OtpChallengeRow, OtpStoreOps } from './otp-service';

const rows = new Map<string, OtpChallengeRow>();

export const memoryOtpStore: OtpStoreOps = {
  putChallenge(row) {
    rows.set(row.id, { ...row });
  },
  countSendsSince(userId, emailHash, sinceIso) {
    const since = Date.parse(sinceIso);
    let n = 0;
    for (const r of rows.values()) {
      if (r.userId === userId && r.emailHash === emailHash && Date.parse(r.issuedAt) >= since) {
        n += 1;
      }
    }
    return n;
  },
  findActiveChallenge(userId, emailHash, nowIso) {
    const now = Date.parse(nowIso);
    let best: OtpChallengeRow | null = null;
    for (const r of rows.values()) {
      if (
        r.userId === userId
        && r.emailHash === emailHash
        && !r.verifiedAt
        && Date.parse(r.expiresAt) > now
      ) {
        if (!best || Date.parse(r.issuedAt) > Date.parse(best.issuedAt)) {
          best = r;
        }
      }
    }
    return best ? { ...best } : null;
  },
  incrementAttempts(id) {
    const r = rows.get(id);
    if (r) r.attempts += 1;
  },
  markVerified(id, iso) {
    const r = rows.get(id);
    if (r) r.verifiedAt = iso;
  },
};

/**
 * Expose a "find most recent verified challenge within window" helper
 * for the claim route — it needs to confirm a verified OTP exists
 * for (user, email) within a short window before accepting the
 * claim. Kept out of the formal `OtpStoreOps` interface because
 * verification-gate lookup is NOT an OTP-service concern.
 */
export function findRecentVerified(
  userId: string,
  emailHash: string,
  minVerifiedAt: Date,
): OtpChallengeRow | null {
  let best: OtpChallengeRow | null = null;
  for (const r of rows.values()) {
    if (
      r.userId === userId
      && r.emailHash === emailHash
      && r.verifiedAt
      && Date.parse(r.verifiedAt) >= minVerifiedAt.getTime()
    ) {
      if (!best || Date.parse(r.verifiedAt) > Date.parse(best.verifiedAt!)) {
        best = r;
      }
    }
  }
  return best ? { ...best } : null;
}

/** Test-only reset. Never exported to prod code paths. */
export function __resetMemoryOtpStore(): void {
  rows.clear();
}
