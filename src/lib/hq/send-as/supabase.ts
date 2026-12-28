/**
 * HQ send-as Supabase caller (server-only).
 *
 * Invokes the hq_send_as_managed RPC (migration 0042). Returns a
 * strict discriminated union so the route can map each outcome to a
 * precise HTTP response and audit event.
 *
 * This module is a bridge: it does NOT decide authorisation (the
 * route enforces requireHqPermission + elevation + managed target)
 * and it does NOT write the pre/post audit events (the route does).
 * It is a single-purpose RPC caller + error mapper.
 */
import 'server-only';
import { admin } from '../../server/supabase-admin';
import { rowToOperationState, type OperationState, type SendAsActor, type SendAsRequest } from './operation';

export type SendAsOutcome =
  | { ok: true; state: OperationState }
  | { ok: false; code: SendAsFailureCode; detail?: string };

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

export interface SendAsSupabaseArgs {
  req: SendAsRequest;
  actor: SendAsActor;
  payloadFingerprint: string;
  ipHash: string | null;
  uaHash: string | null;
  now?: string;
}

export async function callHqSendAsManaged(args: SendAsSupabaseArgs): Promise<SendAsOutcome> {
  const client = admin();
  const { data, error } = await client.rpc('hq_send_as_managed', {
    p_operation_id: args.req.operationId,
    p_actor_nex_id: args.actor.nexId,
    p_actor_role: args.actor.role,
    p_elevation_id: args.actor.elevationId,
    p_conversation_id: args.req.conversationId,
    p_sender_user_id: args.req.senderUserId,
    p_body: args.req.body,
    p_reply_to_message_id: args.req.replyToMessageId,
    p_payload_fingerprint: args.payloadFingerprint,
    p_ip_hash: args.ipHash,
    p_ua_hash: args.uaHash,
    p_now: args.now ?? new Date().toISOString(),
  });
  if (error) {
    return { ok: false, code: mapError(error.message ?? ''), detail: error.message };
  }
  const row = Array.isArray(data) ? data[0] : data;
  if (!row || typeof row !== 'object') {
    return { ok: false, code: 'rpc_error', detail: 'empty_rpc_result' };
  }
  return { ok: true, state: rowToOperationState(row as Record<string, unknown>) };
}
