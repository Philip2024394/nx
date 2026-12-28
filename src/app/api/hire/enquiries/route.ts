/**
 * POST /api/hire/enquiries — create a Hire enquiry.
 *
 * Status: route stub. The Supabase project is not yet bound by this
 * workstream; the underlying RPC will respond with 503-equivalent until
 * owner approval clears the canonical binding. This route is wired so that
 * when the gate clears, no further client changes are required.
 *
 * Auth: HMAC cookie session (`nex_sid`), same as the rest of NEX. The
 * customer user id is resolved from the session, NEVER trusted from the body.
 */
import { NextResponse } from "next/server";
import { z } from "zod";
import { checkSameOrigin } from "@/lib/security/same-origin";
import { createHireEnquiry } from "@/lib/hire/create-enquiry";
import {
  requireClaimedHireActor,
  respondHireActorFailure,
  rejectSelfPair,
} from "@/lib/hire/session-identity";
import { mapCreateErrorToStatus } from "@/lib/hire/http-contract";

// NOTE: `mapCreateErrorToStatus` is intentionally NOT re-exported here.
// Next.js 15 App Router rejects arbitrary module-scope exports from a
// `route.ts` file (only the HTTP-method handlers are allowed). The unit
// test imports the mapper directly from `@/lib/hire/http-contract`.

/**
 * Milestone shape — kept deliberately minimal. Owner-sealed rule
 * (2026-12-26): the milestone list is a customer intent, not a billed
 * schedule. NX never processes payment against a milestone.
 */
const MilestoneSchema = z.object({
  label: z.string().min(1).max(200),
  dueAtISO: z.string().datetime().nullable().optional(),
  note: z.string().max(1000).nullable().optional(),
});

/**
 * Deliverables shape. Free-form strings so creators can agree to
 * anything — the DB stores jsonb opaquely.
 */
const DeliverableSchema = z.object({
  label: z.string().min(1).max(200),
  note: z.string().max(1000).nullable().optional(),
});

const Body = z.object({
  creatorUserId: z.string().min(1),
  productId: z.string().min(1),
  variantId: z.string().min(1).nullable(),
  clientRequestId: z.string().min(1).max(200),
  firstMessageBody: z.string().min(1).max(4000),
  // Stage D · Priority 2 — the customer MUST supply an agreed scope
  // snapshot. These six fields are immutable after INSERT (DB trigger,
  // migration 0028) and are consumed verbatim by accept_hire_enquiry()
  // when the creator activates the project.
  scope: z.object({
    description: z.string().min(1).max(10_000),
    deliverables: z.array(DeliverableSchema).max(30).nullable().optional(),
    priceMinor: z.number().int().nonnegative(),
    // ISO 4217 — three letters, uppercased server-side.
    currency: z
      .string()
      .length(3)
      .regex(/^[A-Za-z]{3}$/, "currency_must_be_iso4217"),
    deadlineAtISO: z.string().datetime(),
    milestones: z.array(MilestoneSchema).max(20).nullable().optional(),
  }),
});

export async function POST(req: Request): Promise<Response> {
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json(
      { error: "forbidden_origin", reason: origin.reason },
      { status: 403 },
    );
  }

  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const parsed = Body.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid_body", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  // Stage D · Priority 1 — only CLAIMED accounts may send a Hire enquiry.
  // Guests may still browse creators and receive quotes, but transacting
  // Hire requires an owned identity. This is the application-layer gate;
  // the RPC still enforces `self_enquiry_forbidden` in plpgsql as
  // defence-in-depth.
  const actor = await requireClaimedHireActor();
  if (!actor.ok) {
    return respondHireActorFailure(actor);
  }
  const customerUserId = actor.visitor.id;

  // Reject same-party before touching Supabase — the RPC also raises this
  // but the early exit removes a round-trip.
  const selfFail = rejectSelfPair(customerUserId, parsed.data.creatorUserId);
  if (selfFail) return respondHireActorFailure(selfFail);

  // Stage D · Priority 2 — enforce deadline-is-future at the route edge.
  // The RPC also enforces this (P0007) but catching it here lets the
  // client see a crisp validation error without a Supabase round-trip.
  const deadline = Date.parse(parsed.data.scope.deadlineAtISO);
  if (!Number.isFinite(deadline) || deadline <= Date.now()) {
    return NextResponse.json(
      {
        error: "deadline_must_be_future",
        message: "Project deadline must be a future date/time.",
      },
      { status: 400 },
    );
  }

  const outcome = await createHireEnquiry({
    customerUserId,
    creatorUserId: parsed.data.creatorUserId,
    productId: parsed.data.productId,
    variantId: parsed.data.variantId,
    clientRequestId: parsed.data.clientRequestId,
    firstMessageBody: parsed.data.firstMessageBody,
    scope: {
      scopeDescription: parsed.data.scope.description,
      deliverables: parsed.data.scope.deliverables ?? null,
      priceMinor: parsed.data.scope.priceMinor,
      currency: parsed.data.scope.currency.toUpperCase(),
      deadlineAtISO: parsed.data.scope.deadlineAtISO,
      milestones: parsed.data.scope.milestones ?? null,
    },
  });

  if (!outcome.ok) {
    const status = mapCreateErrorToStatus(outcome.code);
    return NextResponse.json(
      { error: outcome.code, message: outcome.message },
      { status },
    );
  }

  return NextResponse.json(
    {
      enquiryId: outcome.result.enquiryId,
      conversationId: outcome.result.conversationId,
      openerMessageId: outcome.result.openerMessageId,
      isNew: outcome.result.isNew,
    },
    { status: outcome.result.isNew ? 201 : 200 },
  );
}
