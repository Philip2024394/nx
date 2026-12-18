/**
 * HQ admin elevation state machine (no I/O; pure functions over values).
 *
 * Captures the policy from v4 proposal §A.3:
 *   - Idle timeout: default 30 min since last activity
 *   - Absolute cap: default 8 hours since initial step-up
 *   - Explicit revocation: a separate boolean, immediate
 *
 * The storage of elevation records (in `admin_elevations`) is a future
 * concern; this module determines state from the record values.
 */

export interface ElevationRecord {
  /** Unique id — issued at step-up time. */
  id: string;
  /** NEX ID of the elevated user. */
  nexId: string;
  /** Moment of initial step-up (ISO). */
  elevatedAt: string;
  /** Moment of last privileged action (ISO). Updated on every use. */
  lastUsedAt: string;
  /** True once an admin (self or another) revokes this elevation. */
  revokedAt?: string;
}

export interface ElevationPolicy {
  idleMs: number;
  absoluteCapMs: number;
}

export const DEFAULT_POLICY: ElevationPolicy = {
  idleMs: 30 * 60 * 1000,         // 30 minutes
  absoluteCapMs: 8 * 60 * 60 * 1000, // 8 hours
};

export type ElevationStatus =
  | { ok: true }
  | { ok: false; reason: 'revoked' | 'idle_timeout' | 'absolute_cap' | 'malformed' };

export function checkElevation(
  rec: ElevationRecord,
  now: Date,
  policy: ElevationPolicy = DEFAULT_POLICY,
): ElevationStatus {
  if (rec.revokedAt) return { ok: false, reason: 'revoked' };

  const elevatedAt = Date.parse(rec.elevatedAt);
  const lastUsedAt = Date.parse(rec.lastUsedAt);
  const t = now.getTime();
  if (!Number.isFinite(elevatedAt) || !Number.isFinite(lastUsedAt)) {
    return { ok: false, reason: 'malformed' };
  }

  if (t - elevatedAt > policy.absoluteCapMs) {
    return { ok: false, reason: 'absolute_cap' };
  }
  if (t - lastUsedAt > policy.idleMs) {
    return { ok: false, reason: 'idle_timeout' };
  }
  return { ok: true };
}

/**
 * Returns a new record with `lastUsedAt` advanced to `now`. Does not
 * mutate the input. Caller must persist.
 */
export function touch(rec: ElevationRecord, now: Date): ElevationRecord {
  return { ...rec, lastUsedAt: now.toISOString() };
}

/** Returns a new record with `revokedAt` set, if not already revoked. */
export function revoke(rec: ElevationRecord, now: Date): ElevationRecord {
  if (rec.revokedAt) return rec;
  return { ...rec, revokedAt: now.toISOString() };
}
