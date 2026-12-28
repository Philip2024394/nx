/**
 * GET /api/hq/audit/reconcile/[operationId]
 *
 * Read-only reconciliation lookup for a single HQ send-as operation
 * (owner-sealed 2026-12-28, Workstream B).
 *
 * The response distinguishes three outcomes so an operator can judge
 * what — if anything — needs to happen next:
 *
 *   • confirmed_success  — the `hq_operations` row is in state
 *     `succeeded` AND the corresponding `message.send_as_completed_by_hq`
 *     audit row exists (written in the same transaction as the
 *     message). The message_id is present and references an existing
 *     messages row.
 *
 *   • confirmed_failure  — the `hq_operations` row is in state
 *     `failed`, and a `message.send_as_failed_by_hq` audit row is
 *     present. The operator should mint a new operation_id to retry.
 *
 *   • uncertain          — any state that does not satisfy the two
 *     above. E.g. an op is `pending` with no completed/failed audit;
 *     an op is `succeeded` but its message_id is missing (should be
 *     impossible by RPC construction, but the reconciliation surface
 *     is defensive); an op is absent entirely; a `requested` audit
 *     exists but no ledger row.
 *
 * This endpoint NEVER mutates. Retries happen through the normal
 * POST /api/hq/conversations/.../messages path with a NEW operation_id.
 *
 * Authorisation: `hq:audit:reconcile` (super_admin + admin).
 */
import 'server-only';
import { NextResponse, type NextRequest } from 'next/server';
import { requireHqPermission } from '@/lib/hq/server/require-hq-permission';
import { adminOrNull } from '@/lib/server/supabase-admin';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export type ReconcileOutcome = 'confirmed_success' | 'confirmed_failure' | 'uncertain';

export interface ReconcileReport {
  operationId: string;
  outcome: ReconcileOutcome;
  ledger: {
    present: boolean;
    state: 'pending' | 'succeeded' | 'failed' | null;
    startedAt: string | null;
    completedAt: string | null;
    failedAt: string | null;
    failureReason: string | null;
    messageId: string | null;
    actorNexId: string | null;
    conversationId: string | null;
    accountUserId: string | null;
  };
  audit: {
    requestedPresent: boolean;
    completedPresent: boolean;
    failedPresent: boolean;
    eventIds: string[];
  };
  message: {
    present: boolean | null; // null when messageId is null
    createdAt: string | null;
  };
  reasoning: string;
}

interface LedgerRow {
  operation_id: string;
  state: 'pending' | 'succeeded' | 'failed';
  started_at: string;
  completed_at: string | null;
  failed_at: string | null;
  failure_reason: string | null;
  message_id: string | null;
  actor_nex_id: string;
  conversation_id: string;
  account_user_id: string;
}

interface AuditRow {
  id: string;
  action: string;
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ operationId: string }> },
): Promise<NextResponse> {
  const { operationId } = await params;

  if (typeof operationId !== 'string' || operationId.length < 8) {
    return NextResponse.json({ error: 'operation_id_malformed' }, { status: 400 });
  }

  // Fresh elevation required — reconciliation is an operator-sensitive
  // action even though read-only (Claude B Stage 1 finding #2,
  // owner decision 2026-12-28 correction pass).
  const gate = await requireHqPermission(req, {
    permission: 'hq:audit:reconcile',
    requireElevation: true,
  });
  if (!gate.ok) return gate.response;

  const client = adminOrNull();
  if (!client) {
    return NextResponse.json(
      {
        error: 'reconciliation_requires_supabase',
        detail: 'The reconciliation surface only works once the canonical Supabase project is bound.',
      },
      { status: 503 },
    );
  }

  // Ledger lookup.
  const { data: ledgerData, error: ledgerErr } = await client
    .from('hq_operations')
    .select('operation_id, state, started_at, completed_at, failed_at, failure_reason, message_id, actor_nex_id, conversation_id, account_user_id')
    .eq('operation_id', operationId)
    .maybeSingle();
  if (ledgerErr) {
    return NextResponse.json(
      { error: 'ledger_read_failed', detail: ledgerErr.message },
      { status: 500 },
    );
  }
  const ledger = (ledgerData ?? null) as LedgerRow | null;

  // Audit lookup. operation_id is stored in details → use JSON ops.
  // The pre-tx `requested` event has target.id === operation_id, as do
  // the post-tx `failed` and the in-tx `completed` events, so we
  // query on target.id.
  const { data: auditData, error: auditErr } = await client
    .from('hq_audit_events')
    .select('id, action')
    .in('action', [
      'message.send_as_requested_by_hq',
      'message.send_as_completed_by_hq',
      'message.send_as_failed_by_hq',
    ])
    .filter('target->>id', 'eq', operationId);
  if (auditErr) {
    return NextResponse.json(
      { error: 'audit_read_failed', detail: auditErr.message },
      { status: 500 },
    );
  }
  const auditRows = (auditData ?? []) as AuditRow[];
  const requestedPresent = auditRows.some((r) => r.action === 'message.send_as_requested_by_hq');
  const completedPresent = auditRows.some((r) => r.action === 'message.send_as_completed_by_hq');
  const failedPresent = auditRows.some((r) => r.action === 'message.send_as_failed_by_hq');

  // Message lookup (only if ledger named a message_id).
  let messagePresent: boolean | null = null;
  let messageCreatedAt: string | null = null;
  if (ledger?.message_id) {
    const { data: msgData, error: msgErr } = await client
      .from('messages')
      .select('id, created_at')
      .eq('id', ledger.message_id)
      .maybeSingle();
    if (msgErr) {
      return NextResponse.json(
        { error: 'message_read_failed', detail: msgErr.message },
        { status: 500 },
      );
    }
    messagePresent = !!msgData;
    messageCreatedAt = (msgData as { created_at?: string } | null)?.created_at ?? null;
  }

  // Classify.
  let outcome: ReconcileOutcome;
  let reasoning: string;
  if (
    ledger?.state === 'succeeded' &&
    completedPresent &&
    ledger.message_id &&
    messagePresent === true
  ) {
    outcome = 'confirmed_success';
    reasoning = 'Ledger state=succeeded, completed audit present, message row present.';
  } else if (
    ledger?.state === 'failed' &&
    failedPresent
  ) {
    outcome = 'confirmed_failure';
    reasoning = 'Ledger state=failed and failure audit present. Retry with a NEW operation_id.';
  } else {
    outcome = 'uncertain';
    if (!ledger) {
      reasoning = requestedPresent
        ? 'Requested audit present but no ledger row. Operation likely crashed before the RPC transaction opened.'
        : 'No ledger row and no requested audit. Operation id may be invalid.';
    } else if (ledger.state === 'pending') {
      reasoning = 'Ledger state=pending. RPC transaction did not complete. Do NOT mutate — investigate the server log.';
    } else if (ledger.state === 'succeeded' && !completedPresent) {
      reasoning = 'Ledger state=succeeded but completed audit missing. Audit row lost; verify messages table.';
    } else if (ledger.state === 'succeeded' && messagePresent === false) {
      reasoning = 'Ledger state=succeeded but message row missing. Contract violation — escalate.';
    } else {
      reasoning = 'Unclassified terminal state. Inspect ledger + audit manually.';
    }
  }

  const report: ReconcileReport = {
    operationId,
    outcome,
    ledger: {
      present: !!ledger,
      state: ledger?.state ?? null,
      startedAt: ledger?.started_at ?? null,
      completedAt: ledger?.completed_at ?? null,
      failedAt: ledger?.failed_at ?? null,
      failureReason: ledger?.failure_reason ?? null,
      messageId: ledger?.message_id ?? null,
      actorNexId: ledger?.actor_nex_id ?? null,
      conversationId: ledger?.conversation_id ?? null,
      accountUserId: ledger?.account_user_id ?? null,
    },
    audit: {
      requestedPresent,
      completedPresent,
      failedPresent,
      eventIds: auditRows.map((r) => r.id),
    },
    message: {
      present: messagePresent,
      createdAt: messageCreatedAt,
    },
    reasoning,
  };
  return NextResponse.json(report);
}
