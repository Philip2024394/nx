/**
 * HQ send-as operation helpers (owner-sealed 2026-12-28).
 *
 * Owns the small pure logic that bounds the HQ send-as lifecycle:
 *   • operation-id minting — server-side only; clients MUST NOT supply.
 *   • payload fingerprint — canonical sha256 over the operation inputs,
 *     so an idempotent retry is only idempotent on identical inputs.
 *   • request-shape validation.
 *
 * Deliberately has NO Supabase or HTTP dependencies — the Supabase
 * caller lives in `./supabase.ts`, the HTTP route composes both.
 */
import { randomUUID, createHash } from 'node:crypto';

export interface SendAsRequest {
  /** Idempotency key. Minted by the server. */
  operationId: string;
  /** HQ-managed NexUser id — the represented sender. */
  senderUserId: string;
  /** Target conversation id. */
  conversationId: string;
  /** Message body. 1..4000 chars. */
  body: string;
  /** Optional reply target. */
  replyToMessageId: string | null;
}

export interface SendAsActor {
  nexId: string;
  role: 'super_admin' | 'admin' | 'support';
  elevationId: string | null;
}

/** Mint a new operation id. Server-side only. */
export function mintOperationId(): string {
  return `op_${randomUUID()}`;
}

/**
 * Deterministic sha256 hex of the normalised inputs that together
 * define the operation's identity. Two calls with the same values
 * produce the same fingerprint; any change rejects the idempotent
 * replay.
 *
 * Normalisation: JSON.stringify over a key-ordered object. No locale
 * normalisation of the body — bytes-equal is the contract.
 */
export function payloadFingerprint(req: SendAsRequest): string {
  const canonical = JSON.stringify({
    conversation_id: req.conversationId,
    sender_user_id: req.senderUserId,
    body: req.body,
    reply_to_message_id: req.replyToMessageId ?? null,
  });
  return createHash('sha256').update(canonical, 'utf8').digest('hex');
}

/**
 * Validate the shape of a send-as request. Returns either a
 * normalised request or a structured error naming the first failure.
 * No DB calls.
 */
export type ValidationResult =
  | { ok: true; req: SendAsRequest }
  | { ok: false; code: ValidationCode };

export type ValidationCode =
  | 'operation_id_malformed'
  | 'sender_malformed'
  | 'conversation_malformed'
  | 'body_empty'
  | 'body_too_long'
  | 'reply_malformed';

export function validateSendAsRequest(input: {
  operationId: unknown;
  senderUserId: unknown;
  conversationId: unknown;
  body: unknown;
  replyToMessageId?: unknown;
}): ValidationResult {
  if (typeof input.operationId !== 'string' || input.operationId.length < 8) {
    return { ok: false, code: 'operation_id_malformed' };
  }
  if (typeof input.senderUserId !== 'string' || input.senderUserId.length < 1) {
    return { ok: false, code: 'sender_malformed' };
  }
  if (typeof input.conversationId !== 'string' || input.conversationId.length < 1) {
    return { ok: false, code: 'conversation_malformed' };
  }
  if (typeof input.body !== 'string' || input.body.length === 0) {
    return { ok: false, code: 'body_empty' };
  }
  if (input.body.length > 4000) {
    return { ok: false, code: 'body_too_long' };
  }
  let reply: string | null = null;
  if (input.replyToMessageId !== undefined && input.replyToMessageId !== null) {
    if (typeof input.replyToMessageId !== 'string' || input.replyToMessageId.length < 1) {
      return { ok: false, code: 'reply_malformed' };
    }
    reply = input.replyToMessageId;
  }
  return {
    ok: true,
    req: {
      operationId: input.operationId,
      senderUserId: input.senderUserId,
      conversationId: input.conversationId,
      body: input.body,
      replyToMessageId: reply,
    },
  };
}

/**
 * The complete terminal state of an HQ send-as operation as seen by
 * the operator UI. Mirrors the hq_operations row 1:1.
 */
export interface OperationState {
  operationId: string;
  actorNexId: string;
  actorRoleAtTime: 'super_admin' | 'admin' | 'support';
  elevationId: string | null;
  accountUserId: string;
  conversationId: string;
  payloadFingerprint: string;
  state: 'pending' | 'succeeded' | 'failed';
  startedAt: string;
  completedAt: string | null;
  failedAt: string | null;
  failureReason: string | null;
  messageId: string | null;
  lastEventId: string | null;
}

export function rowToOperationState(row: Record<string, unknown>): OperationState {
  return {
    operationId: String(row.operation_id),
    actorNexId: String(row.actor_nex_id),
    actorRoleAtTime: row.actor_role_at_time as OperationState['actorRoleAtTime'],
    elevationId: (row.elevation_id as string | null) ?? null,
    accountUserId: String(row.account_user_id),
    conversationId: String(row.conversation_id),
    payloadFingerprint: String(row.payload_fingerprint),
    state: row.state as OperationState['state'],
    startedAt: String(row.started_at),
    completedAt: (row.completed_at as string | null) ?? null,
    failedAt: (row.failed_at as string | null) ?? null,
    failureReason: (row.failure_reason as string | null) ?? null,
    messageId: (row.message_id as string | null) ?? null,
    lastEventId: (row.last_event_id as string | null) ?? null,
  };
}
