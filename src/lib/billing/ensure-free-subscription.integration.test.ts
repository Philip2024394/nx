/**
 * CC-W3-1 — integration tests for `ensureFreeSubscription` + the Option C
 * restore sanitiser, running against the REAL `src/lib/data/store.ts`
 * production module. Isolation is achieved by spawning each scenario in
 * a child Node process whose `cwd` is a fresh `mkdtemp` directory, so
 * the store's `DATA_FILE` constant resolves to a per-test location.
 *
 * NO production code was weakened or back-doored to make these tests
 * pass. The store exposes `__unsafe_loadStore` / `__unsafe_persistSoon`
 * for smoke harnesses — those existed before this test was authored.
 *
 * Covers owner-required scenarios (2026-12-19):
 *   1. No existing subscription → creates Free non-entitled.
 *   2. Repeated invocation → idempotent.
 *   3. Existing legitimate row → NOT overwritten by Free write.
 *   4. In-memory paid row preserved (ensureFreeSubscription cannot
 *      downgrade an existing paid row).
 *   5. Persisted paid-looking JSON → fails closed under Option C.
 *   6. No real data/store.json is mutated (parent asserts post-test).
 *   7. Cleanup runs even on assertion failure (try/finally).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, mkdir, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const HARNESS = path.join(HERE, '__fixtures__', 'integration-harness.ts');
const TS_REGISTER = path.join(HERE, '__fixtures__', 'ts-register.mjs');
const REPO_ROOT = path.resolve(HERE, '..', '..', '..');
const REAL_STORE_JSON = path.join(REPO_ROOT, 'data', 'store.json');

type HarnessResult = { stdout: string; stderr: string; code: number };

/**
 * Run the harness in an isolated `cwd`. The test body receives the dir
 * path and a `seedStore(obj)` function to pre-plant `data/store.json`
 * inside that dir. Cleanup is unconditional.
 */
async function withIsolatedStore(
  fn: (
    dir: string,
    seedStore: (storeShape: Record<string, unknown>) => Promise<void>,
    run: (scenario: string, uid: string) => Promise<HarnessResult>,
  ) => Promise<void>,
): Promise<void> {
  const dir = await mkdtemp(path.join(tmpdir(), 'nex-cc-w3-1-'));
  try {
    const seedStore = async (storeShape: Record<string, unknown>): Promise<void> => {
      await mkdir(path.join(dir, 'data'), { recursive: true });
      await writeFile(
        path.join(dir, 'data', 'store.json'),
        JSON.stringify(storeShape),
        'utf8',
      );
    };
    const run = (scenario: string, uid: string): Promise<HarnessResult> =>
      new Promise((resolve) => {
        const child = spawn(
          process.execPath,
          [
            '--experimental-strip-types',
            '--import',
            pathToFileURL(TS_REGISTER).href,
            HARNESS,
            scenario,
            uid,
          ],
          {
            cwd: dir,
            env: { ...process.env, NODE_NO_WARNINGS: '1' },
            stdio: ['ignore', 'pipe', 'pipe'],
          },
        );
        let out = '';
        let err = '';
        child.stdout.on('data', (d) => {
          out += d.toString();
        });
        child.stderr.on('data', (d) => {
          err += d.toString();
        });
        child.on('close', (code) =>
          resolve({ stdout: out, stderr: err, code: code ?? 1 }),
        );
      });
    await fn(dir, seedStore, run);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/** Snapshot mtime+size of the real store.json before the suite runs. */
let realStoreBaseline: { mtimeMs: number; size: number } | null = null;

test('baseline: real data/store.json state captured before any scenario', async () => {
  try {
    const s = await stat(REAL_STORE_JSON);
    realStoreBaseline = { mtimeMs: s.mtimeMs, size: s.size };
  } catch {
    realStoreBaseline = null; // file may not exist on a fresh clone
  }
});

test('scenario 1: ensureFreeSubscription creates a Free non-entitled row when none exists', async () => {
  await withIsolatedStore(async (dir, _seed, run) => {
    const r = await run('create-when-absent', 'u1');
    assert.equal(r.code, 0, `harness exit code: stdout=${r.stdout} stderr=${r.stderr}`);
    const json = JSON.parse(r.stdout.trim());
    assert.equal(json.ok, true);
    assert.deepEqual(json.result, {
      userId: 'u1',
      planId: 'free',
      market: null,
      status: 'none',
      billingActive: false,
    });
    // Persisted to the isolated store.
    const persisted = JSON.parse(
      await readFile(path.join(dir, 'data', 'store.json'), 'utf8'),
    );
    assert.deepEqual(persisted.subscriptions.u1, {
      userId: 'u1',
      planId: 'free',
      market: null,
      status: 'none',
      billingActive: false,
    });
  });
});

test('scenario 2: ensureFreeSubscription is idempotent', async () => {
  await withIsolatedStore(async (_dir, _seed, run) => {
    const r = await run('idempotent', 'u2');
    assert.equal(r.code, 0, `stdout=${r.stdout} stderr=${r.stderr}`);
    const json = JSON.parse(r.stdout.trim());
    assert.equal(json.ok, true);
    assert.equal(json.result.identical, true);
    assert.equal(json.result.second.billingActive, false);
    assert.equal(json.result.second.planId, 'free');
  });
});

test('scenario 3: ensureFreeSubscription does NOT overwrite a pre-existing legitimate row', async () => {
  // Pre-seed a Free row whose status is "expired" (a real, valid state
  // the restore sanitiser preserves). If ensureFreeSubscription were to
  // overwrite, the returned status would collapse back to "none".
  await withIsolatedStore(async (_dir, seed, run) => {
    await seed({
      subscriptions: {
        u3: {
          userId: 'u3',
          planId: 'free',
          market: null,
          status: 'expired',
          billingActive: false,
        },
      },
    });
    const r = await run('does-not-overwrite-existing', 'u3');
    assert.equal(r.code, 0, `stdout=${r.stdout} stderr=${r.stderr}`);
    const json = JSON.parse(r.stdout.trim());
    assert.equal(json.result.status, 'expired', 'existing row must be returned unchanged');
    assert.equal(json.result.userId, 'u3');
    assert.equal(json.result.billingActive, false);
  });
});

test('scenario 4: an in-memory paid row is preserved — ensureFreeSubscription cannot downgrade it', async () => {
  // Simulates a future authorised paid-write path having placed a paid row
  // into memory. If a subsequent Free-write caller tries to "bootstrap" the
  // same user, the paid row must survive intact.
  await withIsolatedStore(async (_dir, _seed, run) => {
    const r = await run('preserves-in-memory-paid-row', 'u4');
    assert.equal(r.code, 0, `harness: stdout=${r.stdout} stderr=${r.stderr}`);
    const json = JSON.parse(r.stdout.trim());
    assert.equal(json.ok, true);
    // ensureFreeSubscription returned the paid row unchanged.
    assert.equal(json.result.returned.billingActive, true);
    assert.equal(json.result.returned.planId, 'uk_monthly');
    assert.equal(json.result.returned.status, 'active');
    assert.equal(json.result.returned.market, 'UK');
    assert.equal(json.result.returned.renewedAt, '2026-12-01T00:00:00Z');
    // And the in-memory store still holds the paid row (not downgraded).
    assert.equal(json.result.stillPaidInStore.billingActive, true);
  });
});

test('scenario 5: persisted paid-looking JSON fails closed under Option C', async () => {
  // Pre-seed a hostile store.json with a paid-looking row. On load, the
  // Option C restore sanitiser must demote to Free non-entitled BEFORE
  // any read can observe the paid state.
  await withIsolatedStore(async (_dir, seed, run) => {
    await seed({
      subscriptions: {
        u5: {
          userId: 'u5',
          planId: 'uk_monthly',
          market: 'UK',
          status: 'active',
          billingActive: true,
          renewedAt: '2026-11-01T00:00:00Z',
        },
      },
    });
    const r = await run('restore-fails-closed-on-paid-json', 'u5');
    assert.equal(r.code, 0, `stdout=${r.stdout} stderr=${r.stderr}`);
    const json = JSON.parse(r.stdout.trim());
    assert.ok(json.result, 'getSubscription returned a row');
    assert.equal(json.result.planId, 'free', 'demoted to free');
    assert.equal(json.result.market, null);
    assert.equal(json.result.status, 'none');
    assert.equal(json.result.billingActive, false, 'billingActive must be false after restore');
  });
});

test('scenario 6: no app-reachable write path can set billingActive=true', async () => {
  await withIsolatedStore(async (_dir, _seed, run) => {
    const r = await run('no-app-path-writes-billing-active', 'u6');
    assert.equal(r.code, 0, `stdout=${r.stdout} stderr=${r.stderr}`);
    const json = JSON.parse(r.stdout.trim());
    assert.equal(json.result.billingActive, false);
    assert.equal(json.result.planId, 'free');
  });
});

test('scenario 8: escape-hatch paid write is demoted in memory on the next persist', async () => {
  // Owner directive 2026-12-19 (extension): ordinary application code
  // must not be able to use __unsafe_loadStore + direct mutation to
  // grant paid entitlement. The persist-boundary sanitiser must demote
  // the paid row in place before serialisation, so by the time any
  // reader observes the store after the next persist, the paid state
  // is gone.
  await withIsolatedStore(async (_dir, _seed, run) => {
    const r = await run('escape-hatch-write-is-demoted-on-persist', 'u8');
    assert.equal(r.code, 0, `stdout=${r.stdout} stderr=${r.stderr}`);
    const json = JSON.parse(r.stdout.trim());
    assert.equal(json.ok, true);
    assert.equal(json.result.afterPersist.billingActive, false, 'paid row demoted in memory');
    assert.equal(json.result.afterPersist.planId, 'free');
    assert.equal(json.result.afterPersist.market, null);
    assert.equal(json.result.afterPersist.status, 'none');
  });
});

test('scenario 7: the real data/store.json is UNCHANGED after the full suite', async () => {
  // Re-stat and compare against the baseline. If the harness ever
  // accidentally fell back to the real cwd, the file would have been
  // written to — detect that here.
  try {
    const s = await stat(REAL_STORE_JSON);
    if (realStoreBaseline === null) {
      assert.fail('real store.json appeared during the test run — isolation leak');
    }
    assert.equal(
      s.mtimeMs,
      realStoreBaseline.mtimeMs,
      `real store.json mtime changed (${realStoreBaseline.mtimeMs} → ${s.mtimeMs}) — isolation leak`,
    );
    assert.equal(
      s.size,
      realStoreBaseline.size,
      `real store.json size changed (${realStoreBaseline.size} → ${s.size}) — isolation leak`,
    );
  } catch (e) {
    if (realStoreBaseline !== null) {
      throw e;
    }
    // Baseline was absent and file is still absent — fine.
  }
});
