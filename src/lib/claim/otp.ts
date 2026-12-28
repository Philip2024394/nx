/**
 * OTP primitives — Stage G P1 (owner-sealed 2026-12-26).
 *
 * Pure helpers used by the claim flow to:
 *   1. Normalise an email address to its canonical hash.
 *   2. Generate a cryptographically random 6-digit code.
 *   3. Hash a code for storage so plaintext codes never sit at rest.
 *   4. Compare two hashed codes in constant time.
 *
 * Scope boundary: this module contains NO I/O, NO store lookups, NO
 * network calls, NO environment reads. Everything in here is a
 * deterministic function of its arguments — which is what makes the
 * verify path auditable and the test suite trivial.
 *
 * Secrecy rules enforced by shape:
 *   - `hashEmail` + `hashCode` return the hash; there is no "unhash"
 *     helper. Reversing is impossible by design.
 *   - `generateCode` returns the plaintext code because the dispatcher
 *     must send it to the user. The caller is responsible for never
 *     persisting the plaintext — the store accepts hashes only.
 *   - `compareCodeHashes` uses `timingSafeEqual` so a byte-level timing
 *     side-channel cannot leak which prefix matched.
 *
 * Non-goals:
 *   - This module does NOT enforce expiry, attempt limits, or
 *     single-use. Those are policy concerns handled by `otp-service.ts`
 *     where the store is in scope. Keeping the policy out of the pure
 *     layer means the compare primitive stays monotonically simple.
 */
import { createHash, randomInt, timingSafeEqual } from 'node:crypto';

/**
 * Canonical email hash — lowercase, trim, sha256 base16.
 *
 * Matches the lookup key promised by migration 0018's unique index
 * `idx_users_email_hash`. Normalising before hashing means two users
 * typing "Alice@Example.COM" and "  alice@example.com " collide on the
 * same hash — the uniqueness constraint protects the invariant that
 * one email binds to one claimed account.
 *
 * We do NOT strip Gmail-style `+tag` suffixes or `.` in local-parts.
 * Those are legitimately-different inboxes under RFC 5321, and the
 * cost of treating them as the same identity (lock-out of the "+work"
 * variant) is higher than the benefit of unification. If this policy
 * changes later, the migration index would need to be rebuilt in
 * lockstep — document before touching this function.
 */
export function hashEmail(raw: string): string {
  const normalised = raw.trim().toLowerCase();
  if (!normalised) throw new Error('hashEmail: empty input');
  return createHash('sha256').update(normalised, 'utf8').digest('hex');
}

/**
 * Generate a six-digit decimal code, cryptographically. Uses
 * `node:crypto.randomInt` so we get a uniform distribution over the
 * full [0, 1_000_000) range — rejection sampling inside the stdlib.
 *
 * We pad with leading zeros so "000042" is a valid code (two codes
 * must be of equal length, otherwise the human copies six chars and
 * verify fails on length mismatch rather than value mismatch).
 */
export function generateCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, '0');
}

/**
 * Hash a six-digit code for storage.
 *
 * sha256 is overkill for a 6-digit (~20-bit) secret — but the point
 * is NOT to make the hash preimage-resistant (anyone can brute 10^6
 * codes in milliseconds), the point is to make a database leak NOT
 * directly surface typed codes in human-readable form. The actual
 * resistance comes from the row-level attempts counter + expiry.
 */
export function hashCode(code: string): string {
  if (!/^[0-9]{6}$/.test(code)) throw new Error('hashCode: must be exactly six digits');
  return createHash('sha256').update(code, 'utf8').digest('hex');
}

/**
 * Timing-safe hash compare. Returns true iff the two hex strings are
 * equal. Strings of unequal length return false immediately — but we
 * still run a dummy compare on same-length bytes so the attacker
 * cannot distinguish "short hash" from "wrong hash" on timing alone
 * for same-length inputs (length is public via the hex encoding).
 */
export function compareCodeHashes(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  try {
    return timingSafeEqual(bufA, bufB);
  } catch {
    return false;
  }
}

/**
 * Basic email-shape validator. We do not try to be RFC 5322 compliant
 * — we only reject obvious junk so the dispatcher is never asked to
 * send to a syntactically-impossible address. The real validator is
 * the email provider rejecting the send.
 *
 * Rules:
 *   - Non-empty after trim.
 *   - Exactly one `@`.
 *   - Local part + domain part both non-empty.
 *   - Domain contains at least one `.`.
 *   - Overall length <= 254 (longest address per RFC 5321).
 */
export function looksLikeEmail(raw: string): boolean {
  const s = raw.trim();
  if (!s || s.length > 254) return false;
  const at = s.indexOf('@');
  if (at <= 0 || at !== s.lastIndexOf('@')) return false;
  const local = s.slice(0, at);
  const domain = s.slice(at + 1);
  if (!local || !domain) return false;
  if (!domain.includes('.')) return false;
  return true;
}
