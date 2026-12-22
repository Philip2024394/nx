/**
 * HQ access-control e2e.
 *
 * Owner directive 2026-12-22 — verify:
 *   • Anonymous GET of every /hq path returns 404 (opaque denial).
 *   • Unauthenticated POST /api/hq/bootstrap/redeem returns 404.
 *   • POST /api/hq/bootstrap/redeem with a malformed body returns 404.
 *   • POST /api/hq/event accepts a schema-valid payload and returns 204.
 *   • POST /api/hq/event rejects unknown event names silently (204).
 *   • POST /api/hq/pageview always returns 204.
 *
 * Runtime assumption: the dev server at PLAYWRIGHT_BASE_URL (default
 * http://localhost:3000) is already running. The playwright config
 * does not start it (owner-controlled).
 *
 * Not covered here — these require a live Supabase + a minted bootstrap
 * token, which the owner must stage before the first grant is issued:
 *   • Full redeem → super_admin → 200 OK path
 *   • Replay of a consumed token → 404
 *   • Expired token → 404
 *   • Simulated fatal error → alert webhook fires
 * Those paths are covered deterministically by the unit tests
 * (src/lib/hq/bootstrap/redeem.test.ts + error-logger-alert.test.ts).
 */
import { test, expect } from '@playwright/test';

const HQ_PATHS = [
  '/hq',
  '/hq/users',
  '/hq/geo',
  '/hq/funnel',
  '/hq/errors',
  '/hq/audit',
];

for (const path of HQ_PATHS) {
  test(`anonymous GET ${path} → 404 (opaque denial)`, async ({ request }) => {
    const res = await request.get(path, { failOnStatusCode: false });
    expect(res.status()).toBe(404);
  });
}

test('unauthenticated POST /api/hq/bootstrap/redeem → 404', async ({ request }) => {
  const res = await request.post('/api/hq/bootstrap/redeem', {
    data: { token: 'any-token' },
    failOnStatusCode: false,
  });
  expect(res.status()).toBe(404);
});

test('POST /api/hq/bootstrap/redeem with malformed body → 404', async ({ request }) => {
  const res = await request.post('/api/hq/bootstrap/redeem', {
    data: 'not-json',
    headers: { 'content-type': 'application/json' },
    failOnStatusCode: false,
  });
  expect(res.status()).toBe(404);
});

test('POST /api/hq/bootstrap/redeem with oversized token → 404', async ({ request }) => {
  const res = await request.post('/api/hq/bootstrap/redeem', {
    data: { token: 'x'.repeat(10_000) },
    failOnStatusCode: false,
  });
  expect(res.status()).toBe(404);
});

test('POST /api/hq/event with valid body → 204 (always, by design)', async ({ request }) => {
  const res = await request.post('/api/hq/event', {
    data: { name: 'landing_visited', path: '/' },
    failOnStatusCode: false,
  });
  // The ingestion endpoint intentionally always returns 204 so clients
  // never retry and the endpoint reveals nothing about internal state.
  expect([204, 200]).toContain(res.status());
});

test('POST /api/hq/event with unknown event name → still 204', async ({ request }) => {
  const res = await request.post('/api/hq/event', {
    data: { name: 'drop_all_tables', path: '/' },
    failOnStatusCode: false,
  });
  expect([204, 200]).toContain(res.status());
});

test('POST /api/hq/event rejects garbage body silently → 204', async ({ request }) => {
  const res = await request.post('/api/hq/event', {
    data: 'nonsense',
    headers: { 'content-type': 'application/json' },
    failOnStatusCode: false,
  });
  expect([204, 200]).toContain(res.status());
});

test('POST /api/hq/pageview → 204', async ({ request }) => {
  const res = await request.post('/api/hq/pageview', {
    data: { path: '/' },
    failOnStatusCode: false,
  });
  expect([204, 200]).toContain(res.status());
});

test('POST /api/hq/error-report → 204', async ({ request }) => {
  const res = await request.post('/api/hq/error-report', {
    data: {
      correlationId: 'test-corr',
      message: 'client boundary fired',
      digest: null,
      location: '/',
      fatal: true,
    },
    failOnStatusCode: false,
  });
  // Error-report endpoint returns 2xx regardless; it must never
  // surface an error that would recurse into the boundary.
  expect(res.status()).toBeLessThan(400);
});
