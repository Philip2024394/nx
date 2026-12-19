/**
 * CC-W3-1 Option C — persistence restore policy tests.
 *
 * Pure-function tests; no store dependency. Verifies:
 *   - a Free, well-formed row is passed through
 *   - a paid-looking row (billingActive, paid planId, active status, non-null
 *     market) is rewritten to Free non-entitled and raises a diagnostic
 *   - malformed rows are dropped
 *   - the rewrite preserves userId
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  sanitiseRestoredSubscription,
  sanitiseInMemorySubscriptionsForPersist,
} from './restore-policy.ts';
import type { ShopSubscription } from '../types.ts';

test('free well-formed row passes through as free non-entitled', () => {
  const { row, diagnostic } = sanitiseRestoredSubscription('u1', {
    userId: 'u1', planId: 'free', market: null, status: 'none', billingActive: false,
  });
  assert.equal(diagnostic, null);
  assert.ok(row);
  assert.equal(row!.userId, 'u1');
  assert.equal(row!.planId, 'free');
  assert.equal(row!.market, null);
  assert.equal(row!.status, 'none');
  assert.equal(row!.billingActive, false);
});

test('billingActive:true is rejected, rewritten to free non-entitled, diagnostic raised', () => {
  const { row, diagnostic } = sanitiseRestoredSubscription('u2', {
    userId: 'u2', planId: 'uk_monthly', market: 'UK', status: 'active', billingActive: true,
    renewedAt: '2026-12-01T00:00:00Z',
  });
  assert.ok(diagnostic);
  assert.equal(diagnostic!.reason, 'paid_looking_rejected');
  assert.equal(diagnostic!.userId, 'u2');
  assert.ok(row);
  assert.equal(row!.billingActive, false);
  assert.equal(row!.planId, 'free');
  assert.equal(row!.market, null);
  assert.equal(row!.status, 'none');
});

test('paid planId alone (without billingActive) still rejected', () => {
  const { row, diagnostic } = sanitiseRestoredSubscription('u3', {
    userId: 'u3', planId: 'asia_monthly', market: 'ASIA', status: 'none', billingActive: false,
  });
  assert.ok(diagnostic);
  assert.equal(row!.planId, 'free');
  assert.equal(row!.billingActive, false);
});

test('status:active alone still rejected', () => {
  const { row, diagnostic } = sanitiseRestoredSubscription('u4', {
    userId: 'u4', planId: 'free', market: null, status: 'active', billingActive: false,
  });
  assert.ok(diagnostic);
  assert.equal(row!.status, 'none');
});

test('non-null market alone still rejected', () => {
  const { row, diagnostic } = sanitiseRestoredSubscription('u5', {
    userId: 'u5', planId: 'free', market: 'UK', status: 'none', billingActive: false,
  });
  assert.ok(diagnostic);
  assert.equal(row!.market, null);
});

test('malformed row (null) is dropped with diagnostic', () => {
  const { row, diagnostic } = sanitiseRestoredSubscription('u6', null);
  assert.equal(row, null);
  assert.ok(diagnostic);
  assert.equal(diagnostic!.reason, 'malformed_dropped');
});

test('malformed row (string) is dropped', () => {
  const { row, diagnostic } = sanitiseRestoredSubscription('u7', 'not-an-object');
  assert.equal(row, null);
  assert.ok(diagnostic);
});

test('userId falls back to key when row.userId missing', () => {
  const { row } = sanitiseRestoredSubscription('key-fallback', {
    planId: 'free', market: null, status: 'none', billingActive: false,
  });
  assert.ok(row);
  assert.equal(row!.userId, 'key-fallback');
});

test('tampered JSON with extra unknown fields is normalised to canonical free shape', () => {
  const { row } = sanitiseRestoredSubscription('u8', {
    userId: 'u8', planId: 'free', market: null, status: 'none', billingActive: false,
    __evil: 'hack', nested: { attacker: true },
  });
  assert.ok(row);
  // Known keys only on the output.
  const keys = Object.keys(row!).sort();
  assert.deepEqual(keys, ['billingActive', 'market', 'planId', 'status', 'userId']);
});

// -------------------------------------------------------------------------
// sanitiseInMemorySubscriptionsForPersist — persist-boundary sweep
// -------------------------------------------------------------------------

test('persist sweep leaves a free map unchanged with no diagnostics', () => {
  const map: Record<string, ShopSubscription> = {
    a: { userId: 'a', planId: 'free', market: null, status: 'none', billingActive: false },
    b: { userId: 'b', planId: 'free', market: null, status: 'expired', billingActive: false },
  };
  const diags = sanitiseInMemorySubscriptionsForPersist(map);
  assert.deepEqual(diags, []);
  assert.equal(map.a!.planId, 'free');
  assert.equal(map.b!.status, 'expired');
});

test('persist sweep demotes paid row in place and raises diagnostic', () => {
  const map: Record<string, ShopSubscription> = {
    a: { userId: 'a', planId: 'free', market: null, status: 'none', billingActive: false },
    b: {
      userId: 'b',
      planId: 'uk_monthly',
      market: 'UK',
      status: 'active',
      billingActive: true,
    } as ShopSubscription,
  };
  const diags = sanitiseInMemorySubscriptionsForPersist(map);
  assert.equal(diags.length, 1);
  assert.equal(diags[0]!.userId, 'b');
  assert.equal(diags[0]!.reason, 'paid_looking_rejected');
  // In-place demotion.
  const b = map.b!;
  assert.equal(b.planId, 'free');
  assert.equal(b.market, null);
  assert.equal(b.status, 'none');
  assert.equal(b.billingActive, false);
  // Unrelated row untouched.
  assert.equal(map.a!.planId, 'free');
});

test('persist sweep demotes rows that are paid-only by one dimension', () => {
  const cases: Array<Partial<ShopSubscription>> = [
    { planId: 'asia_monthly', market: null, status: 'none', billingActive: false },
    { planId: 'free', market: 'ASIA', status: 'none', billingActive: false },
    { planId: 'free', market: null, status: 'active', billingActive: false },
    { planId: 'free', market: null, status: 'none', billingActive: true },
  ];
  for (const c of cases) {
    const map: Record<string, ShopSubscription> = {
      u: { userId: 'u', ...c } as ShopSubscription,
    };
    const diags = sanitiseInMemorySubscriptionsForPersist(map);
    assert.equal(diags.length, 1, `case ${JSON.stringify(c)} must demote`);
    const after = map.u!;
    assert.equal(after.billingActive, false);
    assert.equal(after.planId, 'free');
    assert.equal(after.market, null);
    assert.equal(after.status, 'none');
  }
});

test('persist sweep keeps userId when original row had it', () => {
  const map: Record<string, ShopSubscription> = {
    key1: {
      userId: 'real-user-id',
      planId: 'uk_monthly',
      market: 'UK',
      status: 'active',
      billingActive: true,
    } as ShopSubscription,
  };
  sanitiseInMemorySubscriptionsForPersist(map);
  assert.equal(map.key1!.userId, 'real-user-id');
});
