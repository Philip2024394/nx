import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  issue, verify, registerFailedAttempt, markConsumed, BOOTSTRAP_CONSTANTS,
} from './token.ts';

test('issue creates a hashed record and plaintext token', () => {
  const r = issue({ boundNexId: 'NX-000042', boundEmail: ' Alice@Example.COM ' });
  assert.ok(r.plaintext.length > 20);
  assert.equal(r.record.boundEmail, 'alice@example.com'); // normalised
  assert.ok(r.record.tokenHash.length === 64); // sha256 hex
  assert.equal(r.record.attempts, 0);
  assert.equal(r.record.consumedAt, undefined);
});

test('issue rejects malformed email', () => {
  assert.throws(() => issue({ boundNexId: 'NX-1', boundEmail: 'not-an-email' }));
});

test('issue rejects empty nex id', () => {
  assert.throws(() => issue({ boundNexId: '', boundEmail: 'a@b.co' }));
});

test('verify succeeds for correct plaintext', () => {
  const { plaintext, record } = issue({ boundNexId: 'NX-1', boundEmail: 'a@b.co' });
  const v = verify(plaintext, record);
  assert.equal(v.ok, true);
});

test('verify fails for wrong plaintext', () => {
  const { record } = issue({ boundNexId: 'NX-1', boundEmail: 'a@b.co' });
  const v = verify('not-the-real-token', record);
  assert.equal(v.ok, false);
  if (!v.ok) assert.equal(v.reason, 'not_found');
});

test('verify fails when record is missing', () => {
  const v = verify('xyz', null);
  assert.equal(v.ok, false);
  if (!v.ok) assert.equal(v.reason, 'not_found');
});

test('verify fails after expiry', () => {
  const now = new Date('2026-12-18T10:00:00Z');
  const { plaintext, record } = issue({ boundNexId: 'NX-1', boundEmail: 'a@b.co', now, ttlMs: 60_000 });
  const later = new Date('2026-12-18T10:02:00Z');
  const v = verify(plaintext, record, later);
  assert.equal(v.ok, false);
  if (!v.ok) assert.equal(v.reason, 'expired');
});

test('verify fails after consumption', () => {
  const { plaintext, record } = issue({ boundNexId: 'NX-1', boundEmail: 'a@b.co' });
  const consumed = markConsumed(record);
  const v = verify(plaintext, consumed);
  assert.equal(v.ok, false);
  if (!v.ok) assert.equal(v.reason, 'consumed');
});

test('registerFailedAttempt locks at MAX_ATTEMPTS', () => {
  let rec = issue({ boundNexId: 'NX-1', boundEmail: 'a@b.co' }).record;
  for (let i = 1; i < BOOTSTRAP_CONSTANTS.MAX_ATTEMPTS; i++) {
    rec = registerFailedAttempt(rec);
    assert.equal(rec.lockedAt, undefined, `locked prematurely at attempt ${i}`);
  }
  rec = registerFailedAttempt(rec);
  assert.ok(rec.lockedAt, 'should be locked at MAX_ATTEMPTS');
  assert.equal(rec.attempts, BOOTSTRAP_CONSTANTS.MAX_ATTEMPTS);
});

test('locked record fails verify even with correct plaintext', () => {
  const { plaintext, record } = issue({ boundNexId: 'NX-1', boundEmail: 'a@b.co' });
  let rec = record;
  for (let i = 0; i < BOOTSTRAP_CONSTANTS.MAX_ATTEMPTS; i++) rec = registerFailedAttempt(rec);
  const v = verify(plaintext, rec);
  assert.equal(v.ok, false);
  if (!v.ok) assert.equal(v.reason, 'locked');
});

test('plaintext tokens are unique across issues', () => {
  const a = issue({ boundNexId: 'NX-1', boundEmail: 'a@b.co' });
  const b = issue({ boundNexId: 'NX-1', boundEmail: 'a@b.co' });
  assert.notEqual(a.plaintext, b.plaintext);
  assert.notEqual(a.record.tokenHash, b.record.tokenHash);
});

test('email hash normalises case + whitespace', () => {
  const a = issue({ boundNexId: 'NX-1', boundEmail: 'a@b.co' });
  const b = issue({ boundNexId: 'NX-1', boundEmail: ' A@B.CO ' });
  assert.equal(a.record.boundEmailHash, b.record.boundEmailHash);
});

test('verify never mutates its input record', () => {
  const { plaintext, record } = issue({ boundNexId: 'NX-1', boundEmail: 'a@b.co' });
  const before = JSON.stringify(record);
  verify(plaintext, record);
  verify('wrong', record);
  assert.equal(JSON.stringify(record), before);
});
