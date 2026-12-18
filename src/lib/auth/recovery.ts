/**
 * Account recovery-code primitive.
 *
 * Shape (owner-sealed Gate A scope, 2026-12-18):
 *   - 256-bit entropy from `crypto.randomBytes(32)`.
 *   - Plaintext shown exactly once at issue time.
 *   - Only SHA-256 hash stored — plaintext never persisted, never logged,
 *     never returned by any API after the one-time display.
 *   - Single-use: a successful recovery marks the record consumed and the
 *     caller MUST issue a fresh code to replace it (owner directive:
 *     "one active recovery code; replace after successful recovery").
 *   - Attempt lockout after MAX_ATTEMPTS failed verifications, same shape
 *     as the HQ bootstrap token primitive.
 *   - NO TTL — recovery codes are long-lived by design (a user may need
 *     them months or years after claiming). This is a deliberate departure
 *     from the bootstrap-token TTL and is why this is a separate module.
 *
 * Non-disclosure principle (enforced in the ROUTE layer, not here):
 *   - This primitive returns structured reasons ('not_found' / 'consumed'
 *     / 'locked') so the ROUTE layer can decide what to surface. Routes
 *     MUST collapse every failure to one generic message so the caller
 *     cannot distinguish "unknown account" from "wrong code" from
 *     "rate-limited" from timing or wording.
 *
 * Why it mirrors `src/lib/hq/bootstrap/token.ts`:
 *   - That module is already battle-tested and audited. Copying the shape
 *     (issue → persist → verify → markConsumed / registerFailedAttempt)
 *     keeps the mental model consistent and makes future auditors able to
 *     diff the two primitives at a glance.
 *
 * What this module is NOT responsible for:
 *   - Persistence. The caller stores and retrieves `RecoveryCodeRecord`
 *     through the data store. The store layer enforces "one active per
 *     user" by refusing to issue a second active code while one exists.
 *   - Session rotation. On successful verification, the caller rotates
 *     the session (`src/lib/session/rotate.ts`) separately.
 *   - Rate limiting. The caller applies `allow(key, …)` buckets at the
 *     route handler.
 */
import { randomBytes, createHash } from 'node:crypto';

export interface RecoveryCodeRecord {
  id: string;
  /** SHA-256 hex of the plaintext. The plaintext is NEVER stored. */
  codeHash: string;
  userId: string;
  issuedAt: string;
  /** Set once consumed. Consumed codes can never recover an account. */
  consumedAt?: string;
  /** Set once the attempt counter reaches MAX_ATTEMPTS. */
  lockedAt?: string;
  /**
   * Server-recorded acknowledgement timestamp. Set ONLY when the user has
   * explicitly confirmed (via a dedicated endpoint call) that they saved
   * the plaintext. Owner directive 2026-12-18:
   *
   *   "Recovery-code acknowledgement must be represented server-side,
   *    not inferred solely from client state. Otherwise a user could
   *    dismiss the screen, lose the code, and still be allowed to sign
   *    out — defeating the protection Gate A is intended to provide."
   *
   * The "viable recovery route" predicate requires this field to be set,
   * so an issued-but-unacknowledged code does NOT unlock sign-out.
   */
  acknowledgedAt?: string;
  /** Monotonic failed-attempt count; resets only by issuing a new record. */
  attempts: number;
}

export interface IssueOptions {
  userId: string;
  now?: Date;
  idGenerator?: () => string;
}

export interface IssuedRecoveryCode {
  record: RecoveryCodeRecord;
  /**
   * The plaintext. The ONLY caller that ever sees this is the one-time
   * display surface. It must NEVER be logged, echoed to analytics, nor
   * returned by any later API call. After showing it the handler drops it.
   */
  plaintext: string;
}

const MAX_ATTEMPTS = 5;

function sha256Hex(s: string): string {
  return createHash('sha256').update(s).digest('hex');
}

function b64urlRaw(buf: Buffer): string {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * Plaintext alphabet.
 *
 * We deliberately avoid base64url for the human-facing code. base64url
 * uses `-` and `_` as valid data characters, which would collide with
 * dash-grouped display formatting ("ABCDEF-GHIJKL" vs a legitimate `-`
 * inside the payload). Instead we encode the 32-byte entropy in a
 * 32-character Crockford-style alphabet with no `-`, no `_`, no 0/O,
 * no 1/I/L, so dashes and spaces inserted for readability are
 * unambiguously separators and the user cannot misread one for another.
 *
 *   32 chars → 5 bits per char → 32 bytes of entropy = 256 bits = 52 chars.
 *
 * We group 4 chars at a time ("ABCD-EFGH-…" = 13 groups) so the code is
 * dictatable without being overwhelmingly long.
 */
// Crockford base32 alphabet: digits 0-9 then A-Z without I, L, O, U.
// Exactly 32 symbols. No visually ambiguous pair (I/L/1, O/0) and no U
// to avoid accidental profanity in the plaintext.
const CODE_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

function encodeBase32(buf: Buffer): string {
  // Encode 32 bytes (256 bits) into 52 base-32 characters.
  let bits = 0;
  let value = 0;
  let out = '';
  for (const b of buf) {
    value = (value << 8) | b;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      out += CODE_ALPHABET[(value >> bits) & 0x1f];
    }
  }
  if (bits > 0) out += CODE_ALPHABET[(value << (5 - bits)) & 0x1f];
  return out;
}

/**
 * Format the plaintext as a human-readable grouped string. Grouping is
 * COSMETIC — `canonicalise()` strips dashes/whitespace before hashing so a
 * user who types the code with, without, or with the wrong dashes succeeds.
 */
function formatForDisplay(raw: string): string {
  const groups: string[] = [];
  for (let i = 0; i < raw.length; i += 4) groups.push(raw.slice(i, i + 4));
  return groups.join('-');
}

/**
 * Canonical form used for hashing + comparison. Strips ALL non-alphanumeric
 * characters (dashes, spaces, tabs) so "ABCD-EFGH" and "abcd efgh" hash to
 * the same thing. Case is normalised to UPPERCASE so phone-dictation does
 * not fail on case drift ("A" vs "a" sound the same).
 */
export function canonicalise(input: string): string {
  return input.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
}

export function issue(opts: IssueOptions): IssuedRecoveryCode {
  if (!opts.userId) throw new Error('recovery.issue: userId required');
  const now = opts.now ?? new Date();
  const rawPlaintext = encodeBase32(randomBytes(32));
  const display = formatForDisplay(rawPlaintext);
  const record: RecoveryCodeRecord = {
    id: opts.idGenerator?.() ?? b64urlRaw(randomBytes(12)),
    codeHash: sha256Hex(canonicalise(display)),
    userId: opts.userId,
    issuedAt: now.toISOString(),
    attempts: 0,
  };
  return { record, plaintext: display };
}

export type VerifyResult =
  | { ok: true; record: RecoveryCodeRecord }
  | { ok: false; reason: 'not_found' | 'consumed' | 'locked' };

/**
 * Verify a submitted plaintext against a persisted record.
 *
 * The caller looks up the record by `sha256Hex(canonicalise(plaintext))`
 * and passes it (or null) in. We still re-check the hash inside so a
 * caller that passes the wrong record by mistake can never succeed.
 *
 * This function does NOT mutate the record. The caller persists
 * attempt-increment on failure or consumption on success separately.
 */
export function verify(
  plaintext: string,
  record: RecoveryCodeRecord | null | undefined,
): VerifyResult {
  if (!record) return { ok: false, reason: 'not_found' };
  if (record.lockedAt) return { ok: false, reason: 'locked' };
  if (record.consumedAt) return { ok: false, reason: 'consumed' };
  if (sha256Hex(canonicalise(plaintext)) !== record.codeHash) {
    return { ok: false, reason: 'not_found' };
  }
  return { ok: true, record };
}

/** Returns a new record with attempts incremented, locking at MAX_ATTEMPTS. */
export function registerFailedAttempt(
  record: RecoveryCodeRecord,
  now: Date = new Date(),
): RecoveryCodeRecord {
  const attempts = record.attempts + 1;
  const lockedAt = attempts >= MAX_ATTEMPTS ? now.toISOString() : record.lockedAt;
  return { ...record, attempts, lockedAt };
}

/**
 * Returns a new record marked consumed. The caller MUST commit this
 * atomically with the session rotation and MUST then issue a fresh
 * recovery code to replace it — a user with no active code is a user
 * who cannot sign in again after a future session loss.
 */
export function markConsumed(
  record: RecoveryCodeRecord,
  now: Date = new Date(),
): RecoveryCodeRecord {
  return { ...record, consumedAt: now.toISOString() };
}

/**
 * Returns a new record with the server-side acknowledgement timestamp
 * set. The caller invokes this ONLY in response to an explicit, authenticated
 * user action against a dedicated acknowledgement endpoint — never from
 * ambient client state. See the `acknowledgedAt` field docs.
 *
 * Idempotent: acknowledging an already-acknowledged record is a no-op
 * (returns the same instant stamped record; downstream callers compare
 * by boolean presence, not by the timestamp value).
 */
export function markAcknowledged(
  record: RecoveryCodeRecord,
  now: Date = new Date(),
): RecoveryCodeRecord {
  if (record.acknowledgedAt) return record;
  return { ...record, acknowledgedAt: now.toISOString() };
}

/**
 * A record is a "viable recovery route" if the user can rely on it to
 * recover the account AND has confirmed to the server that they have
 * saved the plaintext. Signing out is permitted only when at least one
 * such record exists for the user.
 *
 *   - NOT consumed     → still usable for a future recovery.
 *   - NOT locked       → the attempt counter has not tripped.
 *   - acknowledgedAt   → the user has told the server they saved it;
 *                        we have independent evidence of save, not just
 *                        "we showed a screen once".
 */
export function isViableRecoveryRoute(
  record: RecoveryCodeRecord | null | undefined,
): boolean {
  if (!record) return false;
  if (record.consumedAt) return false;
  if (record.lockedAt) return false;
  if (!record.acknowledgedAt) return false;
  return true;
}

export const RECOVERY_CONSTANTS = { MAX_ATTEMPTS } as const;
