/**
 * GET /api/nex-city/category-mismatch-reviews — HQ read of the
 * Option B soft-review queue (owner-sealed 2027-01-02).
 *
 * Returns rows in the category mismatch review queue for HQ triage.
 * Authorised callers only — identical gate pattern to
 * `/api/nex-city/map/refresh`: an HQ operator with the city permission
 * (`city:environments:manage`). Non-HQ requests collapse to 404 so
 * the endpoint never confirms its own existence to browsers.
 *
 * Query params:
 *   • status   = 'pending' | 'approved' | 'flagged' (optional)
 *   • business = business user id (optional)
 *
 * Doctrine:
 *   • Rows are observational. A `pending` row is NOT "HQ approved";
 *     only an explicit `status === 'approved'` written by HQ qualifies.
 *   • Never blocks any product. The queue is a read surface for HQ;
 *     it does not mutate discovery-surface behaviour directly.
 */
import 'server-only';
import { NextResponse, type NextRequest } from 'next/server';
import { requireAdmin, hqNotFound } from '@/lib/hq/server/require-admin';
import { isCityManager } from '@/lib/nex-city/permissions';
import { listCategoryMismatchReviews } from '@/lib/nex-city/store';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(req: NextRequest): Promise<NextResponse> {
  const gate = await requireAdmin(req);
  if (!gate.ok) return gate.response;
  if (!isCityManager(gate.ctx.role)) return hqNotFound();

  const url = new URL(req.url);
  const statusParam = url.searchParams.get('status');
  const businessParam = url.searchParams.get('business');

  let status: 'pending' | 'approved' | 'flagged' | undefined;
  if (statusParam === 'pending' || statusParam === 'approved' || statusParam === 'flagged') {
    status = statusParam;
  }

  const rows = await listCategoryMismatchReviews({
    status,
    businessId: businessParam ?? undefined,
  });

  return NextResponse.json(
    { rows },
    { headers: { 'cache-control': 'no-store' } },
  );
}
