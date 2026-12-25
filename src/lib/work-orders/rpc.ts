/**
 * NEX Work Order — server-side RPC wrappers.
 *
 * Every function in this file maps 1:1 onto a plpgsql security-definer RPC
 * authored in migrations/0021_rpc_work_orders.sql. When the canonical
 * Supabase project is not bound, each wrapper returns a structured
 * `supabase_not_bound` outcome rather than pretending success.
 *
 * NOTHING in this file silently writes a "paid" tip status. The
 * record_tip_intent wrapper exposes only the three permitted intent
 * values; attempting to call it with any other string surfaces the
 * database error (which itself is defended at three layers).
 */
import "server-only";
import { adminOrNull } from "@/lib/server/supabase-admin";
import type {
  WorkOrderAmendmentKind,
  WorkOrderTipIntent,
} from "./types";

export type RpcOutcome<T> =
  | { ok: true; result: T }
  | { ok: false; code: string; message: string };

type AdminClient = NonNullable<ReturnType<typeof adminOrNull>>;

function notBound<T>(): RpcOutcome<T> {
  return {
    ok: false,
    code: "supabase_not_bound",
    message:
      "This operation requires the canonical Supabase project to be bound. Owner approval pending.",
  };
}

function toText(v: unknown): string {
  return v == null ? "" : String(v);
}

async function call<T>(
  fn: (
    client: AdminClient,
  ) => PromiseLike<{ data: unknown; error: { message: string } | null }>,
  mapRow: (row: Record<string, unknown>) => T,
): Promise<RpcOutcome<T>> {
  const client = adminOrNull();
  if (!client) return notBound<T>();

  const { data, error } = await fn(client);
  if (error) {
    return { ok: false, code: error.message, message: error.message };
  }
  const row = Array.isArray(data) ? data[0] : data;
  if (row == null) {
    return { ok: false, code: "rpc_empty_response", message: "RPC returned no row." };
  }
  return { ok: true, result: mapRow(row as Record<string, unknown>) };
}

// ────────────────────────────────────────────────────────────────────────────
// create_work_order_update
// ────────────────────────────────────────────────────────────────────────────

export interface CreateUpdateResult {
  updateId: string;
}

export function createWorkOrderUpdate(input: {
  workOrderId: string;
  authorUserId: string;
  description: string;
  clientRequestId: string;
}): Promise<RpcOutcome<CreateUpdateResult>> {
  return call(
    (c) =>
      c.rpc("create_work_order_update", {
        p_work_order_id: input.workOrderId,
        p_author_user_id: input.authorUserId,
        p_description: input.description,
        p_client_request_id: input.clientRequestId,
      }),
    // The RPC returns a scalar uuid, not a row. Normalise.
    (row) => ({
      updateId:
        typeof row === "string"
          ? row
          : toText(
              (row as { create_work_order_update?: unknown }).create_work_order_update ??
                row,
            ),
    }),
  );
}

// ────────────────────────────────────────────────────────────────────────────
// post_work_order_comment
// ────────────────────────────────────────────────────────────────────────────

export function postWorkOrderComment(input: {
  workOrderUpdateId: string;
  authorUserId: string;
  parentCommentId: string | null;
  body: string;
  clientRequestId: string;
}): Promise<RpcOutcome<{ commentId: string }>> {
  return call(
    (c) =>
      c.rpc("post_work_order_comment", {
        p_work_order_update_id: input.workOrderUpdateId,
        p_author_user_id: input.authorUserId,
        p_parent_comment_id: input.parentCommentId,
        p_body: input.body,
        p_client_request_id: input.clientRequestId,
      }),
    (row) => ({
      commentId:
        typeof row === "string"
          ? row
          : toText(
              (row as { post_work_order_comment?: unknown }).post_work_order_comment ??
                row,
            ),
    }),
  );
}

// ────────────────────────────────────────────────────────────────────────────
// propose_deadline_amendment
// ────────────────────────────────────────────────────────────────────────────

export function proposeDeadlineAmendment(input: {
  workOrderId: string;
  proposerUserId: string;
  kind: WorkOrderAmendmentKind;
  proposedDeadline: string | null;
  proposedScopeDescription: string | null;
  proposedDeliverables: unknown | null;
  proposedPriceMinor: number | null;
  proposedCurrency: string | null;
}): Promise<RpcOutcome<{ amendmentId: string }>> {
  return call(
    (c) =>
      c.rpc("propose_deadline_amendment", {
        p_work_order_id: input.workOrderId,
        p_proposer_user_id: input.proposerUserId,
        p_kind: input.kind,
        p_proposed_deadline: input.proposedDeadline,
        p_proposed_scope_description: input.proposedScopeDescription,
        p_proposed_deliverables: input.proposedDeliverables,
        p_proposed_price_minor: input.proposedPriceMinor,
        p_proposed_currency: input.proposedCurrency,
      }),
    (row) => ({
      amendmentId:
        typeof row === "string"
          ? row
          : toText(
              (row as { propose_deadline_amendment?: unknown }).propose_deadline_amendment ??
                row,
            ),
    }),
  );
}

// ────────────────────────────────────────────────────────────────────────────
// submit_final_work (server_on_time_flag computed INSIDE the RPC)
// ────────────────────────────────────────────────────────────────────────────

export interface SubmitFinalResult {
  submissionId: string;
  submissionUpdateId: string;
  serverOnTimeFlag: boolean;
}

export function submitFinalWork(input: {
  workOrderId: string;
  authorUserId: string;
  description: string;
  clientRequestId: string;
}): Promise<RpcOutcome<SubmitFinalResult>> {
  return call(
    (c) =>
      c.rpc("submit_final_work", {
        p_work_order_id: input.workOrderId,
        p_author_user_id: input.authorUserId,
        p_description: input.description,
        p_client_request_id: input.clientRequestId,
      }),
    (row) => ({
      submissionId: toText(row.submission_id),
      submissionUpdateId: toText(row.submission_update_id),
      serverOnTimeFlag: Boolean(row.server_on_time_flag),
    }),
  );
}

// ────────────────────────────────────────────────────────────────────────────
// accept_submission / request_changes
// ────────────────────────────────────────────────────────────────────────────

export function acceptSubmission(input: {
  submissionId: string;
  customerUserId: string;
  feedback: string | null;
}): Promise<RpcOutcome<{ workOrderId: string; onTime: boolean }>> {
  return call(
    (c) =>
      c.rpc("accept_submission", {
        p_submission_id: input.submissionId,
        p_customer_user_id: input.customerUserId,
        p_feedback: input.feedback,
      }),
    (row) => ({
      workOrderId: toText(row.work_order_id),
      onTime: Boolean(row.server_on_time_flag),
    }),
  );
}

export function requestChanges(input: {
  submissionId: string;
  customerUserId: string;
  feedback: string;
}): Promise<RpcOutcome<{ workOrderId: string }>> {
  return call(
    (c) =>
      c.rpc("request_changes", {
        p_submission_id: input.submissionId,
        p_customer_user_id: input.customerUserId,
        p_feedback: input.feedback,
      }),
    (row) => ({
      workOrderId: toText(row.work_order_id),
    }),
  );
}

// ────────────────────────────────────────────────────────────────────────────
// cancel_work_order / record_failure_review
// ────────────────────────────────────────────────────────────────────────────

export function cancelWorkOrder(input: {
  workOrderId: string;
  actorUserId: string;
  reason: string | null;
  mutual?: boolean;
}): Promise<RpcOutcome<{ workOrderId: string; status: string }>> {
  return call(
    (c) =>
      c.rpc("cancel_work_order", {
        p_work_order_id: input.workOrderId,
        p_actor_user_id: input.actorUserId,
        p_reason: input.reason,
        p_mutual: input.mutual ?? false,
      }),
    (row) => ({
      workOrderId: toText(row.id),
      status: toText(row.status),
    }),
  );
}

// ────────────────────────────────────────────────────────────────────────────
// record_tip_intent — INTENT-ONLY. The `intent` parameter is strongly typed
// to the three permitted values; the compiler and the DB constraint together
// forbid any 'paid' value.
// ────────────────────────────────────────────────────────────────────────────

export function recordTipIntent(input: {
  workOrderId: string;
  customerUserId: string;
  intent: WorkOrderTipIntent;
  amountDeclaredMinor: number | null;
  amountCurrency: string | null;
}): Promise<RpcOutcome<{ tipId: string }>> {
  return call(
    (c) =>
      c.rpc("record_tip_intent", {
        p_work_order_id: input.workOrderId,
        p_customer_user_id: input.customerUserId,
        p_intent: input.intent,
        p_amount_declared_minor: input.amountDeclaredMinor,
        p_amount_currency: input.amountCurrency,
      }),
    (row) => ({ tipId: toText(row.id) }),
  );
}
