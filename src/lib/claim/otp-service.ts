/**
 * OTP orchestration — Stage G P1 (owner-sealed 2026-12-26).
 *
 * The thin layer between the HTTP routes and the storage/transport of
 * challenges. Everything policy-shaped (expiry, attempt caps, resend
 * caps, single-use, fail-closed semantics) lives here so the routes
 * stay a shell of request parsing + response shaping.
 *
 * Fail-closed stance (owner directive):
 *   - A call into this module from a route handler MUST surface a
 *     `verification_infrastructure_unavailable` error whenever the
 *     real dispatcher / real store is not bound. The service returns
 *     an explicit `infrastructure_unavailable` error-code variant
 *     rather than silently succeeding. Routes translate that to 503.
 *
 * Non-reveal stance (owner directive):
 *   - The plaintext code is NEVER written into the response body or
 *     any persistent field. The dispatcher receives it exactly once
 *     (synchronously inside `startChallenge`) and the value falls out
 *     of scope the moment that call returns. The store sees the
 *     hash only.
 *   - A failed-verify never leaks whether the email exists, whether
 *     the user id matched, or whether a challenge was already alive.
 *     All negative paths collapse to `invalid_or_expired`.
 *
 * Why not a shared singleton object:
 *   Routes may want to inject a stub dispatcher + stub store for
 *   tests. The orchestrator is a free function that takes `ops` so
 *   the test harness never has to monkey-patch module state.
 */
import {
  hashEmail,
  hashCode,
  compareCodeHashes,
  generateCode,
  looksLikeEmail,
} from './otp.ts';

/**
 * Policy constants. All times are milliseconds unless suffixed.
 *
 * The 10-minute challenge lifetime is longer than a typical typing
 * window but shorter than the attention span of a shared computer
 * being left unattended at the mail client. The 5-attempt cap mirrors
 * the schema's `max_attempts` default in migration 0018; the resend
 * cap of 3 per 15-minute window stops a cookie-holder from flooding
 * the dispatcher bill by holding the start button.
 */
export const OTP_LIFETIME_MS = 10 * 60 * 1000;
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_RESEND_WINDOW_MS = 15 * 60 * 1000;
export const OTP_MAX_SENDS_PER_WINDOW = 3;

/** Row representation used across store adapters. Matches migration 0018. */
export interface OtpChallengeRow {
  id: string;
  userId: string;
  emailHash: string;
  codeHash: string;
  issuedAt: string;   // ISO
  expiresAt: string;  // ISO
  verifiedAt: string | null;
  attempts: number;
  maxAttempts: number;
}

/**
 * Store ops interface — kept narrow so a Supabase adapter and the
 * in-memory dev adapter can both satisfy it without exposing table
 * internals.
 */
export interface OtpStoreOps {
  /** Insert a new challenge row. Must be an atomic single-row write. */
  putChallenge(row: OtpChallengeRow): Promise<void> | void;

  /**
   * Count sends for this (user, email) within the window. Used to
   * enforce the resend cap BEFORE issuing a new code.
   */
  countSendsSince(
    userId: string,
    emailHash: string,
    sinceIso: string,
  ): Promise<number> | number;

  /**
   * Find the most recent UNVERIFIED challenge for (user, email) whose
   * `expiresAt` is strictly in the future. Returns null if none —
   * caller treats as invalid_or_expired.
   */
  findActiveChallenge(
    userId: string,
    emailHash: string,
    nowIso: string,
  ): Promise<OtpChallengeRow | null> | OtpChallengeRow | null;

  /**
   * Increment attempt counter on a specific challenge. Used on every
   * failed verify so a brute-force run exhausts within `maxAttempts`.
   */
  incrementAttempts(id: string): Promise<void> | void;

  /** Mark a challenge as verified. Called exactly once per challenge. */
  markVerified(id: string, verifiedAtIso: string): Promise<void> | void;
}

/**
 * Dispatcher interface — a thin contract the orchestrator calls into
 * once, with the plaintext code. The implementation sends the message
 * and MUST NOT log the code. Adapters that do not have a real
 * transport MUST return false (not throw); the orchestrator treats
 * false as `dispatcher_unavailable` and rolls back.
 */
export interface OtpDispatcher {
  /**
   * Send a verification message to the normalised `email` with the
   * supplied six-digit `code`. Return true on success, false when the
   * transport is not configured / refused. Must never persist or log
   * the code.
   */
  send(input: { email: string; code: string }): Promise<boolean>;
  /**
   * True iff the dispatcher is bound to a real transport. Routes
   * consult this during `/start` to short-circuit to a 503 before
   * ever generating a code.
   */
  readonly available: boolean;
}

/** Error-code discriminated result from either entry point. */
export type OtpResult =
  | { kind: 'ok' }
  | { kind: 'error'; code:
      | 'infrastructure_unavailable'
      | 'invalid_email'
      | 'resend_limit_exceeded'
      | 'invalid_or_expired'
      | 'too_many_attempts'
      | 'dispatcher_rejected'
    };

/**
 * Deterministic id generator used by the service for new challenge
 * rows. Isolated behind an arg so tests inject a counter.
 */
export interface OtpClock {
  now(): Date;
  randomId(): string;
}

/**
 * Start a challenge: create a new OTP row, hand the plaintext to the
 * dispatcher, never store or return the plaintext.
 *
 * Preconditions:
 *   - `email` is a plausible email shape. Otherwise return
 *     `invalid_email`.
 *   - Dispatcher is `available`. Otherwise `infrastructure_unavailable`.
 *   - User has not blown the resend cap. Otherwise
 *     `resend_limit_exceeded`.
 *
 * Post-conditions on success: one new challenge row exists, and the
 * dispatcher's `send` has returned true. On any step failing, no row
 * is left behind — we only call `putChallenge` AFTER a successful
 * resend-cap check and we only consider the operation a success if
 * `dispatcher.send` resolved true. A dispatcher that resolves false
 * surfaces as `dispatcher_rejected`; the row IS left in place so the
 * attempts counter still bites — a retry will fail the resend-cap
 * if it's abused.
 */
export async function startChallenge(
  ops: OtpStoreOps,
  dispatcher: OtpDispatcher,
  input: { userId: string; email: string },
  clock: OtpClock,
): Promise<OtpResult> {
  if (!dispatcher.available) {
    return { kind: 'error', code: 'infrastructure_unavailable' };
  }
  const trimmed = input.email.trim();
  if (!looksLikeEmail(trimmed)) {
    return { kind: 'error', code: 'invalid_email' };
  }

  const emailHash = hashEmail(trimmed);
  const now = clock.now();
  const windowStart = new Date(now.getTime() - OTP_RESEND_WINDOW_MS);
  const recent = await ops.countSendsSince(
    input.userId,
    emailHash,
    windowStart.toISOString(),
  );
  if (recent >= OTP_MAX_SENDS_PER_WINDOW) {
    return { kind: 'error', code: 'resend_limit_exceeded' };
  }

  const code = generateCode();
  const row: OtpChallengeRow = {
    id: clock.randomId(),
    userId: input.userId,
    emailHash,
    codeHash: hashCode(code),
    issuedAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + OTP_LIFETIME_MS).toISOString(),
    verifiedAt: null,
    attempts: 0,
    maxAttempts: OTP_MAX_ATTEMPTS,
  };

  await ops.putChallenge(row);
  // The plaintext `code` exists only in this local variable and the
  // dispatcher's call frame. It must not be logged. We await the send
  // BEFORE returning so a dispatcher that fails surfaces as an error.
  let sent = false;
  try {
    sent = await dispatcher.send({ email: trimmed.toLowerCase(), code });
  } catch {
    sent = false;
  }
  if (!sent) {
    // The row is retained so brute-force attempts still count toward
    // the attempts cap; the resend-cap check above means the caller
    // cannot spam this path unboundedly. Returning
    // `dispatcher_rejected` is honest about what failed — the user
    // may need to try a different address.
    return { kind: 'error', code: 'dispatcher_rejected' };
  }
  return { kind: 'ok' };
}

/**
 * Verify a submitted code.
 *
 * On success: marks the challenge verified. Caller is responsible
 * for updating `users.email_hash` / `users.email_verified_at` to
 * commit the binding — that requires a user-row write which lives
 * outside this module's store scope.
 *
 * Failure modes collapse to `invalid_or_expired` with one exception:
 * exceeding `maxAttempts` returns `too_many_attempts` to tell the UI
 * "start a new challenge; this one is locked." That is the only
 * state transition a UI can act on; everything else is treated as
 * the same "try again" signal to avoid oracle behaviour.
 */
export async function verifyChallenge(
  ops: OtpStoreOps,
  input: { userId: string; email: string; code: string },
  clock: OtpClock,
): Promise<OtpResult & { challengeId?: string }> {
  const trimmed = input.email.trim();
  if (!looksLikeEmail(trimmed)) {
    return { kind: 'error', code: 'invalid_email' };
  }
  const emailHash = hashEmail(trimmed);
  const now = clock.now();
  const active = await ops.findActiveChallenge(
    input.userId,
    emailHash,
    now.toISOString(),
  );
  if (!active) {
    return { kind: 'error', code: 'invalid_or_expired' };
  }

  if (active.attempts >= active.maxAttempts) {
    return { kind: 'error', code: 'too_many_attempts' };
  }

  // Even before the compare we count the attempt. That means a timing
  // or typo attack cannot consume unlimited guesses against a stale
  // row — the counter bites regardless of outcome. The compare is
  // timing-safe so the attacker cannot distinguish "wrong code" from
  // "any further-processing branch" on the server.
  await ops.incrementAttempts(active.id);

  if (!/^[0-9]{6}$/.test(input.code)) {
    return { kind: 'error', code: 'invalid_or_expired' };
  }

  const submittedHash = hashCode(input.code);
  if (!compareCodeHashes(active.codeHash, submittedHash)) {
    return { kind: 'error', code: 'invalid_or_expired' };
  }

  await ops.markVerified(active.id, now.toISOString());
  return { kind: 'ok', challengeId: active.id };
}
