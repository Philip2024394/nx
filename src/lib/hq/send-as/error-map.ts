/**
 * Pure error-code mapper for the hq_send_as_managed RPC.
 *
 * Extracted from supabase.ts so the unit test can import the real
 * mapper without pulling in the server-only Supabase client transitively
 * (Claude B Stage 1 finding #3, owner correction pass 2026-12-28).
 * No `server-only` sentinel here — this file is pure logic, safe to
 * import from anywhere, including tests under Node's ESM resolver.
 */

export type SendAsFailureCode =
  | 'operation_payload_mismatch'
  | 'operation_in_flight'
  | 'operation_failed_retry_with_new_id'
  | 'sender_not_found'
  | 'sender_not_hq_managed'
  | 'sender_suspended'
  | 'conversation_not_found'
  | 'conversation_blocked'
  | 'conversation_not_participant'
  | 'not_service_role'
  | 'body_empty'
  | 'body_too_long'
  | 'rpc_error';

export function mapError(message: string): SendAsFailureCode {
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
