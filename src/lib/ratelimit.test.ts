/**
 * Rate limiter — unit tests.
 *
 * Covers:
 *   - Basic consume + block at the boundary
 *   - Independent keys don't interfere
 *   - Concurrent same-key calls serialise correctly (Node is single-
 *     threaded, so the sync allow() body IS atomic — but prove it)
 *   - Backwards clock jump does not grant free refills
 *   - Over-budget `check()` returns a positive retryAfterMs
 *   - Opportunistic pruning only triggers when the map is large
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  allow,
  check,
  __resetRateLimitForTests,
  __rateLimitBucketCountForTests,
} from './ratelimit.ts';

test('allow: first N calls pass, call N+1 blocks', () => {
  __resetRateLimitForTests();
  for (let i = 0; i < 5; i++) {
    assert.equal(allow('user:a', 5, 60_000), true, `call ${i} should pass`);
  }
  assert.equal(allow('user:a', 5, 60_000), false, 'call 6 should block');
});

test('allow: distinct keys consume independent budgets', () => {
  __resetRateLimitForTests();
  for (let i = 0; i < 3; i++) {
    assert.equal(allow('user:a', 3, 60_000), true);
    assert.equal(allow('user:b', 3, 60_000), true);
  }
  assert.equal(allow('user:a', 3, 60_000), false);
  assert.equal(allow('user:b', 3, 60_000), false);
});

test('allow: concurrent calls on the same key are atomic', async () => {
  __resetRateLimitForTests();
  const N = 100;
  const budget = 10;
  // Fire N parallel microtasks; each races to consume one token.
  // The limiter's body is synchronous so Node's event loop serialises
  // the whole function body — we should see exactly `budget` passes.
  const results = await Promise.all(
    Array.from({ length: N }, async () => allow('user:race', budget, 60_000)),
  );
  const passes = results.filter(Boolean).length;
  assert.equal(passes, budget, `expected exactly ${budget} passes under race; got ${passes}`);
});

test('check: returns a positive retryAfterMs when over budget', () => {
  __resetRateLimitForTests();
  const windowMs = 60_000;
  const max = 2;
  assert.equal(check('rk', max, windowMs).ok, true);
  assert.equal(check('rk', max, windowMs).ok, true);
  const third = check('rk', max, windowMs);
  assert.equal(third.ok, false);
  // Retry-after must be strictly positive and at most the window.
  assert.ok(third.retryAfterMs > 0, 'retryAfterMs should be > 0');
  assert.ok(third.retryAfterMs <= windowMs, 'retryAfterMs should be <= windowMs');
});

test('allow: a backwards clock jump does not grant free refills', () => {
  __resetRateLimitForTests();
  const windowMs = 60_000;
  const max = 1;
  // Drain the bucket.
  assert.equal(allow('k', max, windowMs), true);
  assert.equal(allow('k', max, windowMs), false);
  // Monkey-patch Date.now to return a time in the past.
  const realNow = Date.now;
  Date.now = () => realNow() - 1000;
  try {
    assert.equal(
      allow('k', max, windowMs),
      false,
      'backwards clock jump must not refill the bucket',
    );
  } finally {
    Date.now = realNow;
  }
});

test('allow: bucket refills over time', async () => {
  __resetRateLimitForTests();
  const windowMs = 100;
  const max = 2;
  assert.equal(allow('t', max, windowMs), true);
  assert.equal(allow('t', max, windowMs), true);
  assert.equal(allow('t', max, windowMs), false);
  // Wait for a full window to pass; bucket must have refilled.
  await new Promise((r) => setTimeout(r, windowMs + 20));
  assert.equal(allow('t', max, windowMs), true, 'bucket should refill after window');
});

test('bucket map does not prune until it grows large', () => {
  __resetRateLimitForTests();
  // Insert a modest number of keys; pruning threshold is 10k.
  for (let i = 0; i < 100; i++) {
    allow(`k${i}`, 1, 60_000);
  }
  assert.equal(__rateLimitBucketCountForTests(), 100);
});
