/**
 * PATCH /api/nex-city/category-mismatch-reviews/[id] — HQ triage action.
 * Owner-sealed 2027-01-02.
 *
 * Marks one review row as `approved` (legitimate outside-category
 * listing) or `flagged` (misuse — downstream discovery may suppress
 * from themed-street listings but the product itself stays live).
 *
 * Body JSON:
 *   { status: 'approved' | 'flagged', note?: string }
 *
 * Authorised: HQ operator with `city:environments:manage`. Non-HQ
 * callers collapse to 404. No same-origin check here because admin
 * HQ routes share the existing HQ middleware which attaches the gate.
 */
import 'server-only';
import { NextResponse, type NextRequest } from 'next/server';
import { requireAdmin, hqNotFound } from '@/lib/hq/server/require-admin';
import { isCityManager } from '@/lib/nex-city/permissions';
import { updateCategoryMismatchReviewStatus } from '@/lib/nex-city/store';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const gate = await requireAdmin(req);
  if (!gate.ok) return gate.response;
  if (!isCityManager(gate.ctx.role)) return hqNotFound();

  const { id } = await params;

  let body: unknown = null;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'bad_json' }, { status: 400 });
  }
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'bad_json' }, { status: 400 });
  }
  const { status, note } = body as { status?: unknown; note?: unknown };
  if (status !== 'approved' && status !== 'flagged') {
    return NextResponse.json({ error: 'bad_status' }, { status: 422 });
  }
  const reviewerNote =
    typeof note === 'string' && note.length > 0 ? note.slice(0, 1000) : null;

  const updated = await updateCategoryMismatchReviewStatus(id, {
    status,
    reviewedBy: gate.ctx.user.id,
    reviewerNote,
  });
  if (!updated) return NextResponse.json({ error: 'not_found' }, { status: 404 });

  return NextResponse.json(
    { row: updated },
    { headers: { 'cache-control': 'no-store' } },
  );
}
