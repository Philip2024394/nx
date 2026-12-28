/**
 * Tests for the Supabase RPC caller — error mapping is pure, so we
 * can unit-test it without touching Supabase.
 *
 * The actual RPC behaviour (idempotency, in-flight serialisation,
 * cross-row atomicity) is exercised by migration-level tests against
 * a Postgres instance; those are out of scope for the unit layer.
 *
 * Correction 2026-12-28: this suite now imports the real mapError
 * from ./supabase instead of duplicating it inline. Previous version
 * replicated the mapper body, so source-side drift was invisible
 * (Claude B Stage 1 finding #3).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mapError, type SendAsFailureCode } from './error-map.ts';

// Every failure code is pinned — a drift in the source introduces a
// test failure instead of a silent downgrade to 'rpc_error'.
const CASES: Array<[string, SendAsFailureCode]> = [
  ['operation_payload_mismatch: hash a vs b', 'operation_payload_mismatch'],
  ['operation_in_flight', 'operation_in_flight'],
  ['operation_failed_retry_with_new_id', 'operation_failed_retry_with_new_id'],
  ['sender_not_found: NX-xxx', 'sender_not_found'],
  ['sender_not_hq_managed: NX-yyy', 'sender_not_hq_managed'],
  ['sender_suspended: NX-zzz', 'sender_suspended'],
  ['conversation_not_found: c1', 'conversation_not_found'],
  ['conversation_blocked: c2', 'conversation_blocked'],
  ['conversation_not_participant: c3', 'conversation_not_participant'],
  ['not_service_role', 'not_service_role'],
  ['body_empty', 'body_empty'],
  ['body_too_long: 4001', 'body_too_long'],
  ['something_totally_unexpected', 'rpc_error'],
  ['', 'rpc_error'],
];

describe('send-as supabase error mapping', () => {
  for (const [input, expected] of CASES) {
    it(`"${input || '<empty>'}" → ${expected}`, () => {
      assert.equal(mapError(input), expected);
    });
  }
});
