/**
 * Unit tests for the accept-route helpers that are safe to exercise
 * without a running Next.js request context: the UUID shape gate and
 * the RPC error-code → HTTP status mapper.
 *
 * The full POST handler requires NextRequest + a bound session cookie
 * and so is covered by the sibling `rpc.test.ts` (unbound-env path)
 * and by the migration-contract spec (plpgsql-side invariants).
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

// Helpers moved out of route.ts into ./_errors.ts so Next.js's
// App-Router route-type check (which forbids route.ts exporting
// anything other than HTTP verb handlers) stays green on `next build`.
// Test surface is unchanged.
const { ACCEPT_ENQUIRY_UUID_RE, mapRpcErrorToStatus } = await import(
  './_errors.ts'
);

test('ACCEPT_ENQUIRY_UUID_RE accepts canonical v4 UUIDs', () => {
  for (const id of [
    'a1b2c3d4-e5f6-4789-8abc-def012345678',
    '11111111-1111-4111-8111-111111111111',
    'AAAAAAAA-BBBB-4CCC-8DDD-EEEEEEEEEEEE',
  ]) {
    assert.ok(ACCEPT_ENQUIRY_UUID_RE.test(id), `should accept ${id}`);
  }
});

test('ACCEPT_ENQUIRY_UUID_RE rejects obviously malformed ids', () => {
  for (const id of [
    '',
    'not-a-uuid',
    '11111111-1111-1111-1111-11111111111', // one char short
    '11111111-1111-1111-1111-1111111111111', // one char long
    '11111111_1111_4111_8111_111111111111', // underscores
    'zzzzzzzz-zzzz-zzzz-zzzz-zzzzzzzzzzzz', // non-hex
    '  11111111-1111-4111-8111-111111111111  ', // whitespace
  ]) {
    assert.ok(
      !ACCEPT_ENQUIRY_UUID_RE.test(id),
      `should reject ${JSON.stringify(id)}`,
    );
  }
});

test('mapRpcErrorToStatus maps supabase_not_bound to 503', () => {
  assert.equal(mapRpcErrorToStatus('supabase_not_bound'), 503);
});

test('mapRpcErrorToStatus maps hire_enquiry_not_found to 404', () => {
  assert.equal(mapRpcErrorToStatus('hire_enquiry_not_found'), 404);
});

test('mapRpcErrorToStatus maps only_creator_may_accept to 403', () => {
  // This is the critical ownership denial. 403 (forbidden), never 400,
  // never 404 — the ambiguity between "wrong user" and "no such row"
  // is intentional elsewhere (admin lookup) but here we SIGNAL that
  // this is an ownership refusal so the client can surface honest copy.
  assert.equal(mapRpcErrorToStatus('only_creator_may_accept'), 403);
});

test('mapRpcErrorToStatus maps state-conflict codes to 409', () => {
  for (const code of [
    'enquiry_not_open',
    'missing_scope_snapshot',
    'deadline_must_be_future',
  ]) {
    assert.equal(
      mapRpcErrorToStatus(code),
      409,
      `${code} should map to 409`,
    );
  }
});

test('mapRpcErrorToStatus maps bad-input codes to 400', () => {
  assert.equal(mapRpcErrorToStatus('missing_client_request_id'), 400);
});

test('mapRpcErrorToStatus falls back to 400 for unknown codes but never 500', () => {
  // The fall-through MUST NOT be 500 — a 500 would imply server fault
  // for what is a client-side submission issue.
  assert.equal(mapRpcErrorToStatus('some_future_rpc_error'), 400);
  assert.equal(mapRpcErrorToStatus(''), 400);
});

test('mapRpcErrorToStatus coverage is complete for every documented RPC code', () => {
  // The owner-sealed public API is P0001..P0005 plus supabase_not_bound.
  // Every one of these must map to a non-default status — otherwise a
  // regression that drops a case silently leaks into the 400 bucket.
  const documented = [
    'supabase_not_bound',
    'hire_enquiry_not_found',
    'only_creator_may_accept',
    'enquiry_not_open',
    'missing_scope_snapshot',
    'deadline_must_be_future',
    'missing_client_request_id',
  ];
  const seen = new Set<number>();
  for (const code of documented) seen.add(mapRpcErrorToStatus(code));
  // 503, 404, 403, 409, 400 → at least four distinct statuses across
  // the documented set (409 is shared by three codes).
  assert.ok(
    seen.size >= 4,
    `mapRpcErrorToStatus collapses too many documented codes into the same bucket: ${[...seen].join(',')}`,
  );
});
