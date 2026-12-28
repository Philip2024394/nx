/**
 * GET /api/admin/hire/projects/:code
 *
 * Admin project-code lookup. Returns the work_order row matching the
 * supplied project_code (NX-XXXX-XXXX). Opaque 404 for all failure modes
 * including unauthenticated, non-admin, and missing code — matches the
 * HQ pattern enforced by requireAdmin().
 *
 * Auth posture: uses existing requireAdmin() HQ gate. NO new auth
 * mechanism. A non-admin visitor gets the same 404 as a missing code,
 * per HQ's one-and-only denial response.
 *
 * Returns 503 {supabase_not_bound} only AFTER passing the admin gate,
 * so an unauthenticated probe cannot infer whether Supabase is bound.
 */
import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin, hqNotFound } from "@/lib/hq/server/require-admin";
import { adminLookupProjectByCode } from "@/lib/hire/rpc";
import {
  isProjectCodeShape,
  normaliseProjectCode,
} from "@/lib/demo/project-code";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ code: string }> },
): Promise<Response> {
  const gate = await requireAdmin(req);
  if (!gate.ok) return gate.response;

  const { code: rawCode } = await context.params;
  const code = normaliseProjectCode(rawCode ?? "");
  if (!isProjectCodeShape(code)) return hqNotFound();

  const outcome = await adminLookupProjectByCode(code);
  if (!outcome.ok) {
    const status = outcome.code === "supabase_not_bound" ? 503 : 400;
    return NextResponse.json(
      { error: outcome.code, message: outcome.message },
      { status },
    );
  }
  if (!outcome.result) return hqNotFound();
  return NextResponse.json(outcome.result);
}
