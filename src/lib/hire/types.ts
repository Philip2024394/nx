// NEX Creator Hire — entity types.
//
// These types mirror the hire_enquiries table authored in migrations/0015.
// Snapshot fields are IMMUTABLE after creation — the DB trigger
// hire_enquiries_block_snapshot_updates (0015) enforces this; the type system
// marks the fields `readonly` to catch accidental client mutations.
//
// Nothing in this file hits the database. Resolver and API code that use
// these types will land alongside the HireEnquiry RPC wrapper in a later
// step of the execution sequence.

export type HireEnquiryStatus =
  | "open"
  | "agreed_in_chat"
  | "customer_withdrawn"
  | "creator_declined"
  | "abandoned";

export type HireEnquiryTerminalStatus = Exclude<
  HireEnquiryStatus,
  "open" | "agreed_in_chat"
>;

export const HIRE_ENQUIRY_OPEN_STATUSES: readonly HireEnquiryStatus[] = [
  "open",
  "agreed_in_chat",
] as const;

/**
 * Immutable server-authoritative snapshot captured at enquiry creation time.
 * These fields MUST NOT be mutated by the client; the DB trigger rejects
 * attempts to change them after insert.
 */
export interface HireEnquirySnapshot {
  readonly serviceTitle: string;
  readonly serviceDescription: string | null;
  readonly variantLabel: string | null;
  readonly variantDescription: string | null;
  readonly indicativePriceMinor: number;
  readonly indicativePriceCurrency: string;
  readonly indicativeTurnaround: string | null;
  readonly productKind: "creator_service";
}

export interface HireEnquiry {
  readonly id: string;
  readonly customerUserId: string;
  readonly creatorUserId: string;
  readonly productId: string;
  readonly variantId: string | null;
  readonly conversationId: string;
  readonly openerMessageId: string;
  readonly snapshot: HireEnquirySnapshot;
  status: HireEnquiryStatus;
  readonly createdAt: string;
  updatedAt: string;
  readonly clientRequestId: string;
}

export interface CreateHireEnquiryInput {
  customerUserId: string;
  creatorUserId: string;
  productId: string;
  variantId: string | null;
  clientRequestId: string;
  firstMessageBody: string;
}

export interface CreateHireEnquiryResult {
  enquiryId: string;
  conversationId: string;
  openerMessageId: string;
  isNew: boolean;
}

// Error codes raised by create_hire_enquiry() — kept in sync with
// migrations/0016_rpc_create_hire_enquiry.sql.
export const HIRE_ENQUIRY_ERROR_CODES = {
  SELF_ENQUIRY_FORBIDDEN: "self_enquiry_forbidden",
  PRODUCT_NOT_FOUND: "product_not_found",
  PRODUCT_NOT_A_CREATOR_SERVICE: "product_not_a_creator_service",
  PRODUCT_SOFT_DELETED: "product_soft_deleted",
  VARIANT_NOT_FOUND: "variant_not_found",
  VARIANT_SOFT_DELETED: "variant_soft_deleted",
} as const;

export type HireEnquiryErrorCode =
  (typeof HIRE_ENQUIRY_ERROR_CODES)[keyof typeof HIRE_ENQUIRY_ERROR_CODES];
