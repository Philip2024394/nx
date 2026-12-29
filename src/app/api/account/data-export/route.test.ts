/**
 * Structural contract test for /api/account/data-export and
 * /api/account/data-delete — the GDPR surface.
 *
 * Mirrors the contract-test pattern in src/app/api/support/route.contract.test.ts
 * and src/app/api/health/route.test.ts. The route handlers import
 * `next/server`, which the Node test runner cannot resolve without a
 * Next build, so we read the route source and pin the invariants that
 * make these endpoints safe to expose as the GDPR portability /
 * erasure entry points.
 *
 * Pinned invariants:
 *
 *   /api/account/data-export:
 *     X1. force-dynamic (no caching of per-user data).
 *     X2. Same-origin check is performed before any work.
 *     X3. Rate limit is applied keyed by user id.
 *     X4. Reports Supabase status (bound or not) in the response, so
 *         the manifest never silently claims "complete" when Supabase
 *         is not reached.
 *     X5. Includes an `unreachable` field — truthful limits named, not
 *         swallowed.
 *     X6. Deleted accounts get a short "alreadyDeleted" payload.
 *
 *   /api/account/data-delete:
 *     D1. force-dynamic.
 *     D2. Same-origin check is performed before any work.
 *     D3. Rate limit is applied keyed by user id.
 *     D4. Requires { confirm: true } in the body (400 otherwise).
 *     D5. Delegates to the existing deleteAccount() cascade so the
 *         erasure behaviour stays identical to DELETE /api/account.
 *     D6. Expires the nex_sid cookie on success.
 *     D7. Reports Supabase status (bound or not) in the response so
 *         the caller can see which sources were reached.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const EXPORT_SRC = readFileSync(
  path.join(process.cwd(), 'src/app/api/account/data-export/route.ts'),
  'utf8',
);
const DELETE_SRC = readFileSync(
  path.join(process.cwd(), 'src/app/api/account/data-delete/route.ts'),
  'utf8',
);

test('X1: /api/account/data-export is force-dynamic', () => {
  assert.match(
    EXPORT_SRC,
    /export\s+const\s+dynamic\s*=\s*['"]force-dynamic['"]/,
    'data-export must opt out of caching',
  );
});

test('X2: /api/account/data-export checks same-origin', () => {
  assert.match(EXPORT_SRC, /checkSameOrigin\s*\(/, 'must call checkSameOrigin');
  assert.match(EXPORT_SRC, /forbidden_origin/, 'must return forbidden_origin on failure');
});

test('X3: /api/account/data-export applies a per-user rate limit', () => {
  assert.match(
    EXPORT_SRC,
    /allow\(\s*`account-export:\$\{[^}]+\}`/,
    'rate limit key must be scoped by user id',
  );
  assert.match(EXPORT_SRC, /rate_limited/, 'must return rate_limited on 429 path');
});

test('X4: /api/account/data-export reports Supabase binding status', () => {
  assert.match(EXPORT_SRC, /supabaseEnvOrNull/, 'must use the non-throwing variant');
  assert.match(EXPORT_SRC, /supabase:\s*\{/, 'response body must include a supabase section');
  assert.match(EXPORT_SRC, /projectRef/, 'response must expose projectRef (or null)');
});

test('X5: /api/account/data-export declares an unreachable field', () => {
  assert.match(
    EXPORT_SRC,
    /unreachable/,
    'response body must list sources not reached by the export',
  );
  assert.match(
    EXPORT_SRC,
    /backups/,
    'unreachable list must name backups honestly',
  );
});

test('X6: /api/account/data-export short-circuits for deleted accounts', () => {
  assert.match(
    EXPORT_SRC,
    /state\s*===\s*['"]deleted['"]/,
    'must branch on state === "deleted"',
  );
  assert.match(
    EXPORT_SRC,
    /alreadyDeleted:\s*true/,
    'deleted path returns alreadyDeleted:true',
  );
});

test('D1: /api/account/data-delete is force-dynamic', () => {
  assert.match(
    DELETE_SRC,
    /export\s+const\s+dynamic\s*=\s*['"]force-dynamic['"]/,
    'data-delete must opt out of caching',
  );
});

test('D2: /api/account/data-delete checks same-origin', () => {
  assert.match(DELETE_SRC, /checkSameOrigin\s*\(/, 'must call checkSameOrigin');
  assert.match(DELETE_SRC, /forbidden_origin/, 'must return forbidden_origin on failure');
});

test('D3: /api/account/data-delete applies a per-user rate limit', () => {
  assert.match(
    DELETE_SRC,
    /allow\(\s*`account-delete:\$\{[^}]+\}`/,
    'rate limit key must be scoped by user id',
  );
  assert.match(DELETE_SRC, /rate_limited/, 'must return rate_limited on 429 path');
});

test('D4: /api/account/data-delete requires { confirm: true }', () => {
  assert.match(
    DELETE_SRC,
    /confirm\?\s*:\s*unknown/,
    'source must read `confirm` from the body typed as unknown',
  );
  assert.match(DELETE_SRC, /not_confirmed/, 'must return not_confirmed on missing confirmation');
});

test('D5: /api/account/data-delete delegates to deleteAccount()', () => {
  assert.match(
    DELETE_SRC,
    /import\s*\{[^}]*\bdeleteAccount\b[^}]*\}\s*from\s*['"]@\/lib\/data\/store['"]/,
    'must import deleteAccount from the store (shared cascade)',
  );
  assert.match(
    DELETE_SRC,
    /await\s+deleteAccount\s*\(\s*me\.id\s*\)/,
    'must call deleteAccount(me.id)',
  );
});

test('D6: /api/account/data-delete expires the nex_sid cookie on success', () => {
  assert.match(
    DELETE_SRC,
    /cookies\.set\(\s*COOKIE\s*,\s*['"]{2}\s*,\s*\{\s*path:\s*['"]\/['"]\s*,\s*maxAge:\s*0\s*\}/,
    'must expire the nex_sid cookie',
  );
});

test('D7: /api/account/data-delete reports Supabase binding status', () => {
  assert.match(DELETE_SRC, /supabaseEnvOrNull/, 'must use the non-throwing variant');
  assert.match(DELETE_SRC, /sources:\s*\{/, 'must include a sources map');
  assert.match(DELETE_SRC, /unreachable/, 'must include an unreachable list');
});
