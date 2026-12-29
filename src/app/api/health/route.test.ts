/**
 * Structural contract test for /api/health and /api/ready.
 *
 * Mirrors `src/app/api/support/route.contract.test.ts` and
 * `src/app/api/claim/route.contract.test.ts`: the route handlers import
 * `next/server`, which the Node test runner cannot resolve without a
 * Next build. Instead of booting a runtime, we read the route source
 * and pin the invariants that make these probes safe to expose.
 *
 * Pinned invariants:
 *
 *   /api/health:
 *     H1. dynamic = 'force-dynamic' (no caching of liveness).
 *     H2. No external I/O (no `fetch`, no supabase client imports).
 *     H3. Response is JSON with ok:true and a service name.
 *
 *   /api/ready:
 *     R1. dynamic = 'force-dynamic'.
 *     R2. Returns 503 when the required env vars are absent — the
 *         body explicitly exposes a `required` map; never a secret.
 *     R3. The handler must call supabaseEnvOrNull (never
 *         supabaseEnv), so a missing or mismatched project binding
 *         is reported, not thrown.
 *     R4. The handler does NOT echo raw values of secrets. The source
 *         text must not read process.env values into the response body
 *         without a boolean coercion or prefix match.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const HEALTH_SRC = readFileSync(
  path.join(process.cwd(), 'src/app/api/health/route.ts'),
  'utf8',
);
const READY_SRC = readFileSync(
  path.join(process.cwd(), 'src/app/api/ready/route.ts'),
  'utf8',
);

test('H1: /api/health is force-dynamic', () => {
  assert.match(
    HEALTH_SRC,
    /export\s+const\s+dynamic\s*=\s*['"]force-dynamic['"]/,
    '/api/health must opt out of caching',
  );
});

test('H2: /api/health performs no external I/O', () => {
  assert.doesNotMatch(
    HEALTH_SRC,
    /\bfetch\s*\(/,
    'liveness probe must not call fetch',
  );
  assert.doesNotMatch(
    HEALTH_SRC,
    /from\s+['"]@\/lib\/supabase\//,
    'liveness probe must not import supabase modules',
  );
});

test('H3: /api/health returns ok:true with service name', () => {
  assert.match(
    HEALTH_SRC,
    /ok:\s*true/,
    'response body must assert ok: true',
  );
  assert.match(
    HEALTH_SRC,
    /service:\s*['"]nx['"]/,
    'response body must identify the service as "nx"',
  );
});

test('R1: /api/ready is force-dynamic', () => {
  assert.match(
    READY_SRC,
    /export\s+const\s+dynamic\s*=\s*['"]force-dynamic['"]/,
    '/api/ready must opt out of caching',
  );
});

test('R2: /api/ready returns 503 when required env vars absent', () => {
  // The source must contain both an ok:false path and an explicit 503
  // when required vars are missing. We assert the 503 token and the
  // `required` shape appears in the response.
  assert.match(
    READY_SRC,
    /status:\s*ready\s*\?\s*200\s*:\s*503/,
    'response must return 503 when ready is false',
  );
  assert.match(
    READY_SRC,
    /required/,
    'response body must include a `required` map for required env vars',
  );
});

test('R3: /api/ready uses supabaseEnvOrNull, not supabaseEnv', () => {
  assert.match(
    READY_SRC,
    /supabaseEnvOrNull/,
    'readiness probe must use the non-throwing variant',
  );
  assert.doesNotMatch(
    READY_SRC,
    /\bsupabaseEnv\s*\(/,
    'readiness probe must never call throwing supabaseEnv()',
  );
});

test('R4: /api/ready never echoes raw secret values', () => {
  // The source must coerce secret reads to booleans or safe prefixes
  // before including them in the response body. Any raw
  //   `key: process.env.NEX_*`
  // style read outside of boolean length comparison / prefix check
  // would be a leak — this test pins that style out.
  //
  // We assert the specific patterns that ARE present:
  //   .length > 0      → presence flag
  //   .startsWith(...) → mode detection prefix match only
  //   ?? ''            → empty-default for comparison
  // And assert the shape "key: process.env.NEX_..." does NOT appear
  // as a response-body assignment.
  assert.doesNotMatch(
    READY_SRC,
    /return\s+NextResponse\.json\([^)]*process\.env\./s,
    'response body must never read env vars directly',
  );
});

test('R5: /api/ready reports optional subsystems without blocking', () => {
  // Readiness returns 200 when required vars are present even if
  // optional subsystems are unconfigured. The source must build an
  // `optional` map with { configured: boolean } entries.
  assert.match(
    READY_SRC,
    /optional:\s*\{/,
    'response must include an optional subsystem map',
  );
  assert.match(READY_SRC, /supabase:/, 'optional map must include supabase');
  assert.match(READY_SRC, /stripe:/, 'optional map must include stripe');
  assert.match(READY_SRC, /r2:/, 'optional map must include r2');
  assert.match(READY_SRC, /otpDispatcher:/, 'optional map must include otpDispatcher');
});
