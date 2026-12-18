import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  checkElevation, touch, revoke, DEFAULT_POLICY,
  type ElevationRecord,
} from './elevation.ts';

function base(): ElevationRecord {
  const now = new Date('2026-12-18T10:00:00Z').toISOString();
  return { id: 'e1', nexId: 'NX-100001', elevatedAt: now, lastUsedAt: now };
}

test('fresh elevation is ok within idle window', () => {
  const r = base();
  const now = new Date('2026-12-18T10:05:00Z');
  assert.deepEqual(checkElevation(r, now), { ok: true });
});

test('idle timeout triggers after 30 min of inactivity', () => {
  const r = base();
  const now = new Date('2026-12-18T10:31:00Z');
  const s = checkElevation(r, now);
  assert.equal(s.ok, false);
  if (!s.ok) assert.equal(s.reason, 'idle_timeout');
});

test('touch advances lastUsedAt without mutating input', () => {
  const r = base();
  const now = new Date('2026-12-18T10:25:00Z');
  const next = touch(r, now);
  assert.notEqual(r.lastUsedAt, next.lastUsedAt);
  assert.equal(next.lastUsedAt, now.toISOString());
  // Idle window extends after touch
  const later = new Date('2026-12-18T10:50:00Z');
  assert.deepEqual(checkElevation(next, later), { ok: true });
});

test('absolute cap triggers after 8h even with constant touching', () => {
  const r = base();
  // Imagine 8h 1min of activity: lastUsedAt is fresh, elevatedAt is old.
  const nowStr = '2026-12-18T18:01:00Z';
  const fresh: ElevationRecord = { ...r, lastUsedAt: nowStr };
  const now = new Date(nowStr);
  const s = checkElevation(fresh, now);
  assert.equal(s.ok, false);
  if (!s.ok) assert.equal(s.reason, 'absolute_cap');
});

test('revoked elevation fails even if everything else is fresh', () => {
  const r = base();
  const now = new Date('2026-12-18T10:05:00Z');
  const revoked = revoke(r, now);
  assert.equal(checkElevation(revoked, now).ok, false);
  const s = checkElevation(revoked, now);
  if (!s.ok) assert.equal(s.reason, 'revoked');
});

test('revoke is idempotent', () => {
  const r = base();
  const t1 = new Date('2026-12-18T10:05:00Z');
  const t2 = new Date('2026-12-18T10:10:00Z');
  const once = revoke(r, t1);
  const twice = revoke(once, t2);
  assert.equal(once.revokedAt, twice.revokedAt);
});

test('malformed timestamps fail safely', () => {
  const bad: ElevationRecord = {
    id: 'e1', nexId: 'NX-1', elevatedAt: 'not-a-date', lastUsedAt: 'nope',
  };
  const s = checkElevation(bad, new Date());
  assert.equal(s.ok, false);
  if (!s.ok) assert.equal(s.reason, 'malformed');
});

test('custom policy honoured', () => {
  const r = base();
  const now = new Date('2026-12-18T10:02:00Z');
  const s = checkElevation(r, now, { idleMs: 60_000, absoluteCapMs: DEFAULT_POLICY.absoluteCapMs });
  assert.equal(s.ok, false);
  if (!s.ok) assert.equal(s.reason, 'idle_timeout');
});
