import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  issue,
  verify,
  registerFailedAttempt,
  markConsumed,
  markAcknowledged,
  isViableRecoveryRoute,
  canonicalise,
  RECOVERY_CONSTANTS,
} from './recovery.ts';

test('issue produces plaintext and hashed record with 256 bits of entropy', () => {
  const r = issue({ userId: 'u1' });
  // 32 random bytes → 52 base-32 chars, grouped in 4s with dashes = 65 chars
  const stripped = r.plaintext.replace(/-/g, '');
  assert.equal(stripped.length, 52);
  // Alphabet is Crockford base32 (no I, L, O, U).
  assert.ok(/^[0-9A-HJKMNP-TV-Z]+$/.test(stripped), `stripped="${stripped}"`);
  assert.equal(r.record.userId, 'u1');
  assert.equal(r.record.codeHash.length, 64); // sha256 hex
  assert.equal(r.record.attempts, 0);
  assert.equal(r.record.consumedAt, undefined);
  assert.equal(r.record.lockedAt, undefined);
  // The plaintext MUST NOT appear anywhere in the record.
  const serialised = JSON.stringify(r.record);
  assert.ok(!serialised.includes(r.plaintext));
  assert.ok(!serialised.includes(canonicalise(r.plaintext)));
});

test('issue rejects empty userId', () => {
  assert.throws(() => issue({ userId: '' }));
});

test('issue produces distinct codes on each call', () => {
  const a = issue({ userId: 'u1' });
  const b = issue({ userId: 'u1' });
  assert.notEqual(a.plaintext, b.plaintext);
  assert.notEqual(a.record.codeHash, b.record.codeHash);
});

test('verify accepts the correct plaintext', () => {
  const r = issue({ userId: 'u1' });
  const v = verify(r.plaintext, r.record);
  assert.equal(v.ok, true);
});

test('verify accepts the plaintext even when dashes are stripped', () => {
  const r = issue({ userId: 'u1' });
  const noDashes = r.plaintext.replace(/-/g, '');
  const v = verify(noDashes, r.record);
  assert.equal(v.ok, true);
});

test('verify tolerates whitespace around the user-typed code', () => {
  const r = issue({ userId: 'u1' });
  const padded = `  ${r.plaintext}  \n`;
  const v = verify(padded, r.record);
  assert.equal(v.ok, true);
});

test('verify rejects a wrong plaintext as not_found', () => {
  const r = issue({ userId: 'u1' });
  const v = verify('wrong-code-even-if-same-length-roughly', r.record);
  assert.equal(v.ok, false);
  if (!v.ok) assert.equal(v.reason, 'not_found');
});

test('verify rejects when record is null', () => {
  const v = verify('anything', null);
  assert.equal(v.ok, false);
  if (!v.ok) assert.equal(v.reason, 'not_found');
});

test('verify rejects a consumed record even with correct plaintext', () => {
  const r = issue({ userId: 'u1' });
  const consumed = markConsumed(r.record);
  const v = verify(r.plaintext, consumed);
  assert.equal(v.ok, false);
  if (!v.ok) assert.equal(v.reason, 'consumed');
});

test('verify rejects a locked record even with correct plaintext', () => {
  const r = issue({ userId: 'u1' });
  let rec = r.record;
  for (let i = 0; i < RECOVERY_CONSTANTS.MAX_ATTEMPTS; i++) rec = registerFailedAttempt(rec);
  assert.ok(rec.lockedAt);
  const v = verify(r.plaintext, rec);
  assert.equal(v.ok, false);
  if (!v.ok) assert.equal(v.reason, 'locked');
});

test('registerFailedAttempt increments attempts and locks at the max', () => {
  const r = issue({ userId: 'u1' });
  let rec = r.record;
  assert.equal(rec.attempts, 0);
  rec = registerFailedAttempt(rec);
  assert.equal(rec.attempts, 1);
  assert.equal(rec.lockedAt, undefined);
  for (let i = 1; i < RECOVERY_CONSTANTS.MAX_ATTEMPTS; i++) rec = registerFailedAttempt(rec);
  assert.equal(rec.attempts, RECOVERY_CONSTANTS.MAX_ATTEMPTS);
  assert.ok(rec.lockedAt);
});

test('markConsumed sets consumedAt without touching other fields', () => {
  const r = issue({ userId: 'u1' });
  const rec = markConsumed(r.record);
  assert.ok(rec.consumedAt);
  assert.equal(rec.id, r.record.id);
  assert.equal(rec.codeHash, r.record.codeHash);
  assert.equal(rec.userId, r.record.userId);
  assert.equal(rec.attempts, r.record.attempts);
});

test('replayed code: a consumed code cannot verify again', () => {
  const r = issue({ userId: 'u1' });
  const first = verify(r.plaintext, r.record);
  assert.equal(first.ok, true);
  const afterConsume = markConsumed(r.record);
  const replay = verify(r.plaintext, afterConsume);
  assert.equal(replay.ok, false);
  if (!replay.ok) assert.equal(replay.reason, 'consumed');
});

test('canonicalise strips spaces and dashes and upper-cases', () => {
  assert.equal(canonicalise('abc-def gh'), 'ABCDEFGH');
});

test('canonicalise is idempotent on an already-canonical code', () => {
  assert.equal(canonicalise('ABCDEFGH'), 'ABCDEFGH');
});
