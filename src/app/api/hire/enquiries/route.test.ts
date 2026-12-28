/**
 * Unit tests for `mapCreateErrorToStatus` — the create-enquiry outcome
 * code → HTTP status mapper.
 *
 * Pattern mirrors `src/app/api/hire/enquiries/[id]/accept/route.test.ts`:
 * exercise the pure helper in isolation. The full POST handler needs a
 * NextRequest + cookie context and is covered by the rpc.test.ts
 * unbound-env path and by the migration-contract spec.
 *
 * The outcome codes here are a stable public API consumed by the demo
 * chat client (`src/app/demo/chat/[conversationId]/ChatDemoClient.tsx`)
 * and surfaced in error toasts — a regression that silently drops a code
 * into the default 400 bucket must break a test here.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

// Import from the pure contract module — `./route.ts` imports
// `next/server` + `server-only` which the Node test runner cannot
// resolve in isolation. The route re-exports `mapCreateErrorToStatus`
// from `@/lib/hire/http-contract`, so the mapping tested here is the
// same one executing in production.
const { mapCreateErrorToStatus } = await import(
  '../../../../lib/hire/http-contract.ts'
);

test('maps supabase_not_bound to 503', () => {
  assert.equal(mapCreateErrorToStatus('supabase_not_bound'), 503);
});

test('maps self-party codes to 409', () => {
  // Stage D Priority 1 — the self_party_forbidden code is raised by
  // `rejectSelfPair` at the route edge; the RPC also raises
  // self_enquiry_forbidden as defence-in-depth. Both must be 409.
  assert.equal(mapCreateErrorToStatus('self_enquiry_forbidden'), 409);
  assert.equal(mapCreateErrorToStatus('self_party_forbidden'), 409);
});

test('maps identity-insufficient codes to 401', () => {
  // Guest or transient-session rejections surface as 401 so the
  // client's claim modal + refresh-session branches can key off them.
  assert.equal(mapCreateErrorToStatus('account_not_claimed'), 401);
  assert.equal(mapCreateErrorToStatus('session_missing'), 401);
});

test('maps not-found codes to 404', () => {
  assert.equal(mapCreateErrorToStatus('product_not_found'), 404);
  assert.equal(mapCreateErrorToStatus('variant_not_found'), 404);
});

test('maps Stage D scope-validation codes to 400', () => {
  // Migration 0030 introduced P0007–P0010 for scope-snapshot
  // validation. These are client-fixable bad-input errors — never 500,
  // never 409 (the row does not exist yet, so there is no state
  // conflict to report).
  for (const code of [
    'deadline_must_be_future',
    'missing_scope_description',
    'missing_or_invalid_price',
    'missing_or_invalid_currency',
  ]) {
    assert.equal(
      mapCreateErrorToStatus(code),
      400,
      `${code} should map to 400`,
    );
  }
});

test('maps product/variant soft-delete + kind mismatches to 400', () => {
  for (const code of [
    'product_not_a_creator_service',
    'product_soft_deleted',
    'variant_soft_deleted',
  ]) {
    assert.equal(
      mapCreateErrorToStatus(code),
      400,
      `${code} should map to 400`,
    );
  }
});

test('maps empty-first-message + rpc_empty_response to 400', () => {
  assert.equal(mapCreateErrorToStatus('empty_first_message'), 400);
  assert.equal(mapCreateErrorToStatus('rpc_empty_response'), 400);
});

test('falls back to 400 for unknown codes — never 500', () => {
  // A 500 would wrongly imply server fault for what is a client-side
  // submission issue. Pin this so a future refactor does not accidentally
  // introduce a default 500 branch.
  assert.equal(mapCreateErrorToStatus('some_future_rpc_code'), 400);
  assert.equal(mapCreateErrorToStatus(''), 400);
});

test('coverage: documented outcome codes span at least four distinct statuses', () => {
  // The full public API: six outcome families — 503, 409, 401, 404, 400
  // (plus the implicit 200/201 success path). If a regression collapses
  // several of these into one bucket, the test surfaces it.
  const documented = [
    'supabase_not_bound', // 503
    'self_enquiry_forbidden', // 409
    'account_not_claimed', // 401
    'product_not_found', // 404
    'deadline_must_be_future', // 400
  ];
  const seen = new Set<number>();
  for (const code of documented) seen.add(mapCreateErrorToStatus(code));
  assert.ok(
    seen.size >= 5,
    `expected at least 5 distinct statuses across ${documented.length} documented codes; got ${[...seen].sort().join(',')}`,
  );
});
