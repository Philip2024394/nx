/**
 * Slug-claim integration tests — run `claimGuest` end-to-end under
 * child-process isolation (per-test tempdir cwd scopes `DATA_FILE`).
 * Same pattern as CC-W3-1's ensure-free-subscription integration test.
 *
 * Covers the B3.2 defects:
 *   - A reserved slug ('admin') is rejected with `slug_reserved`.
 *   - N parallel `claimGuest` calls contending for the same slug yield
 *     exactly ONE success — the TOCTOU race is closed by the mutex.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const HARNESS = path.join(HERE, '__fixtures__', 'slug-claim-harness.ts');
// Reuse the existing billing fixture's ts-register hook; it is scenario-
// agnostic. Avoids a second copy drifting out of sync.
const TS_REGISTER = path.resolve(
  HERE, '..', 'billing', '__fixtures__', 'ts-register.mjs',
);

type HarnessResult = { ok: true; result: unknown } | { ok: false; error: string };

async function runHarness(dir: string, args: string[]): Promise<HarnessResult> {
  return new Promise((resolve) => {
    const child = spawn(
      process.execPath,
      [
        '--experimental-strip-types',
        '--import',
        pathToFileURL(TS_REGISTER).href,
        HARNESS,
        ...args,
      ],
      {
        cwd: dir,
        env: { ...process.env, NODE_NO_WARNINGS: '1' },
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    );
    let out = '';
    let err = '';
    child.stdout.on('data', (d) => { out += d.toString(); });
    child.stderr.on('data', (d) => { err += d.toString(); });
    child.on('close', () => {
      const line = out.trim().split('\n').pop() ?? '';
      try {
        resolve(JSON.parse(line) as HarnessResult);
      } catch {
        resolve({ ok: false, error: `harness non-JSON output: ${out}\nstderr: ${err}` });
      }
    });
  });
}

async function withTempDir<T>(fn: (dir: string) => Promise<T>): Promise<T> {
  const dir = await mkdtemp(path.join(tmpdir(), 'nex-slug-'));
  try {
    return await fn(dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

test('reserved slug "admin" is rejected with slug_reserved', async () => {
  await withTempDir(async (dir) => {
    const r = await runHarness(dir, ['reserved-slug-rejected', 'admin']);
    assert.equal(r.ok, true, `harness failed: ${JSON.stringify(r)}`);
    if (r.ok) {
      assert.deepEqual(r.result, { slug: 'admin', error: 'slug_reserved' });
    }
  });
});

test('reserved slug "packages" (current top-level route) is rejected', async () => {
  await withTempDir(async (dir) => {
    const r = await runHarness(dir, ['reserved-slug-rejected', 'packages']);
    assert.equal(r.ok, true);
    if (r.ok) {
      assert.deepEqual(r.result, { slug: 'packages', error: 'slug_reserved' });
    }
  });
});

test('50 parallel claims for the same slug yield exactly one success', async () => {
  await withTempDir(async (dir) => {
    const r = await runHarness(dir, ['race-same-slug', '50', 'raceslug']);
    assert.equal(r.ok, true, `harness failed: ${JSON.stringify(r)}`);
    if (r.ok) {
      const result = r.result as { N: number; slug: string; successes: number; errors: Record<string, number> };
      assert.equal(result.N, 50);
      assert.equal(result.successes, 1, `expected exactly 1 success, got ${result.successes}; errors: ${JSON.stringify(result.errors)}`);
      // All other 49 callers must fail with `slug_taken`. If the race
      // were open we would see FEWER slug_taken (because some claims
      // would have succeeded on a stale read).
      assert.equal(result.errors['slug_taken'], 49, `expected 49 slug_taken errors; got ${JSON.stringify(result.errors)}`);
    }
  });
});
