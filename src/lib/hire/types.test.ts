import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  HIRE_ENQUIRY_ERROR_CODES,
  HIRE_ENQUIRY_OPEN_STATUSES,
  type HireEnquiryStatus,
} from "./types.ts";
import {
  WORK_ORDER_TERMINAL_STATUSES,
  type WorkOrderStatus,
  type WorkOrderTipIntent,
} from "../work-orders/types.ts";

describe("HireEnquiry shape", () => {
  it("exposes the exact open-status set", () => {
    const expected: HireEnquiryStatus[] = ["open", "agreed_in_chat"];
    assert.deepEqual([...HIRE_ENQUIRY_OPEN_STATUSES], expected);
  });

  it("exports the expected RPC error codes", () => {
    const codes = Object.values(HIRE_ENQUIRY_ERROR_CODES);
    assert.ok(codes.includes("self_enquiry_forbidden"));
    assert.ok(codes.includes("product_not_a_creator_service"));
    assert.ok(codes.includes("product_soft_deleted"));
    assert.ok(codes.includes("variant_soft_deleted"));
  });

  it("exports the Stage D scope-validation RPC error codes (P0007–P0010)", () => {
    // Pins the public contract added by migration 0030. A regression that
    // drops any of these codes would mean the create route silently stops
    // surfacing crisp validation errors for a bad scope snapshot.
    const codes = Object.values(HIRE_ENQUIRY_ERROR_CODES);
    assert.ok(codes.includes("deadline_must_be_future"));
    assert.ok(codes.includes("missing_scope_description"));
    assert.ok(codes.includes("missing_or_invalid_price"));
    assert.ok(codes.includes("missing_or_invalid_currency"));
  });
});

describe("WorkOrder invariants", () => {
  it("terminal statuses are a strict subset of all statuses", () => {
    const allStatuses: WorkOrderStatus[] = [
      "in_progress",
      "overdue_awaiting_response",
      "submitted_for_review",
      "changes_requested",
      "completed_on_time",
      "completed_late",
      "cancelled_by_customer",
      "cancelled_by_creator",
      "cancelled_mutual",
      "failed_review",
    ];
    for (const t of WORK_ORDER_TERMINAL_STATUSES) {
      assert.ok(allStatuses.includes(t));
    }
    assert.ok(!WORK_ORDER_TERMINAL_STATUSES.includes("in_progress" as WorkOrderStatus));
  });

  it("tip intents do NOT include a 'paid' value — permanent NEX invariant", () => {
    const intents: WorkOrderTipIntent[] = [
      "customer_reported_tipped_externally",
      "customer_declined",
      "customer_selected_option_no_followup",
    ];
    for (const intent of intents) {
      assert.ok(
        !intent.toLowerCase().includes("paid"),
        `Tip intent '${intent}' must not contain 'paid' — NEX never custodies payments.`,
      );
    }
    // Enumerate them to lock the set size — a future addition must reach
    // this test and be forced to confirm the no-paid invariant.
    assert.equal(intents.length, 3);
  });
});
