/**
 * NEX Hire — server-side RPC wrappers for the project-request workflow.
 *
 * Every function in this file maps 1:1 onto a plpgsql security-definer RPC
 * authored in migrations/0021, 0025, 0027. When the canonical Supabase
 * project is not bound, each wrapper returns a structured
 * `supabase_not_bound` outcome rather than pretending success. API routes
 * surface that as an honest HTTP 503 — the operational Hire system is
 * built but not wired until the owner authorises migrations 0020–0027
 * per § 8.d of CLAUDE.md.
 *
 * Mirrors the shape of src/lib/work-orders/rpc.ts.
 */
import "server-only";
import { adminOrNull } from "@/lib/server/supabase-admin";
import {
  hireLocalFallbackEnabled,
  readHireEnquiryForActorLocal,
} from "./create-enquiry-local";

export type RpcOutcome<T> =
  | { ok: true; result: T }
  | { ok: false; code: string; message: string };

type AdminClient = NonNullable<ReturnType<typeof adminOrNull>>;

function notBound<T>(): RpcOutcome<T> {
  return {
    ok: false,
    code: "supabase_not_bound",
    message:
      "Hire migrations 0020–0027 are AUTHORED but not applied per § 8.d. Owner approval pending before this route can write.",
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
    return {
      ok: false,
      code: "rpc_empty_response",
      message: "RPC returned no row.",
    };
  }
  return { ok: true, result: mapRow(row as Record<string, unknown>) };
}

// ────────────────────────────────────────────────────────────────────────────
// decline_hire_enquiry (migrations/0025)
// ────────────────────────────────────────────────────────────────────────────

export interface DeclineHireEnquiryResult {
  enquiryId: string;
  status: string;
  isNew: boolean;
}

export function declineHireEnquiry(input: {
  hireEnquiryId: string;
  creatorUserId: string;
  reason: string | null;
}): Promise<RpcOutcome<DeclineHireEnquiryResult>> {
  return call(
    (c) =>
      c.rpc("decline_hire_enquiry", {
        p_hire_enquiry_id: input.hireEnquiryId,
        p_creator_user_id: input.creatorUserId,
        p_reason: input.reason,
      }),
    (row) => ({
      enquiryId: toText(row.enquiry_id),
      status: toText(row.status),
      isNew: Boolean(row.is_new),
    }),
  );
}

// ────────────────────────────────────────────────────────────────────────────
// accept_hire_enquiry (migrations/0029) — creator-only activation
// ────────────────────────────────────────────────────────────────────────────

export interface AcceptHireEnquiryResult {
  workOrderId: string;
  projectCode: string;
  acceptedAtISO: string;
}

export function acceptHireEnquiry(input: {
  hireEnquiryId: string;
  creatorUserId: string;
  clientRequestId: string;
}): Promise<RpcOutcome<AcceptHireEnquiryResult>> {
  return call(
    (c) =>
      c.rpc("accept_hire_enquiry", {
        p_hire_enquiry_id: input.hireEnquiryId,
        p_creator_user_id: input.creatorUserId,
        p_client_request_id: input.clientRequestId,
      }),
    (row) => ({
      workOrderId: toText(row.work_order_id),
      projectCode: toText(row.project_code),
      acceptedAtISO: toText(row.accepted_at),
    }),
  );
}

// ────────────────────────────────────────────────────────────────────────────
// submit_hire_project_review (migrations/0027)
// ────────────────────────────────────────────────────────────────────────────

export interface SubmitHireProjectReviewResult {
  id: string;
  workOrderId: string;
  customerUserId: string;
  rating: number;
  body: string;
  authorDisplayName: string | null;
  createdAtISO: string;
}

export function submitHireProjectReview(input: {
  projectCode: string;
  customerUserId: string;
  rating: 1 | 2 | 3 | 4 | 5;
  body: string;
  authorDisplayName: string | null;
}): Promise<RpcOutcome<SubmitHireProjectReviewResult>> {
  return call(
    (c) =>
      c.rpc("submit_hire_project_review", {
        p_project_code: input.projectCode,
        p_customer_user_id: input.customerUserId,
        p_rating: input.rating,
        p_body: input.body,
        p_author_display_name: input.authorDisplayName,
      }),
    (row) => ({
      id: toText(row.id),
      workOrderId: toText(row.work_order_id),
      customerUserId: toText(row.customer_user_id),
      rating: Number(row.rating),
      body: toText(row.body),
      authorDisplayName:
        row.author_display_name == null ? null : toText(row.author_display_name),
      createdAtISO: toText(row.created_at),
    }),
  );
}

// ────────────────────────────────────────────────────────────────────────────
// Participant read — hire_enquiry by id, gated to the two participants.
// Direct admin read (not an RPC). Stage E · P2 — creators must inspect the
// complete server-authoritative scope BEFORE accepting, and customers must
// be able to see the same immutable snapshot after submission.
//
// Access rule: the calling user id MUST equal either customer_user_id or
// creator_user_id on the row. Anyone else gets `not_participant`. There is
// no "org admin can read any enquiry" bypass here.
// ────────────────────────────────────────────────────────────────────────────

export interface HireEnquiryScope {
  // ----- core enquiry metadata -----
  id: string;
  status: string;
  createdAtISO: string;
  updatedAtISO: string;
  customerUserId: string;
  creatorUserId: string;
  productId: string;
  variantId: string | null;
  conversationId: string;
  openerMessageId: string;
  // ----- customer-asserted scope snapshot (0028 columns) -----
  // These are DB-immutable after INSERT (0028 trigger raises P0001 on
  // UPDATE). They are the authoritative agreement surface.
  customerScopeDescription: string | null;
  customerDeliverables: unknown; // jsonb — unknown shape by design
  customerPriceMinor: number | null;
  customerCurrency: string | null;
  customerDeadlineAtISO: string | null;
  customerMilestones: unknown; // jsonb — unknown shape by design
  // ----- product snapshots (0015 columns) -----
  serviceTitleSnapshot: string | null;
  serviceDescriptionSnapshot: string | null;
  variantLabelSnapshot: string | null;
  variantDescriptionSnapshot: string | null;
  indicativePriceMinorSnapshot: number | null;
  indicativePriceCurrencySnapshot: string | null;
  indicativeTurnaroundSnapshot: string | null;
  productKindSnapshot: string | null;
  // ----- identity enrichment (safe fields only) -----
  customerDisplayName: string | null;
  creatorDisplayName: string | null;
}

const HIRE_ENQUIRY_SELECT =
  "id, status, created_at, updated_at, customer_user_id, creator_user_id, " +
  "product_id, variant_id, conversation_id, opener_message_id, " +
  "customer_scope_description, customer_deliverables, customer_price_minor, " +
  "customer_currency, customer_deadline_at, customer_milestones, " +
  "service_title_snapshot, service_description_snapshot, " +
  "variant_label_snapshot, variant_description_snapshot, " +
  "indicative_price_minor_snapshot, indicative_price_currency_snapshot, " +
  "indicative_turnaround_snapshot, product_kind_snapshot";

function toNullableNumber(v: unknown): number | null {
  if (v == null) return null;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

function toNullableText(v: unknown): string | null {
  return v == null ? null : toText(v);
}

/**
 * Participant-gated read. Returns `null` result for a row that does
 * not exist (so callers can map that to 404). Returns `not_participant`
 * for a row that exists but the actor is neither party (mapped to 403
 * at the route layer).
 */
export async function readHireEnquiryForActor(input: {
  hireEnquiryId: string;
  actorUserId: string;
}): Promise<RpcOutcome<HireEnquiryScope | null>> {
  // Launch-day dev/test crutch mirrors the create path. Flag OFF in
  // production means this never runs and the Supabase read below is
  // authoritative.
  if (hireLocalFallbackEnabled()) {
    const r = await readHireEnquiryForActorLocal(input);
    if (!r.ok) return r;
    return { ok: true, result: r.result };
  }

  const client = adminOrNull();
  if (!client) return notBound<HireEnquiryScope | null>();

  const { data, error } = await client
    .from("hire_enquiries")
    .select(HIRE_ENQUIRY_SELECT)
    .eq("id", input.hireEnquiryId)
    .maybeSingle();

  if (error) {
    // Graceful degradation — if the hire schema has not been applied
    // yet (Postgres SQLSTATE 42P01 undefined_table, PostgREST PGRST205
    // / PGRST202, or the Supabase schema-cache "Could not find the
    // table" / "Could not find the function" string), fall back to
    // the local JSON store. Parity with src/lib/hire/create-enquiry.ts
    // and src/lib/chat/transactional.ts. Any OTHER error surfaces.
    const errMsg = String(error.message ?? "");
    const errCode = String((error as { code?: string }).code ?? "");
    const isUndefinedSchema =
      errCode === "42P01" ||
      errCode === "42883" ||
      errCode === "PGRST202" ||
      errCode === "PGRST205" ||
      /Could not find the (table|function)|schema cache|undefined_(table|function)/i.test(errMsg);
    if (isUndefinedSchema) {
      // eslint-disable-next-line no-console
      console.warn('[hire/rpc] hire_enquiries table missing — falling back to JSON store for read. Apply migrations 0015/0028.');
      const r = await readHireEnquiryForActorLocal(input);
      if (!r.ok) return r;
      return { ok: true, result: r.result };
    }
    return { ok: false, code: errMsg, message: errMsg };
  }
  if (!data) return { ok: true, result: null };

  // `data` has been narrowed past the `error` branch and the null check,
  // but supabase-js still widens its static type with the error variant
  // (`GenericStringError & String`), which does not overlap with a plain
  // row shape. Route via `unknown` — the TS2352 remediation path the
  // compiler itself suggests — rather than suppressing the diagnostic.
  const row = data as unknown as Record<string, unknown>;
  const customerUserId = toText(row.customer_user_id);
  const creatorUserId = toText(row.creator_user_id);

  if (
    input.actorUserId !== customerUserId &&
    input.actorUserId !== creatorUserId
  ) {
    return {
      ok: false,
      code: "not_participant",
      message:
        "Only the enquiry's customer or creator may read this enquiry.",
    };
  }

  // Enrich display names for both parties (non-fatal if lookup fails).
  const usersRes = await client
    .from("users")
    .select("id, display_name")
    .in("id", [customerUserId, creatorUserId].filter((v) => v.length > 0));

  const usersRows =
    usersRes && !usersRes.error && Array.isArray(usersRes.data)
      ? (usersRes.data as Array<Record<string, unknown>>)
      : [];
  const nameById = new Map<string, string>();
  for (const u of usersRows) {
    const uid = toText(u.id);
    const name = u.display_name == null ? "" : toText(u.display_name);
    if (uid) nameById.set(uid, name);
  }

  return {
    ok: true,
    result: {
      id: toText(row.id),
      status: toText(row.status),
      createdAtISO: toText(row.created_at),
      updatedAtISO: toText(row.updated_at),
      customerUserId,
      creatorUserId,
      productId: toText(row.product_id),
      variantId: row.variant_id == null ? null : toText(row.variant_id),
      conversationId: toText(row.conversation_id),
      openerMessageId: toText(row.opener_message_id),
      customerScopeDescription: toNullableText(row.customer_scope_description),
      customerDeliverables: row.customer_deliverables ?? null,
      customerPriceMinor: toNullableNumber(row.customer_price_minor),
      customerCurrency: toNullableText(row.customer_currency),
      customerDeadlineAtISO: toNullableText(row.customer_deadline_at),
      customerMilestones: row.customer_milestones ?? null,
      serviceTitleSnapshot: toNullableText(row.service_title_snapshot),
      serviceDescriptionSnapshot: toNullableText(row.service_description_snapshot),
      variantLabelSnapshot: toNullableText(row.variant_label_snapshot),
      variantDescriptionSnapshot: toNullableText(row.variant_description_snapshot),
      indicativePriceMinorSnapshot: toNullableNumber(
        row.indicative_price_minor_snapshot,
      ),
      indicativePriceCurrencySnapshot: toNullableText(
        row.indicative_price_currency_snapshot,
      ),
      indicativeTurnaroundSnapshot: toNullableText(
        row.indicative_turnaround_snapshot,
      ),
      productKindSnapshot: toNullableText(row.product_kind_snapshot),
      customerDisplayName: nameById.get(customerUserId) ?? null,
      creatorDisplayName: nameById.get(creatorUserId) ?? null,
    },
  };
}

// ────────────────────────────────────────────────────────────────────────────
// Admin lookup — work_order by project_code (direct admin read, not an RPC).
// ────────────────────────────────────────────────────────────────────────────

export interface AdminProjectLookupResult {
  projectCode: string;
  workOrderId: string;
  conversationId: string;
  hireEnquiryId: string;
  customerUserId: string;
  creatorUserId: string;
  status: string;
  deadlineAtISO: string;
  createdAtISO: string;
  // Enrichment — metadata only. No message bodies, no conversation
  // content. These three fields are safe to surface to HQ admins because
  // they derive from immutable snapshot columns (service_title_snapshot,
  // variant_label_snapshot) and the users display_name that each
  // party has already consented to show on the public profile.
  serviceTitleSnapshot: string | null;
  variantLabelSnapshot: string | null;
  customerDisplayName: string | null;
  creatorDisplayName: string | null;
}

export async function adminLookupProjectByCode(
  code: string,
): Promise<RpcOutcome<AdminProjectLookupResult | null>> {
  const client = adminOrNull();
  if (!client) return notBound<AdminProjectLookupResult | null>();

  const { data, error } = await client
    .from("work_orders")
    .select(
      "id, project_code, conversation_id, hire_enquiry_id, customer_user_id, creator_user_id, status, deadline_at, created_at",
    )
    .eq("project_code", code)
    .maybeSingle();

  if (error) {
    return { ok: false, code: error.message, message: error.message };
  }
  if (!data) return { ok: true, result: null };

  const customerUserId = toText(data.customer_user_id);
  const creatorUserId = toText(data.creator_user_id);
  const hireEnquiryId = toText(data.hire_enquiry_id);

  // Enrichment lookups run in parallel. Any lookup failure degrades
  // gracefully to null — the core work_order is already authoritative.
  // We deliberately do NOT fetch anything from the conversation /
  // messages tables; HQ admin never sees message bodies here.
  const [enqRes, usersRes] = await Promise.all([
    hireEnquiryId
      ? client
          .from("hire_enquiries")
          .select("service_title_snapshot, variant_label_snapshot")
          .eq("id", hireEnquiryId)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null } as const),
    client
      .from("users")
      .select("id, display_name")
      .in("id", [customerUserId, creatorUserId].filter((v) => v.length > 0)),
  ]);

  const enqRow =
    enqRes && !("error" in enqRes && enqRes.error)
      ? ((enqRes as { data: Record<string, unknown> | null }).data ?? null)
      : null;

  const usersRows =
    usersRes && !usersRes.error && Array.isArray(usersRes.data)
      ? (usersRes.data as Array<Record<string, unknown>>)
      : [];

  const userDisplayById = new Map<string, string>();
  for (const u of usersRows) {
    const uid = toText(u.id);
    const name = u.display_name == null ? "" : toText(u.display_name);
    if (uid) userDisplayById.set(uid, name);
  }

  return {
    ok: true,
    result: {
      projectCode: toText(data.project_code),
      workOrderId: toText(data.id),
      conversationId: toText(data.conversation_id),
      hireEnquiryId,
      customerUserId,
      creatorUserId,
      status: toText(data.status),
      deadlineAtISO: toText(data.deadline_at),
      createdAtISO: toText(data.created_at),
      serviceTitleSnapshot:
        enqRow && enqRow.service_title_snapshot != null
          ? toText(enqRow.service_title_snapshot)
          : null,
      variantLabelSnapshot:
        enqRow && enqRow.variant_label_snapshot != null
          ? toText(enqRow.variant_label_snapshot)
          : null,
      customerDisplayName: userDisplayById.get(customerUserId) ?? null,
      creatorDisplayName: userDisplayById.get(creatorUserId) ?? null,
    },
  };
}
