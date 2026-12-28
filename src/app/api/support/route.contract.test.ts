/**
 * Structural contract test for /api/support (Stage S1).
 *
 * Mirrors the pattern in `src/app/api/claim/route.contract.test.ts`:
 * the route handler imports `next/server`, which the Node test runner
 * cannot resolve without a Next build. Instead of trying to boot a
 * runtime, we read the route source and pin the invariants that Stage
 * S1 relies on — a future edit that silently weakens any of these
 * must fail this test.
 *
 * These invariants are the owner-sealed safeguards for S1:
 *
 *   1. Identity is resolved from the server session, never from the
 *      request body.
 *   2. The response body does NOT leak the caller's email.
 *   3. When the Supabase flag is ON, the adapter is called; when it
 *      is OFF, the JSON append path is called.
 *   4. There is NO silent fallback from Supabase to the JSON path.
 *   5. The flag resolver is the single-point switch — the route does
 *      not read `process.env.NX_SUPABASE_SUPPORT_STORE` directly.
 *   6. Cross-origin writes are rejected before any persistence work.
 *   7. Rate limiting is applied before any persistence work.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const ROUTE_SRC = readFileSync(
  path.join(process.cwd(), 'src/app/api/support/route.ts'),
  'utf8',
);

test('route resolves identity exclusively from getOrCreateVisitor()', () => {
  // nexId MUST be set from `me.id` — the server-resolved session user.
  assert.match(
    ROUTE_SRC,
    /nexId:\s*me\.id/,
    'nexId must be sourced from me.id (the server-resolved session user)',
  );
  // The zod Body schema must NOT include any identity fields.
  const bodySchemaMatch = ROUTE_SRC.match(/const Body = z\.object\(\{([\s\S]*?)\}\);/);
  assert.ok(bodySchemaMatch, 'Body schema block must exist');
  const bodyFields = bodySchemaMatch![1]!;
  for (const forbidden of ['nexId', 'nex_id', 'userId', 'user_id', 'visitorId', 'visitor_id']) {
    assert.ok(
      !new RegExp(`\\b${forbidden}\\b\\s*:`).test(bodyFields),
      `Body schema must not accept ${forbidden} from the request body`,
    );
  }
});

test('response payload does not include the caller email', () => {
  // Find every NextResponse.json({...}) invocation and ensure no
  // success-path body includes `email`.
  const successResponseBlock = ROUTE_SRC.match(
    /return NextResponse\.json\(\{\s*ok:\s*true,[\s\S]*?\}\);/,
  );
  assert.ok(successResponseBlock, 'success response must exist');
  assert.ok(
    !/\bemail\b/.test(successResponseBlock![0]),
    'success response must not include an email field',
  );
});

test('flag is read through the dedicated predicate — not process.env directly', () => {
  assert.match(
    ROUTE_SRC,
    /import\s+\{[^}]*\bisSupabaseSupportStoreEnabledInternal\b[^}]*\}\s+from\s+['"]@\/lib\/support\/flag['"]/,
    'route must import the flag resolver from @/lib/support/flag',
  );
  assert.ok(
    !/process\.env\.NX_SUPABASE_SUPPORT_STORE/.test(ROUTE_SRC),
    'route must not read the env var directly — use the resolver',
  );
});

test('flag-ON branch calls the Supabase adapter; flag-OFF branch calls the JSON append', () => {
  assert.match(
    ROUTE_SRC,
    /import\s+\{[^}]*\bcreateSupabaseSupportAdapter\b[^}]*\}\s+from\s+['"]@\/lib\/support\/store-supabase['"]/,
    'route must import the Supabase adapter factory',
  );
  // The flag-on branch must await the adapter's append.
  assert.match(
    ROUTE_SRC,
    /if\s*\(\s*isSupabaseSupportStoreEnabledInternal\(\)\s*\)[\s\S]*?createSupabaseSupportAdapter\(\)\.append\(/,
    'the flag-ON branch must call createSupabaseSupportAdapter().append()',
  );
  // The else branch must call the JSON appender.
  assert.match(
    ROUTE_SRC,
    /}\s*else\s*\{[\s\S]*?appendSupportRecord\(/,
    'the flag-OFF branch must still call appendSupportRecord() (JSON path)',
  );
});

test('Supabase failure returns HTTP 503 persistence_unavailable WITHOUT falling back to the JSON path', () => {
  // Extract the flag-ON branch and assert its exact wire contract.
  // Owner-sealed (2026-12-26): Supabase failure MUST surface as
  //   HTTP 503 { "error": "persistence_unavailable" }
  // This is NOT the historical JSON-branch envelope (500 persist_failed).
  const onBranchMatch = ROUTE_SRC.match(
    /if\s*\(\s*isSupabaseSupportStoreEnabledInternal\(\)\s*\)\s*\{([\s\S]*?)\}\s*else/,
  );
  assert.ok(onBranchMatch, 'flag-ON branch must be parseable');
  const onBranch = onBranchMatch![1]!;

  // 1. Fail-closed: must NOT call the JSON append.
  assert.ok(
    !/appendSupportRecord\s*\(/.test(onBranch),
    'flag-ON branch must NOT call the JSON append — fail-closed is the sealed contract',
  );

  // 2. Error code must be `persistence_unavailable`.
  assert.match(
    onBranch,
    /error:\s*['"]persistence_unavailable['"]/,
    'flag-ON branch must return error: "persistence_unavailable" on adapter failure',
  );

  // 3. HTTP status must be 503.
  assert.match(
    onBranch,
    /status:\s*503\b/,
    'flag-ON branch must return HTTP 503 on adapter failure',
  );

  // 4. Must NOT regress to the JSON-branch envelope.
  assert.ok(
    !/error:\s*['"]persist_failed['"]/.test(onBranch),
    'flag-ON branch must NOT return persist_failed — that is the OFF branch envelope',
  );
  assert.ok(
    !/status:\s*500\b/.test(onBranch),
    'flag-ON branch must NOT return HTTP 500 — the owner-sealed contract is 503',
  );
});

test('flag-OFF (JSON) branch retains its historical 500 persist_failed envelope', () => {
  // Explicit pin so that the contract-correction above does not silently
  // leak into the historical JSON branch. The owner-sealed instruction
  // was: "Leave the existing flag-OFF JSON persistence branch and its
  // historical error response unchanged."
  const offBranchMatch = ROUTE_SRC.match(
    /\}\s*else\s*\{([\s\S]*?)\}\s*\n\s*return NextResponse\.json\(\{\s*\n\s*ok:\s*true/,
  );
  assert.ok(offBranchMatch, 'flag-OFF branch must be parseable');
  const offBranch = offBranchMatch![1]!;
  assert.match(
    offBranch,
    /error:\s*['"]persist_failed['"]/,
    'flag-OFF branch must retain its historical persist_failed envelope',
  );
  assert.match(
    offBranch,
    /status:\s*500\b/,
    'flag-OFF branch must retain its historical HTTP 500 status',
  );
});

// Helper: restrict all ordering assertions to the body of the POST
// handler so that the function declaration of `appendSupportRecord` (which
// appears earlier in the file) is not mistaken for a call site.
function handlerBody(): string {
  const start = ROUTE_SRC.indexOf('export async function POST(');
  assert.ok(start > 0, 'POST handler must exist');
  return ROUTE_SRC.slice(start);
}

test('cross-origin writes are rejected before any persistence work', () => {
  const body = handlerBody();
  const originCheckIdx = body.indexOf('checkSameOrigin(');
  const visitorIdx = body.indexOf('getOrCreateVisitor(');
  const appendIdx = body.indexOf('appendSupportRecord(');
  const adapterIdx = body.indexOf('createSupabaseSupportAdapter(');
  assert.ok(originCheckIdx > 0, 'origin check must be invoked');
  assert.ok(visitorIdx > originCheckIdx, 'visitor resolution must come after origin check');
  assert.ok(appendIdx > originCheckIdx, 'JSON append must come after origin check');
  assert.ok(adapterIdx > originCheckIdx, 'Supabase adapter must come after origin check');
});

test('rate limiting is applied before persistence work on both branches', () => {
  const body = handlerBody();
  const allowIdx = body.indexOf('allow(');
  const appendIdx = body.indexOf('appendSupportRecord(');
  const adapterIdx = body.indexOf('createSupabaseSupportAdapter(');
  assert.ok(allowIdx > 0, 'allow() rate-limit check must be invoked');
  assert.ok(appendIdx > allowIdx, 'JSON append must come after rate limit');
  assert.ok(adapterIdx > allowIdx, 'Supabase adapter must come after rate limit');
});

test('route rejects guest sessions with 401 not_claimed before touching persistence', () => {
  const notClaimedMatch = ROUTE_SRC.match(
    /if\s*\(\s*me\.state\s*!==\s*['"]claimed['"]\s*\)[\s\S]*?status:\s*401/,
  );
  assert.ok(
    notClaimedMatch,
    'guest sessions must be rejected 401 before any persistence path is reached',
  );
  // And this must appear BEFORE either persistence call (inside the handler).
  const body = handlerBody();
  const guardIdx = body.indexOf("me.state !== 'claimed'");
  const adapterIdx = body.indexOf('createSupabaseSupportAdapter(');
  const appendIdx = body.indexOf('appendSupportRecord(');
  assert.ok(adapterIdx > guardIdx, 'Supabase adapter must be gated behind claimed-state');
  assert.ok(appendIdx > guardIdx, 'JSON append must be gated behind claimed-state');
});
