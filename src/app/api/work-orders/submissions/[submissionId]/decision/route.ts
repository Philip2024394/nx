/**
 * POST /api/work-orders/submissions/:submissionId/decision
 *
 * Customer decides on a final submission:
 *   - action=accept  → accept_submission()  (completed_on_time | completed_late)
 *   - action=changes → request_changes()    (requires feedback)
 *
 * The on_time flag was fixed INSIDE submit_final_work() against the then
 * current deadline; this route only applies the customer's decision.
 */
import { NextResponse } from "next/server";
import { z } from "zod";
import { getOrCreateVisitor } from "@/lib/session/session";
import { checkSameOrigin } from "@/lib/security/same-origin";
import { acceptSubmission, requestChanges } from "@/lib/work-orders/rpc";

const Body = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("accept"),
    feedback: z.string().max(4000).nullable().optional(),
  }),
  z.object({
    action: z.literal("changes"),
    feedback: z.string().min(1).max(4000),
  }),
]);

export async function POST(
  req: Request,
  context: { params: Promise<{ submissionId: string }> },
): Promise<Response> {
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json(
      { error: "forbidden_origin", reason: origin.reason },
      { status: 403 },
    );
  }
  const { submissionId } = await context.params;
  if (!submissionId) return NextResponse.json({ error: "missing_submission_id" }, { status: 400 });

  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }
  const parsed = Body.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_body", issues: parsed.error.issues }, { status: 400 });
  }

  const visitor = await getOrCreateVisitor();

  if (parsed.data.action === "accept") {
    const outcome = await acceptSubmission({
      submissionId,
      customerUserId: visitor.id,
      feedback: parsed.data.feedback ?? null,
    });
    if (!outcome.ok) {
      const status = outcome.code === "supabase_not_bound" ? 503 : 400;
      return NextResponse.json({ error: outcome.code, message: outcome.message }, { status });
    }
    return NextResponse.json({
      workOrderId: outcome.result.workOrderId,
      onTime: outcome.result.onTime,
    });
  }

  const outcome = await requestChanges({
    submissionId,
    customerUserId: visitor.id,
    feedback: parsed.data.feedback,
  });
  if (!outcome.ok) {
    const status = outcome.code === "supabase_not_bound" ? 503 : 400;
    return NextResponse.json({ error: outcome.code, message: outcome.message }, { status });
  }
  return NextResponse.json({ workOrderId: outcome.result.workOrderId });
}
