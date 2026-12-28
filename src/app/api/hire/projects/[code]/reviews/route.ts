/**
 * POST /api/hire/projects/:code/reviews
 *
 * Customer-side submission of a verified Hire project review. Delegates
 * to submit_hire_project_review() (migrations/0027). The RPC performs
 * the full validation ladder; this route only shapes the request and
 * passes through the typed error codes.
 *
 * Auth posture: uses getOrCreateVisitor() exactly like the decline and
 * work-order decision routes. The RPC enforces that the resolved
 * NexUser matches work_orders.customer_user_id for the given
 * project_code — no "pass the customer id as a body field" vector.
 *
 * Returns 503 {supabase_not_bound} until migrations 0020–0027 are applied.
 */
import { NextResponse } from "next/server";
import { z } from "zod";
import { checkSameOrigin } from "@/lib/security/same-origin";
import { submitHireProjectReview } from "@/lib/hire/rpc";
import {
  isProjectCodeShape,
  normaliseProjectCode,
} from "@/lib/demo/project-code";
import {
  requireClaimedHireActor,
  respondHireActorFailure,
} from "@/lib/hire/session-identity";

const Body = z.object({
  rating: z.number().int().min(1).max(5),
  body: z.string().min(1).max(4000),
  authorDisplayName: z.string().max(120).nullable().optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ code: string }> },
): Promise<Response> {
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json(
      { error: "forbidden_origin", reason: origin.reason },
      { status: 403 },
    );
  }
  const { code: rawCode } = await context.params;
  const code = normaliseProjectCode(rawCode ?? "");
  if (!isProjectCodeShape(code)) {
    return NextResponse.json({ error: "bad_project_code" }, { status: 400 });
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

  // Stage D · Priority 1 — a review must come from a CLAIMED customer.
  // Guest sessions cannot leave reviews; the RPC also enforces that the
  // caller's user id matches `work_orders.customer_user_id` for the
  // given project code (defence-in-depth).
  const actor = await requireClaimedHireActor();
  if (!actor.ok) {
    return respondHireActorFailure(actor);
  }

  const outcome = await submitHireProjectReview({
    projectCode: code,
    customerUserId: actor.visitor.id,
    rating: parsed.data.rating as 1 | 2 | 3 | 4 | 5,
    body: parsed.data.body,
    authorDisplayName: parsed.data.authorDisplayName ?? null,
  });
  if (!outcome.ok) {
    const status = outcome.code === "supabase_not_bound" ? 503 : 400;
    return NextResponse.json(
      { error: outcome.code, message: outcome.message },
      { status },
    );
  }
  return NextResponse.json(outcome.result);
}
