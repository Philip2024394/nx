/**
 * GET /api/hire/enquiries/:id
 *
 * Stage E · P2 (2026-12-26) — participant-gated read of a Hire enquiry's
 * complete server-authoritative scope. The owner's bottom line: a creator
 * must be able to inspect the FULL immutable snapshot BEFORE accepting,
 * and both parties must see the same record afterwards.
 *
 * Who may read:
 *   • The enquiry's customer_user_id, OR
 *   • The enquiry's creator_user_id.
 *   Anyone else — including other claimed users — gets 403 not_participant.
 *   Unauthenticated / unclaimed / transient sessions get 401 via the
 *   requireClaimedHireActor gate.
 *
 * What the body carries:
 *   • Core metadata (id, status, timestamps, participant ids).
 *   • Customer-asserted scope snapshot (customer_* columns from 0028).
 *     These are DB-immutable after INSERT — the trigger in 0028 raises
 *     P0001 on any UPDATE to any customer_* column, so what the creator
 *     sees here is what the customer typed at submission time.
 *   • Product / variant snapshot (service_title_snapshot etc. from 0015).
 *   • Display names for both parties (safe metadata only; no email).
 *
 * This route is BUILT + WIRED but will return 503 {supabase_not_bound}
 * until migrations 0015–0030 are applied by the owner per § 8.d.
 */
import { NextResponse } from "next/server";
import { checkSameOrigin } from "@/lib/security/same-origin";
import { readHireEnquiryForActor } from "@/lib/hire/rpc";
import {
  requireClaimedHireActor,
  respondHireActorFailure,
} from "@/lib/hire/session-identity";

// Helpers (UUID gate + error-code → HTTP status mapper) moved to
// ./_errors.ts so route.ts stays within Next.js App-Router's "export
// only route handlers" contract. Behaviour is byte-identical.
import { READ_ENQUIRY_UUID_RE, mapReadErrorToStatus } from "./_errors";

export async function GET(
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
  if (!id || !READ_ENQUIRY_UUID_RE.test(id)) {
    return NextResponse.json(
      { error: "invalid_enquiry_id" },
      { status: 400 },
    );
  }

  // A read of the enquiry is still a participant-only action: the body
  // reveals the customer's agreed price + deadline + identity, so a
  // bare HMAC guest cannot view it. Only claimed accounts pass.
  const actor = await requireClaimedHireActor();
  if (!actor.ok) {
    return respondHireActorFailure(actor);
  }

  const outcome = await readHireEnquiryForActor({
    hireEnquiryId: id,
    actorUserId: actor.visitor.id,
  });

  if (!outcome.ok) {
    return NextResponse.json(
      { error: outcome.code, message: outcome.message },
      { status: mapReadErrorToStatus(outcome.code) },
    );
  }

  if (outcome.result === null) {
    return NextResponse.json(
      { error: "hire_enquiry_not_found" },
      { status: 404 },
    );
  }

  return NextResponse.json({ enquiry: outcome.result });
}
