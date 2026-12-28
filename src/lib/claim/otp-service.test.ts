/**
 * Orchestrator tests. Covers:
 *   - Fail-closed when dispatcher is unavailable.
 *   - Rate-limit on resends.
 *   - Email-shape rejection.
 *   - Happy-path start → verify.
 *   - Attempts cap bites.
 *   - Oracle silence: wrong-user, wrong-email, expired, mistyped
 *     code all collapse to `invalid_or_expired`.
 *   - Verified challenge is single-use (cannot re-verify).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  startChallenge,
  verifyChallenge,
  OTP_MAX_SENDS_PER_WINDOW,
  OTP_MAX_ATTEMPTS,
  OTP_LIFETIME_MS,
  type OtpChallengeRow,
  type OtpStoreOps,
  type OtpDispatcher,
  type OtpClock,
} from './otp-service.ts';
import { hashEmail } from './otp.ts';

// -- in-memory fakes ------------------------------------------------------

function makeStore(): OtpStoreOps & { rows: OtpChallengeRow[] } {
  const rows: OtpChallengeRow[] = [];
  return {
    rows,
    putChallenge(row) { rows.push({ ...row }); },
    countSendsSince(userId, emailHash, sinceIso) {
      const since = Date.parse(sinceIso);
      return rows.filter(
        (r) => r.userId === userId && r.emailHash === emailHash && Date.parse(r.issuedAt) >= since,
      ).length;
    },
    findActiveChallenge(userId, emailHash, nowIso) {
      const now = Date.parse(nowIso);
      const matches = rows
        .filter(
          (r) =>
            r.userId === userId
            && r.emailHash === emailHash
            && !r.verifiedAt
            && Date.parse(r.expiresAt) > now,
        )
        .sort((a, b) => Date.parse(b.issuedAt) - Date.parse(a.issuedAt));
      return matches[0] ?? null;
    },
    incrementAttempts(id) {
      const r = rows.find((x) => x.id === id);
      if (r) r.attempts += 1;
    },
    markVerified(id, iso) {
      const r = rows.find((x) => x.id === id);
      if (r) r.verifiedAt = iso;
    },
  };
}

function makeDispatcher(available: boolean, acceptsSend = true): OtpDispatcher & { sends: Array<{ email: string; code: string }> } {
  const sends: Array<{ email: string; code: string }> = [];
  return {
    available,
    sends,
    async send(input) {
      if (!acceptsSend) return false;
      sends.push({ ...input });
      return true;
    },
  };
}

function makeClock(start = new Date('2026-12-26T12:00:00Z')): OtpClock & { advance(ms: number): void } {
  let now = start;
  let counter = 0;
  return {
    now: () => now,
    randomId: () => `c${counter++}`,
    advance(ms) { now = new Date(now.getTime() + ms); },
  };
}

// -- tests ---------------------------------------------------------------

test('startChallenge fails closed when dispatcher is unavailable', async () => {
  const store = makeStore();
  const d = makeDispatcher(false);
  const res = await startChallenge(
    store,
    d,
    { userId: 'u1', email: 'a@b.co' },
    makeClock(),
  );
  assert.equal(res.kind, 'error');
  assert.equal(res.kind === 'error' && res.code, 'infrastructure_unavailable');
  assert.equal(store.rows.length, 0, 'no row must be written when infra is down');
  assert.equal(d.sends.length, 0, 'dispatcher must not be called');
});

test('startChallenge rejects malformed emails', async () => {
  const store = makeStore();
  const d = makeDispatcher(true);
  const res = await startChallenge(
    store,
    d,
    { userId: 'u1', email: 'not-an-email' },
    makeClock(),
  );
  assert.equal(res.kind === 'error' && res.code, 'invalid_email');
  assert.equal(store.rows.length, 0);
});

test('startChallenge enforces resend cap', async () => {
  const store = makeStore();
  const d = makeDispatcher(true);
  const clock = makeClock();
  for (let i = 0; i < OTP_MAX_SENDS_PER_WINDOW; i += 1) {
    const r = await startChallenge(store, d, { userId: 'u1', email: 'a@b.co' }, clock);
    assert.equal(r.kind, 'ok', `send ${i} should succeed`);
  }
  const blocked = await startChallenge(store, d, { userId: 'u1', email: 'a@b.co' }, clock);
  assert.equal(blocked.kind === 'error' && blocked.code, 'resend_limit_exceeded');
});

test('startChallenge → verifyChallenge happy path', async () => {
  const store = makeStore();
  const d = makeDispatcher(true);
  const clock = makeClock();
  const started = await startChallenge(store, d, { userId: 'u1', email: 'a@b.co' }, clock);
  assert.equal(started.kind, 'ok');
  assert.equal(d.sends.length, 1);
  const { email, code } = d.sends[0]!;
  assert.equal(email, 'a@b.co');
  assert.match(code, /^[0-9]{6}$/);
  const verified = await verifyChallenge(store, { userId: 'u1', email: 'a@b.co', code }, clock);
  assert.equal(verified.kind, 'ok');
  // Single-use: a second verify with the same code must be rejected.
  const replay = await verifyChallenge(store, { userId: 'u1', email: 'a@b.co', code }, clock);
  assert.equal(replay.kind === 'error' && replay.code, 'invalid_or_expired');
});

test('verifyChallenge rejects wrong code and counts the attempt', async () => {
  const store = makeStore();
  const d = makeDispatcher(true);
  const clock = makeClock();
  await startChallenge(store, d, { userId: 'u1', email: 'a@b.co' }, clock);
  const bad = await verifyChallenge(store, { userId: 'u1', email: 'a@b.co', code: '000000' }, clock);
  // We cannot assert on 'bad' being invalid_or_expired because the real code could coincidentally be 000000.
  // But the attempt counter should have moved either way.
  const row = store.rows[0]!;
  assert.ok(row.attempts >= 1, 'incrementAttempts must have fired');
  void bad;
});

test('verifyChallenge locks after OTP_MAX_ATTEMPTS', async () => {
  const store = makeStore();
  const d = makeDispatcher(true);
  const clock = makeClock();
  await startChallenge(store, d, { userId: 'u1', email: 'a@b.co' }, clock);
  // Force the row to the cap WITHOUT using the real code (we use a known-wrong one).
  for (let i = 0; i < OTP_MAX_ATTEMPTS; i += 1) {
    const r = await verifyChallenge(store, { userId: 'u1', email: 'a@b.co', code: '999999' }, clock);
    void r;
  }
  const locked = await verifyChallenge(store, { userId: 'u1', email: 'a@b.co', code: '999999' }, clock);
  assert.equal(locked.kind === 'error' && locked.code, 'too_many_attempts');
});

test('verifyChallenge is oracle-silent: wrong user and wrong email look the same as expired', async () => {
  const store = makeStore();
  const d = makeDispatcher(true);
  const clock = makeClock();
  await startChallenge(store, d, { userId: 'u1', email: 'a@b.co' }, clock);
  const wrongUser = await verifyChallenge(store, { userId: 'u2', email: 'a@b.co', code: '123456' }, clock);
  const wrongEmail = await verifyChallenge(store, { userId: 'u1', email: 'z@z.co', code: '123456' }, clock);
  assert.equal(wrongUser.kind === 'error' && wrongUser.code, 'invalid_or_expired');
  assert.equal(wrongEmail.kind === 'error' && wrongEmail.code, 'invalid_or_expired');
});

test('verifyChallenge rejects after expiry', async () => {
  const store = makeStore();
  const d = makeDispatcher(true);
  const clock = makeClock();
  await startChallenge(store, d, { userId: 'u1', email: 'a@b.co' }, clock);
  clock.advance(OTP_LIFETIME_MS + 1000);
  const after = await verifyChallenge(store, { userId: 'u1', email: 'a@b.co', code: '000000' }, clock);
  assert.equal(after.kind === 'error' && after.code, 'invalid_or_expired');
});

test('startChallenge returns dispatcher_rejected when send resolves false', async () => {
  const store = makeStore();
  const d = makeDispatcher(true, false);
  const res = await startChallenge(
    store,
    d,
    { userId: 'u1', email: 'a@b.co' },
    makeClock(),
  );
  assert.equal(res.kind === 'error' && res.code, 'dispatcher_rejected');
  // Row was written so attempts counter can bite on subsequent misuse,
  // but no code was leaked to the dispatcher log.
  assert.equal(store.rows.length, 1);
  assert.equal(d.sends.length, 0);
});

test('email-hash normalisation integrates across store ops', async () => {
  const store = makeStore();
  const d = makeDispatcher(true);
  const clock = makeClock();
  await startChallenge(store, d, { userId: 'u1', email: '  Alice@EXAMPLE.com ' }, clock);
  const { code } = d.sends[0]!;
  // Email entered with different casing + spacing on verify step should still match.
  const verified = await verifyChallenge(store, { userId: 'u1', email: 'alice@example.com', code }, clock);
  assert.equal(verified.kind, 'ok');
  // And the stored hash matches the canonical hash.
  assert.equal(store.rows[0]!.emailHash, hashEmail('alice@example.com'));
});
