/**
 * POST /api/work-orders/:id/updates — creator posts a progress update.
 * Auth: HMAC session; the author id is resolved server-side and must equal
 * the work_order's creator (RPC enforces this).
 */
import { NextResponse } from "next/server";
import { z } from "zod";
import { getOrCreateVisitor } from "@/lib/session/session";
import { checkSameOrigin } from "@/lib/security/same-origin";
import { createWorkOrderUpdate } from "@/lib/work-orders/rpc";

const Body = z.object({
  description: z.string().min(1).max(4000),
  clientRequestId: z.string().min(1).max(200),
});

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
  if (!id) return NextResponse.json({ error: "missing_id" }, { status: 400 });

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
  const outcome = await createWorkOrderUpdate({
    workOrderId: id,
    authorUserId: visitor.id,
    description: parsed.data.description,
    clientRequestId: parsed.data.clientRequestId,
  });

  if (!outcome.ok) {
    const status = outcome.code === "supabase_not_bound" ? 503 : 400;
    return NextResponse.json({ error: outcome.code, message: outcome.message }, { status });
  }
  return NextResponse.json({ updateId: outcome.result.updateId }, { status: 201 });
}
