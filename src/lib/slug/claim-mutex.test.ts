/**
 * claim-mutex — unit tests for the slug-claim lock primitive.
 *
 * The real-world case that justifies the lock is "N concurrent calls
 * check slug availability, all see it free, all write it". We prove the
 * mutex closes that pattern with a classic lost-update workload: each
 * task reads a shared counter, yields (await), writes counter+1.
 * Without serialisation the final value would be < N. Under the lock,
 * the final value MUST be exactly N.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withSlugClaimLock, __resetSlugClaimLockForTests } from './claim-mutex.ts';

test('withSlugClaimLock: serialises a read-modify-write workload', async () => {
  __resetSlugClaimLockForTests();

  // Shared mutable cell. Without the lock, the yield between read and
  // write would allow interleaving and lost updates.
  let counter = 0;
  const N = 50;

  async function raceyIncrement(): Promise<void> {
    await withSlugClaimLock(async () => {
      const seen = counter;
      // Force at least one microtask yield between read and write to
      // maximise the race window a bare (unlocked) version would hit.
      await Promise.resolve();
      counter = seen + 1;
    });
  }

  await Promise.all(Array.from({ length: N }, raceyIncrement));
  assert.equal(counter, N, 'all increments must be visible — no lost updates');
});

test('withSlugClaimLock: a failing holder does not deadlock subsequent callers', async () => {
  __resetSlugClaimLockForTests();

  await assert.rejects(
    withSlugClaimLock(async () => { throw new Error('boom'); }),
    /boom/,
  );

  // Next caller must still proceed.
  const ran = await withSlugClaimLock(async () => 42);
  assert.equal(ran, 42);
});

test('withSlugClaimLock: preserves FIFO ordering of acquisition', async () => {
  __resetSlugClaimLockForTests();

  const observed: number[] = [];
  const tasks = Array.from({ length: 20 }, (_, i) =>
    withSlugClaimLock(async () => {
      observed.push(i);
      // Yield to maximise the chance a non-FIFO lock would reorder.
      await Promise.resolve();
      await Promise.resolve();
    }),
  );
  await Promise.all(tasks);

  assert.deepEqual(
    observed,
    Array.from({ length: 20 }, (_, i) => i),
    'lock acquisition order must match call order (FIFO)',
  );
});

test('withSlugClaimLock: returns the inner function\'s resolved value', async () => {
  __resetSlugClaimLockForTests();
  const v = await withSlugClaimLock(async () => ({ hello: 'world' }));
  assert.deepEqual(v, { hello: 'world' });
});
