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
  });

  if (error) {
    return { ok: false, code: error.message, message: error.message };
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
