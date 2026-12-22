/**
 * NEX Live — 72-hour Connect expiry unit tests.
 *
 * Boundary coverage:
 *   - expiresAtFor adds exactly 72h in ms
 *   - isExpiredAt is inclusive at exactly 72h (at the instant the clock
 *     hits expiresAt, the request is already expired — matches store's
 *     `expiresAt <= now` sweep predicate)
 *   - remainingLabel ticks down through day/hour/minute phases
 *   - 1ms before boundary → still live
 *   - 1ms after boundary  → expired
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONNECT_TTL_MS, expiresAtFor, isExpiredAt, remainingLabel } from './connect-expiry.ts';

const H72_MS = 72 * 60 * 60 * 1000;

test('CONNECT_TTL_MS is exactly 72 hours', () => {
  assert.equal(CONNECT_TTL_MS, H72_MS);
});

test('expiresAtFor adds exactly 72h to the creation timestamp', () => {
  const created = '2026-12-22T00:00:00.000Z';
  const expires = expiresAtFor(created);
  assert.equal(expires, '2026-12-25T00:00:00.000Z');
  assert.equal(Date.parse(expires) - Date.parse(created), H72_MS);
});

test('expiresAtFor throws on malformed input', () => {
  assert.throws(() => expiresAtFor('not-a-date'));
});

test('isExpiredAt — just-before-boundary is still live', () => {
  const created = '2026-12-22T00:00:00.000Z';
  const expires = expiresAtFor(created);
  // 1 ms before expiry → NOT expired yet.
  const nowMs = Date.parse(expires) - 1;
  const now = new Date(nowMs).toISOString();
  assert.equal(isExpiredAt(expires, now), false);
});

test('isExpiredAt — exact boundary is treated as expired (matches store sweep)', () => {
  const created = '2026-12-22T00:00:00.000Z';
  const expires = expiresAtFor(created);
  // Matches sweep predicate `expiresAt <= now`.
  assert.equal(isExpiredAt(expires, expires), true);
});

test('isExpiredAt — just-after-boundary is expired', () => {
  const created = '2026-12-22T00:00:00.000Z';
  const expires = expiresAtFor(created);
  const nowMs = Date.parse(expires) + 1;
  const now = new Date(nowMs).toISOString();
  assert.equal(isExpiredAt(expires, now), true);
});

test('remainingLabel renders day/hour segments for >= 24h', () => {
  const now = '2026-12-22T00:00:00.000Z';
  const expires = '2026-12-25T00:00:00.000Z'; // +72h
  assert.equal(remainingLabel(expires, now), '3d left');
});

test('remainingLabel renders day + residual hours when non-zero', () => {
  const now = '2026-12-22T00:00:00.000Z';
  const expires = '2026-12-24T05:00:00.000Z'; // 2d 5h
  assert.equal(remainingLabel(expires, now), '2d 5h left');
});

test('remainingLabel renders hours+minutes under 24h', () => {
  const now = '2026-12-22T00:00:00.000Z';
  const expires = '2026-12-22T02:30:00.000Z'; // 2h 30m
  assert.equal(remainingLabel(expires, now), '2h 30m left');
});

test('remainingLabel renders bare hours when minutes are zero', () => {
  const now = '2026-12-22T00:00:00.000Z';
  const expires = '2026-12-22T02:00:00.000Z';
  assert.equal(remainingLabel(expires, now), '2h left');
});

test('remainingLabel renders minutes when under an hour', () => {
  const now = '2026-12-22T00:00:00.000Z';
  const expires = '2026-12-22T00:30:00.000Z';
  assert.equal(remainingLabel(expires, now), '30m left');
});

test('remainingLabel returns "expired" at and after the deadline', () => {
  const t = '2026-12-22T00:00:00.000Z';
  assert.equal(remainingLabel(t, t), 'expired');
  const after = new Date(Date.parse(t) + 1).toISOString();
  assert.equal(remainingLabel(t, after), 'expired');
});
