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
import { getOrCreateVisitor } from "@/lib/session/session";
import { checkSameOrigin } from "@/lib/security/same-origin";
import { createHireEnquiry } from "@/lib/hire/create-enquiry";

const Body = z.object({
  creatorUserId: z.string().min(1),
  productId: z.string().min(1),
  variantId: z.string().min(1).nullable(),
  clientRequestId: z.string().min(1).max(200),
  firstMessageBody: z.string().min(1).max(4000),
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

  const visitor = await getOrCreateVisitor();
  const customerUserId = visitor.id;

  const outcome = await createHireEnquiry({
    customerUserId,
    creatorUserId: parsed.data.creatorUserId,
    productId: parsed.data.productId,
    variantId: parsed.data.variantId,
    clientRequestId: parsed.data.clientRequestId,
    firstMessageBody: parsed.data.firstMessageBody,
  });

  if (!outcome.ok) {
    const status =
      outcome.code === "supabase_not_bound"
        ? 503
        : outcome.code === "self_enquiry_forbidden"
          ? 409
          : 400;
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
