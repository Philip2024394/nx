// NEX Work Order — entity types.
//
// Mirrors the 10 tables authored in migrations/0020_work_orders.sql.
// Snapshot fields are immutable (DB trigger enforces); tip intents never
// include a 'paid' value — this is a permanent NEX invariant and is enforced
// at the DB CHECK, the record_tip_intent RPC, and here at the type layer.

export type WorkOrderStatus =
  | "in_progress"
  | "overdue_awaiting_response"
  | "submitted_for_review"
  | "changes_requested"
  | "completed_on_time"
  | "completed_late"
  | "cancelled_by_customer"
  | "cancelled_by_creator"
  | "cancelled_mutual"
  | "failed_review";

export const WORK_ORDER_TERMINAL_STATUSES: readonly WorkOrderStatus[] = [
  "completed_on_time",
  "completed_late",
  "cancelled_by_customer",
  "cancelled_by_creator",
  "cancelled_mutual",
  "failed_review",
] as const;

export type WorkOrderSubmissionType = "initial" | "resubmission";

export type WorkOrderCustomerAction = "accepted" | "changes_requested";

export type WorkOrderAmendmentKind = "scope" | "deadline" | "both";
export type WorkOrderAmendmentStatus =
  | "pending"
  | "accepted"
  | "rejected"
  | "withdrawn";

export type WorkOrderTimelineEventType =
  | "work_order_created"
  | "customer_confirmed_scope"
  | "creator_confirmed_scope"
  | "amendment_proposed"
  | "amendment_accepted"
  | "amendment_rejected"
  | "amendment_withdrawn"
  | "deadline_changed"
  | "creator_posted_update"
  | "evidence_uploaded"
  | "comment_posted"
  | "reply_posted"
  | "deadline_passed"
  | "final_work_submitted"
  | "submission_accepted"
  | "changes_requested"
  | "submission_resubmitted"
  | "work_order_completed"
  | "cancelled"
  | "failure_recorded"
  | "appeal_outcome_recorded"
  | "tip_intent_recorded";

export type WorkOrderOutcome =
  | "completed_on_time"
  | "completed_late"
  | "cancelled_by_customer"
  | "cancelled_by_creator"
  | "cancelled_mutual"
  | "failed_to_complete_reason_unknown"
  | "failed_customer_prevented"
  | "failed_technical"
  | "other_documented";

/**
 * NEX does not process, custody, or verify Hire-related payments including
 * tips. The only intents permitted are user-reported — there is no 'paid'
 * value and there must never be one.
 */
export type WorkOrderTipIntent =
  | "customer_reported_tipped_externally"
  | "customer_declined"
  | "customer_selected_option_no_followup";

export interface WorkOrderSnapshot {
  readonly scopeDescription: string;
  readonly deliverables: unknown;
  readonly priceMinor: number;
  readonly currency: string;
  readonly milestones: unknown | null;
}

export interface WorkOrder {
  readonly id: string;
  /**
   * Public-facing project code in the format NX-XXXX-XXXX (see
   * migrations/0020 and the alphabet constant in activate_work_order).
   * Formerly `reference` (`WO-NX-######`); renamed per owner spec.
   */
  readonly projectCode: string;
  readonly hireEnquiryId: string;
  readonly conversationId: string;
  readonly customerUserId: string;
  readonly creatorUserId: string;
  readonly snapshot: WorkOrderSnapshot;
  deadlineAt: string;
  readonly deadlineOriginal: string;
  readonly creatorConfirmedAt: string;
  readonly customerConfirmedAt: string;
  status: WorkOrderStatus;
  finalSubmissionId: string | null;
  readonly createdAt: string;
  updatedAt: string;
  readonly clientRequestId: string;
}

export interface WorkOrderUpdate {
  readonly id: string;
  readonly workOrderId: string;
  readonly authorUserId: string;
  description: string;
  readonly isFinalSubmissionMarker: boolean;
  readonly createdAt: string;
  softDeletedAt: string | null;
  readonly clientRequestId: string;
}

export interface WorkOrderEvidence {
  readonly id: string;
  readonly workOrderUpdateId: string;
  readonly storageBucket: string;
  readonly storagePath: string;
  readonly fileName: string;
  readonly contentType: string;
  readonly sizeBytes: number;
  readonly sha256: string | null;
  readonly uploadedAt: string;
  softDeletedAt: string | null;
}

export interface WorkOrderComment {
  readonly id: string;
  readonly workOrderUpdateId: string;
  readonly parentCommentId: string | null;
  readonly authorUserId: string;
  body: string;
  readonly createdAt: string;
  softDeletedAt: string | null;
  readonly clientRequestId: string;
}

export interface WorkOrderSubmission {
  readonly id: string;
  readonly workOrderId: string;
  readonly submissionUpdateId: string;
  readonly description: string;
  readonly submittedAt: string;
  readonly submissionType: WorkOrderSubmissionType;
  /** Server-authoritative. Never trust client clocks. */
  readonly serverOnTimeFlag: boolean;
  customerAction: WorkOrderCustomerAction | null;
  customerActionAt: string | null;
  customerFeedback: string | null;
  softDeletedAt: string | null;
}

export interface WorkOrderAmendment {
  readonly id: string;
  readonly workOrderId: string;
  readonly proposerUserId: string;
  readonly kind: WorkOrderAmendmentKind;
  readonly proposedDeadline: string | null;
  readonly proposedScopeDescription: string | null;
  readonly proposedDeliverables: unknown | null;
  readonly proposedPriceMinor: number | null;
  readonly proposedCurrency: string | null;
  status: WorkOrderAmendmentStatus;
  respondedUserId: string | null;
  respondedAt: string | null;
  readonly createdAt: string;
}

export interface WorkOrderDeadlineHistoryEntry {
  readonly id: string;
  readonly workOrderId: string;
  readonly fromDeadline: string;
  readonly toDeadline: string;
  readonly amendmentId: string;
  readonly changedAt: string;
}

export interface WorkOrderTimelineEvent {
  readonly id: string;
  readonly workOrderId: string;
  readonly eventType: WorkOrderTimelineEventType;
  readonly actorUserId: string | null;
  readonly relatedUpdateId: string | null;
  readonly relatedCommentId: string | null;
  readonly relatedSubmissionId: string | null;
  readonly relatedAmendmentId: string | null;
  readonly relatedEvidenceId: string | null;
  readonly payload: Record<string, unknown> | null;
  readonly createdAt: string;
}

export interface WorkOrderOutcomeRecord {
  readonly workOrderId: string;
  readonly outcome: WorkOrderOutcome;
  readonly outcomeNotes: string | null;
  readonly reviewerUserId: string | null;
  readonly decidedAt: string;
}

export interface WorkOrderTip {
  readonly id: string;
  readonly workOrderId: string;
  readonly customerUserId: string;
  readonly creatorUserId: string;
  readonly intent: WorkOrderTipIntent;
  readonly amountDeclaredMinor: number | null;
  readonly amountCurrency: string | null;
  readonly createdAt: string;
}

/**
 * Compile-time guard that WorkOrderTipIntent can never include 'paid'.
 * If a future edit accidentally adds "paid" (or any variant containing
 * 'paid') to the union, this assignment stops type-checking.
 *
 * NEX never custodies, processes, or verifies Hire-related payments.
 */
type _NoPaidInTipIntent = Extract<WorkOrderTipIntent, `${string}paid${string}`> extends never
  ? true
  : never;
// eslint-disable-next-line no-unused-vars
const _assertNoPaidInTipIntent: _NoPaidInTipIntent = true;
