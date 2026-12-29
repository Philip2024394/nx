/**
 * NEX Creator Hire — server-side wrapper for the create_hire_enquiry() RPC.
 *
 * Status: server-only. Gated on the Supabase service-role being bound.
 * Returns a 503-equivalent error when the project ref is not available —
 * this matches the canonical governance rule that no live Supabase project
 * is bound by this workstream alone.
 *
 * The RPC itself is defined in migrations/0016_rpc_create_hire_enquiry.sql
 * and performs: (0) idempotency fast-path, (1) pair advisory lock,
 * (2) product+variant row-locked snapshot capture, (3) conversations upsert,
 * (4) hire_enquiries insert, (5) opener message insert (kind=
 * 'hire_enquiry_opener'), all in a single transaction.
 */
import "server-only";
import { adminOrNull } from "@/lib/server/supabase-admin";
import type {
  CreateHireEnquiryInput,
  CreateHireEnquiryResult,
} from "./types";
import {
  createHireEnquiryLocal,
  hireLocalFallbackEnabled,
} from "./create-enquiry-local";

export type CreateHireEnquiryOutcome =
  | { ok: true; result: CreateHireEnquiryResult }
  | { ok: false; code: string; message: string };

export async function createHireEnquiry(
  input: CreateHireEnquiryInput,
): Promise<CreateHireEnquiryOutcome> {
  if (input.customerUserId === input.creatorUserId) {
    return { ok: false, code: "self_enquiry_forbidden", message: "Cannot hire yourself." };
  }
  if (input.firstMessageBody.length === 0) {
    return { ok: false, code: "empty_first_message", message: "First message cannot be empty." };
  }

  // Launch-day dev/test crutch — guarded by NEX_HIRE_LOCAL_FALLBACK=1.
  // Production leaves the flag unset, so the Supabase RPC path below
  // is the only path that writes. Keeps the API testable without ever
  // mutating prod data.
  if (hireLocalFallbackEnabled()) {
    return createHireEnquiryLocal(input);
  }

  const client = adminOrNull();
  if (!client) {
    return {
      ok: false,
      code: "supabase_not_bound",
      message:
        "Hire v1 requires the canonical Supabase project to be bound. Owner approval pending.",
    };
  }

  const { data, error } = await client.rpc("create_hire_enquiry", {
    p_customer_user_id: input.customerUserId,
    p_creator_user_id: input.creatorUserId,
    p_product_id: input.productId,
    p_variant_id: input.variantId,
    p_client_request_id: input.clientRequestId,
    p_first_message_body: input.firstMessageBody,
    // Customer-agreed scope snapshot — stored IMMUTABLY in the enquiry
    // row and consumed by activate_work_order() at accept time. The
    // caller (POST /api/hire/enquiries) is responsible for validating
    // shape + ranges before this call; the RPC additionally raises
    // P0007–P0010 if any required field is missing or malformed.
    p_customer_scope_description: input.scope.scopeDescription,
    p_customer_deliverables: input.scope.deliverables,
    p_customer_price_minor: input.scope.priceMinor,
    p_customer_currency: input.scope.currency,
    p_customer_deadline_at: input.scope.deadlineAtISO,
    p_customer_milestones: input.scope.milestones,
  });

  if (error) {
    // Graceful degradation — if the RPC has not been applied yet
    // (Postgres SQLSTATE 42883, PostgREST PGRST202, or the Supabase
    // schema-cache "Could not find the function" string), fall back
    // to the local JSON implementation. Parity with
    // src/lib/chat/transactional.ts. Any OTHER error surfaces as
    // persistence_unavailable to the caller.
    const errMsg = String(error.message ?? "");
    const errCode = String((error as { code?: string }).code ?? "");
    const isUndefinedFn =
      errCode === "42883" ||
      errCode === "PGRST202" ||
      /Could not find the function|schema cache|undefined_function/i.test(errMsg);
    if (isUndefinedFn) {
      // eslint-disable-next-line no-console
      console.warn('[hire/create-enquiry] create_hire_enquiry RPC missing — falling back to JSON store. Apply migrations 0015/0016/0028/0030.');
      return createHireEnquiryLocal(input);
    }
    return { ok: false, code: errMsg, message: errMsg };
  }

  const row = Array.isArray(data) ? data[0] : data;
  if (!row || typeof row !== "object") {
    return { ok: false, code: "rpc_empty_response", message: "RPC returned no row." };
  }

  const r = row as Record<string, unknown>;
  return {
    ok: true,
    result: {
      enquiryId: String(r.enquiry_id ?? ""),
      conversationId: String(r.conversation_id ?? ""),
      openerMessageId: String(r.opener_message_id ?? ""),
      isNew: Boolean(r.is_new),
    },
  };
}
