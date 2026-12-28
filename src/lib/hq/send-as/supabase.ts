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
import { mapError, type SendAsFailureCode } from './error-map';

export type SendAsOutcome =
  | { ok: true; state: OperationState }
  | { ok: false; code: SendAsFailureCode; detail?: string };

// Re-exported so existing callers importing from this module continue
// to resolve. The canonical definition lives in ./error-map (pure, no
// server-only dependencies — see Claude B Stage 1 finding #3).
export { mapError };
export type { SendAsFailureCode };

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
