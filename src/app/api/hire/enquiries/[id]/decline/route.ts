/**
 * POST /api/hire/enquiries/:id/decline
 *
 * Creator-side pre-activation cancel of a hire_enquiries row still in
 * `open` status. Delegates to decline_hire_enquiry() (migrations/0025).
 *
 * Auth posture: uses the existing getOrCreateVisitor() HMAC session —
 * NO new auth mechanism. The DB RPC verifies that the resolved NexUser
 * is the creator on the enquiry; a mismatch surfaces as
 * `only_creator_may_decline` (HTTP 400).
 *
 * This route is BUILT + WIRED but will return 503 {supabase_not_bound}
 * until migrations 0015–0027 are applied by the owner per § 8.d.
 */
import { NextResponse } from "next/server";
import { z } from "zod";
import { checkSameOrigin } from "@/lib/security/same-origin";
import { declineHireEnquiry } from "@/lib/hire/rpc";
import {
  requireClaimedHireActor,
  respondHireActorFailure,
} from "@/lib/hire/session-identity";

const Body = z.object({
  reason: z.string().max(2000).nullable().optional(),
});

// UUID shape gate — same posture as the accept route (Stage D consistency).
const DECLINE_ENQUIRY_UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json(
      { error: "forbidden_origin", reason: origin.reason },
      { status: 403 },
    );
  }
  const { id } = await context.params;
  if (!id || !DECLINE_ENQUIRY_UUID_RE.test(id)) {
    return NextResponse.json({ error: "invalid_enquiry_id" }, { status: 400 });
  }

  let json: unknown = {};
  try {
    json = await req.json();
  } catch {
    // Body is optional for this endpoint; ignore parse errors.
  }
  const parsed = Body.safeParse(json);
  const reason =
    parsed.success && parsed.data.reason !== undefined
      ? parsed.data.reason
      : null;

  // Stage D · Priority 1 — creator decline requires a CLAIMED account.
  // Same posture as accept; the RPC additionally enforces that the
  // caller is the enquiry's creator (`only_creator_may_decline`).
  const actor = await requireClaimedHireActor();
  if (!actor.ok) {
    return respondHireActorFailure(actor);
  }

  const outcome = await declineHireEnquiry({
    hireEnquiryId: id,
    creatorUserId: actor.visitor.id,
    reason,
  });
  if (!outcome.ok) {
    const status = outcome.code === "supabase_not_bound" ? 503 : 400;
    return NextResponse.json(
      { error: outcome.code, message: outcome.message },
      { status },
    );
  }
  return NextResponse.json({
    enquiryId: outcome.result.enquiryId,
    status: outcome.result.status,
    isNew: outcome.result.isNew,
  });
}
