/**
 * POST /api/hq/conversations/[conversationId]/messages
 *
 * HQ reply-as-user (owner-sealed 2026-12-28, Workstream B).
 *
 * Three-verb audit lifecycle around a single atomic RPC:
 *   1. The server mints the operation_id and the canonical payload
 *      fingerprint. Clients MUST NOT supply either.
 *   2. `message.send_as_requested_by_hq` is written BEFORE the RPC
 *      so an operator can see the intent even if the process dies
 *      mid-call.
 *   3. `hq_send_as_managed` runs the atomic insert + bump + the
 *      `message.send_as_completed_by_hq` audit event inside one
 *      transaction. The completion audit therefore cannot exist
 *      without the message, and vice versa.
 *   4. On any RPC failure the server writes
 *      `message.send_as_failed_by_hq` so the reconciliation surface
 *      sees a terminal state.
 *
 * Idempotency is bounded by the server-minted `operation_id`. A retry
 * of the exact same operation (identical payload fingerprint) returns
 * the previously-committed state. A retry with a DIFFERENT payload
 * under the same id is rejected as `operation_payload_mismatch` — the
 * caller must mint a new id.
 */
import 'server-only';
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { requireHqPermission } from '@/lib/hq/server/require-hq-permission';
import {
  appendHqAuditEvent,
  appendHqAuditEventStrict,
  HqAuditWriteError,
} from '@/lib/hq/audit/write';
import { sendAsManagedTransactional } from '@/lib/chat/transactional';
import {
  mintOperationId,
  payloadFingerprint,
  validateSendAsRequest,
} from '@/lib/hq/send-as/operation';
import type { SendAsFailureCode } from '@/lib/hq/send-as/supabase';
import { fingerprintIp, fingerprintUa } from '@/lib/server/error-logger-pure';
import { checkSameOrigin } from '@/lib/security/same-origin';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const Body = z
  .object({
    senderUserId: z.string().min(1),
    body: z.string().min(1).max(4000),
    replyToMessageId: z.string().min(1).nullable().optional(),
  })
  .strict();

function mapFailureToStatus(code: SendAsFailureCode): number {
  switch (code) {
    case 'operation_payload_mismatch':
      return 409;
    case 'operation_in_flight':
      return 409;
    case 'operation_failed_retry_with_new_id':
      return 409;
    case 'sender_not_found':
      return 404;
    case 'sender_not_hq_managed':
      return 403;
    case 'sender_suspended':
      return 409;
    case 'conversation_not_found':
      return 404;
    case 'conversation_blocked':
      return 409;
    case 'conversation_not_participant':
      return 403;
    case 'not_service_role':
      return 500;
    case 'body_empty':
      return 400;
    case 'body_too_long':
      return 400;
    case 'rpc_error':
      return 500;
    default:
      return 500;
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ conversationId: string }> },
): Promise<NextResponse> {
  const { conversationId } = await params;

  // CSRF defence: HQ send-as is a high-trust state-changing endpoint.
  // Every other /api write route enforces same-origin via Origin/Referer;
  // this route had been missing the check (chat audit P0, owner-authorised
  // Phase A fix 2026-12-28). Apply before any body parsing so the response
  // shape is uniform with other routes under cross-origin probes.
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json(
      { error: 'forbidden_origin', reason: origin.reason },
      { status: 403 },
    );
  }

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: 'bad_json' }, { status: 400 });
  }
  const parsed = Body.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: 'validation' }, { status: 400 });
  }

  // Authorisation + managed-target gate.
  // Fresh elevation is required — send-as is a high-trust action (Claude B
  // Stage 1 finding #1, owner decision 2026-12-28 correction pass).
  const gate = await requireHqPermission(req, {
    permission: 'hq:messages:send_as',
    targetUserId: parsed.data.senderUserId,
    requireElevation: true,
  });
  if (!gate.ok) return gate.response;

  // Mint operation_id server-side. Clients MUST NOT supply.
  const operationId = mintOperationId();
  const validation = validateSendAsRequest({
    operationId,
    senderUserId: parsed.data.senderUserId,
    conversationId,
    body: parsed.data.body,
    replyToMessageId: parsed.data.replyToMessageId ?? null,
  });
  if (!validation.ok) {
    return NextResponse.json({ error: validation.code }, { status: 400 });
  }
  const sendReq = validation.req;
  const fingerprint = payloadFingerprint(sendReq);

  const ip =
    req.headers.get('cf-connecting-ip') ??
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ??
    undefined;
  const ua = req.headers.get('user-agent') ?? undefined;
  const ipHash = fingerprintIp(ip);
  const uaHash = fingerprintUa(ua);

  // Pre-tx audit: intent is observable even if the server dies before
  // the RPC returns. target.id is the operation_id so the audit log
  // joins straight back to the hq_operations ledger.
  //
  // STRICT write. If the requested audit cannot be committed we MUST
  // NOT invoke the protected RPC — otherwise an operation could succeed
  // without its load-bearing pre-tx audit row, undermining the
  // reconciliation contract (Claude B Stage 1 finding #6,
  // owner correction pass 2026-12-28).
  try {
    await appendHqAuditEventStrict({
      req,
      actorNexId: gate.ctx.user.id,
      actorRole: gate.ctx.role,
      elevationId: gate.ctx.elevationId,
      action: 'message.send_as_requested_by_hq',
      target: { table: 'hq_operations', id: operationId },
      details: {
        operation_id: operationId,
        conversation_id: conversationId,
        account_user_id: sendReq.senderUserId,
        payload_fingerprint: fingerprint,
        body_length: sendReq.body.length,
        reply_to_message_id: sendReq.replyToMessageId,
      },
    });
  } catch (err) {
    if (err instanceof HqAuditWriteError) {
      return NextResponse.json(
        { error: 'audit_precommit_failed', operationId },
        { status: 500 },
      );
    }
    throw err;
  }

  // Atomic send. The completed audit is written INSIDE the RPC tx,
  // so on ok=true we do NOT write it again here.
  const outcome = await sendAsManagedTransactional({
    req: sendReq,
    actor: {
      nexId: gate.ctx.user.id,
      role: gate.ctx.role === 'visitor' ? 'support' : gate.ctx.role,
      elevationId: gate.ctx.elevationId,
    },
    payloadFingerprint: fingerprint,
    ipHash,
    uaHash,
  });

  if (!outcome.ok) {
    // Post-tx failure audit. Business write did not occur.
    await appendHqAuditEvent({
      req,
      actorNexId: gate.ctx.user.id,
      actorRole: gate.ctx.role,
      elevationId: gate.ctx.elevationId,
      action: 'message.send_as_failed_by_hq',
      target: { table: 'hq_operations', id: operationId },
      details: {
        operation_id: operationId,
        conversation_id: conversationId,
        account_user_id: sendReq.senderUserId,
        payload_fingerprint: fingerprint,
        failure_code: outcome.code,
        failure_detail: outcome.detail ?? null,
      },
    });
    return NextResponse.json(
      { error: outcome.code, operationId },
      { status: mapFailureToStatus(outcome.code) },
    );
  }

  return NextResponse.json({
    ok: true,
    operationId,
    state: outcome.state,
  });
}
