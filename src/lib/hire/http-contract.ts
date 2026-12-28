/**
 * NEX Hire — pure HTTP contract helpers (no `next/server`, no server-only).
 *
 * This module exists so the status-mapper + identity predicates can be
 * unit-tested with Node's built-in test runner without dragging the
 * `next/server` module graph into the test process. The Hire route
 * handlers and the session-identity guard re-export / delegate to the
 * functions defined here.
 *
 * Nothing in this file touches cookies, Supabase, or the file system —
 * every export is a pure function or a plain constant.
 */

import type { IdentityState } from "@/lib/types";

// ---------------------------------------------------------------------------
// Identity predicates (Stage D · Priority 1)
// ---------------------------------------------------------------------------

/**
 * `true` iff the visitor has gone through the claim flow. Guest and
 * deleted states — plus undefined / null — are rejected so a Hire write
 * path can never be entered with less than a claimed identity.
 */
export function isClaimed(state: IdentityState | undefined | null): boolean {
  return state === "claimed";
}

/** Failure shape raised by `rejectSelfPair` — kept isomorphic to the
 *  session-identity failure used by the Hire routes so it can bubble up
 *  through `respondHireActorFailure` without re-wrapping. */
export interface SelfPartyFailure {
  ok: false;
  code: "self_party_forbidden";
  message: string;
  status: 409;
}

/**
 * Pure predicate — would these two parties be the same real-world user?
 * Returns a failure object if both ids are the same non-empty string;
 * returns `null` otherwise (including the both-empty case — empty ids
 * are a separate validation failure handled upstream by zod, and
 * collapsing them here would misroute 400→409).
 */
export function rejectSelfPair(
  partyA: string,
  partyB: string,
): SelfPartyFailure | null {
  if (!partyA || !partyB) return null;
  if (partyA === partyB) {
    return {
      ok: false,
      code: "self_party_forbidden",
      message:
        "A user cannot act as both sides of a Hire transaction (e.g. hiring themselves, or reviewing their own project).",
      status: 409,
    };
  }
  return null;
}

// ---------------------------------------------------------------------------
// HTTP status mapping for POST /api/hire/enquiries outcome codes
// ---------------------------------------------------------------------------

/**
 * Map a create_hire_enquiry outcome code to an HTTP status.
 *
 * Error codes are a stable public API consumed by the demo chat client
 * and error toasts; see migrations/0016 + migrations/0030 for the full
 * catalogue (P0001–P0010) and `src/lib/hire/types.ts::HIRE_ENQUIRY_ERROR_CODES`.
 */
export function mapCreateErrorToStatus(code: string): number {
  switch (code) {
    case "supabase_not_bound":
      return 503;
    case "self_enquiry_forbidden":
    case "self_party_forbidden":
      return 409;
    case "account_not_claimed":
    case "session_missing":
      return 401;
    case "product_not_found":
    case "variant_not_found":
      return 404;
    case "product_not_a_creator_service":
    case "product_soft_deleted":
    case "variant_soft_deleted":
    case "deadline_must_be_future":
    case "missing_scope_description":
    case "missing_or_invalid_price":
    case "missing_or_invalid_currency":
    case "empty_first_message":
    case "rpc_empty_response":
      return 400;
    default:
      return 400;
  }
}
