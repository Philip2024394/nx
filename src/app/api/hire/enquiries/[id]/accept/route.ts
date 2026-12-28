/**
 * POST /api/hire/enquiries/:id/accept
 *
 * Creator-side acceptance of a Hire project request. Delegates to
 * accept_hire_enquiry() (migrations/0029), which in turn calls
 * activate_work_order() (migrations/0021) under the enquiry's own
 * immutable scope snapshot (migrations/0028 columns).
 *
 * Owner-sealed rules:
 *   • The route NEVER accepts scope / price / deadline fields from the
 *     browser. The server reads them from the enquiry's customer_*
 *     snapshot. Only `clientRequestId` is accepted from the client and
 *     is used purely as an idempotency key.
 *   • Ownership is enforced by the RPC: only the enquiry's creator may
 *     accept; anyone else surfaces as `only_creator_may_accept`.
 *   • The RPC is idempotent on
 *     (customer_user_id, client_request_id, hire_enquiry_id); retrying
 *     the same (id, clientRequestId) returns the originally-minted
 *     work_order unchanged.
 *   • Error codes raised by the RPC are stable public API; they map
 *     1:1 to HTTP response error strings here.
 *
 * Auth posture: HMAC cookie visitor (`nex_sid`) via getOrCreateVisitor(),
 * identical to the decline route. Same-origin checked.
 *
 * This route is BUILT + WIRED but will return 503 {supabase_not_bound}
 * until migrations 0015–0029 are applied by the owner per § 8.d.
 */
import { NextResponse } from "next/server";
import { z } from "zod";
import { checkSameOrigin } from "@/lib/security/same-origin";
import { acceptHireEnquiry } from "@/lib/hire/rpc";
import {
  requireClaimedHireActor,
  respondHireActorFailure,
} from "@/lib/hire/session-identity";

const Body = z.object({
  clientRequestId: z.string().min(1).max(200),
});

// Route helpers (UUID gate + error-code → HTTP status mapper) live in
// ./_errors.ts so route.ts stays within Next.js App-Router's "export
// only route handlers" contract. Both symbols are re-exported here is
// NOT permitted by Next type-check — the test imports the helpers from
// ./_errors directly.
import { ACCEPT_ENQUIRY_UUID_RE, mapRpcErrorToStatus } from "./_errors";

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
  if (!id || !ACCEPT_ENQUIRY_UUID_RE.test(id)) {
    return NextResponse.json(
      { error: "invalid_enquiry_id" },
      { status: 400 },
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

  // Stage D · Priority 1 — creator acceptance requires a CLAIMED account.
  // A bare HMAC-cookie guest cannot accept Hire work. The RPC additionally
  // enforces `only_creator_may_accept`, so a claimed-but-wrong-creator is
  // rejected with 403 downstream — see mapRpcErrorToStatus.
  const actor = await requireClaimedHireActor();
  if (!actor.ok) {
    return respondHireActorFailure(actor);
  }

  const outcome = await acceptHireEnquiry({
    hireEnquiryId: id,
    creatorUserId: actor.visitor.id,
    clientRequestId: parsed.data.clientRequestId,
  });

  if (!outcome.ok) {
    return NextResponse.json(
      { error: outcome.code, message: outcome.message },
      { status: mapRpcErrorToStatus(outcome.code) },
    );
  }

  return NextResponse.json({
    workOrderId: outcome.result.workOrderId,
    projectCode: outcome.result.projectCode,
    acceptedAtISO: outcome.result.acceptedAtISO,
  });
}
