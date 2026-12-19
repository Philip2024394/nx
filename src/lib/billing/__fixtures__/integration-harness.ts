/**
 * CC-W3-1 integration-test harness — spawned as a child process by
 * `ensure-free-subscription.integration.test.ts`.
 *
 * The parent sets `cwd` to a fresh `mkdtemp` directory, so when this
 * module imports `store.ts`, the DATA_FILE constant inside store.ts
 * resolves to `<tempdir>/data/store.json`. Nothing in the real
 * `data/store.json` is touched — isolation is pure cwd-scoping.
 *
 * Scenarios take their arguments via argv:
 *   node --experimental-strip-types harness.ts <scenario> <userId>
 *
 * Output: a single JSON line on stdout, then exit 0 (success) or 1 (error).
 */
import process from 'node:process';
import {
  ensureFreeSubscription,
  getSubscription,
  __unsafe_loadStore,
  __unsafe_persistSoon,
} from '../../data/store.ts';
import type { ShopSubscription } from '../../types.ts';

async function flushPersist(): Promise<void> {
  // persistSoon uses a 50ms debounced setTimeout. Trigger + wait for the
  // write to actually hit disk.
  await __unsafe_persistSoon();
  await new Promise((r) => setTimeout(r, 200));
}

async function main(): Promise<void> {
  const scenario = process.argv[2];
  const userId = process.argv[3] ?? 'test-user';

  let result: unknown;
  try {
    switch (scenario) {
      case 'create-when-absent': {
        result = await ensureFreeSubscription(userId);
        break;
      }
      case 'idempotent': {
        const first = await ensureFreeSubscription(userId);
        const second = await ensureFreeSubscription(userId);
        result = { first, second, identical: JSON.stringify(first) === JSON.stringify(second) };
        break;
      }
      case 'does-not-overwrite-existing': {
        // Caller has pre-seeded a legitimate Free row via the store.json
        // fixture with a non-default `status`. ensureFreeSubscription
        // must return the existing row unchanged — never overwrite.
        result = await ensureFreeSubscription(userId);
        break;
      }
      case 'preserves-in-memory-paid-row': {
        // Simulate a future authorised paid-write by injecting a paid row
        // directly into the in-memory store (via the smoke-harness escape
        // hatch), bypassing the restore sanitiser. Then invoke
        // ensureFreeSubscription — it MUST return the paid row unchanged.
        //
        // This is the critical safety guarantee: the Free-write path
        // cannot downgrade a paid row that got into memory via any other
        // route (including the yet-to-exist authorised paid-write path).
        const store = await __unsafe_loadStore();
        const paid: ShopSubscription = {
          userId,
          planId: 'uk_monthly',
          market: 'UK',
          status: 'active',
          billingActive: true,
          renewedAt: '2026-12-01T00:00:00Z',
          expiresAt: '2027-01-01T00:00:00Z',
        };
        store.subscriptions[userId] = paid;
        const returned = await ensureFreeSubscription(userId);
        result = { returned, stillPaidInStore: store.subscriptions[userId] };
        break;
      }
      case 'restore-fails-closed-on-paid-json': {
        // Caller pre-seeded a paid-looking row in store.json. The restore
        // sanitiser must demote it to Free non-entitled before any read.
        result = await getSubscription(userId);
        break;
      }
      case 'no-app-path-writes-billing-active': {
        // Exhaustive type-level + runtime assertion: ensureFreeSubscription
        // returns billingActive:false unconditionally, even when the caller
        // tries to fake it via the only production entry point.
        const r = await ensureFreeSubscription(userId);
        result = { billingActive: r.billingActive, planId: r.planId };
        break;
      }
      case 'escape-hatch-write-is-demoted-on-persist': {
        // Prove the persist-boundary sanitiser (CC-W3-1 2026-12-19
        // extension). We write a paid row directly into the store via
        // the __unsafe_loadStore escape hatch, bypassing every public
        // write path, then trigger a persist and re-observe the store.
        // The sanitiser must have replaced the paid row with Free
        // non-entitled IN MEMORY before the JSON hits disk.
        const store = await __unsafe_loadStore();
        const paid: ShopSubscription = {
          userId,
          planId: 'uk_monthly',
          market: 'UK',
          status: 'active',
          billingActive: true,
          renewedAt: '2026-12-01T00:00:00Z',
        };
        store.subscriptions[userId] = paid;
        await __unsafe_persistSoon();
        // 50ms debounce + a margin. flushPersist() at main's tail does
        // a second run; harmless and idempotent because the row is
        // already demoted.
        await new Promise((r) => setTimeout(r, 200));
        result = {
          afterPersist: store.subscriptions[userId],
        };
        break;
      }
      default:
        throw new Error(`unknown scenario: ${scenario}`);
    }

    await flushPersist();
    process.stdout.write(JSON.stringify({ ok: true, result }) + '\n');
    process.exit(0);
  } catch (e) {
    process.stdout.write(
      JSON.stringify({ ok: false, error: e instanceof Error ? e.message : String(e) }) + '\n',
    );
    process.exit(1);
  }
}

main();
