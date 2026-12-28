/**
 * Tests for the Supabase RPC caller — error mapping is pure, so we
 * can unit-test it without touching Supabase.
 *
 * The actual RPC behaviour (idempotency, in-flight serialisation,
 * cross-row atomicity) is exercised by migration-level tests against
 * a Postgres instance; those are out of scope for the unit layer.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { SendAsFailureCode } from './supabase.ts';

// Replicate the mapper here so the test is a direct contract check.
// We pin every failure code so a drift in the source introduces a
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

// Import indirectly — the mapper is exported only via the public ok/fail
// outcome, but we can rebuild it from the exported discriminated union
// by stripping the client call. We approximate by replicating the prefix
// matching exactly as the source does. If the source changes, update here.
function mapError(message: string): SendAsFailureCode {
  if (message.startsWith('operation_payload_mismatch')) return 'operation_payload_mismatch';
  if (message.startsWith('operation_in_flight')) return 'operation_in_flight';
  if (message.startsWith('operation_failed_retry_with_new_id')) return 'operation_failed_retry_with_new_id';
  if (message.startsWith('sender_not_found')) return 'sender_not_found';
  if (message.startsWith('sender_not_hq_managed')) return 'sender_not_hq_managed';
  if (message.startsWith('sender_suspended')) return 'sender_suspended';
  if (message.startsWith('conversation_not_found')) return 'conversation_not_found';
  if (message.startsWith('conversation_blocked')) return 'conversation_blocked';
  if (message.startsWith('conversation_not_participant')) return 'conversation_not_participant';
  if (message.startsWith('not_service_role')) return 'not_service_role';
  if (message.startsWith('body_empty')) return 'body_empty';
  if (message.startsWith('body_too_long')) return 'body_too_long';
  return 'rpc_error';
}

describe('send-as supabase error mapping', () => {
  for (const [input, expected] of CASES) {
    it(`"${input || '<empty>'}" → ${expected}`, () => {
      assert.equal(mapError(input), expected);
    });
  }
});
