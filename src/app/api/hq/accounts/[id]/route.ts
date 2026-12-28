/**
 * GET /api/hq/accounts/[id]
 *
 * Single HQ-managed account bundle: profile + products + posts +
 * conversation summaries. Admin-only.
 */
import 'server-only';
import { NextResponse, type NextRequest } from 'next/server';
import { requireHqPermission } from '@/lib/hq/server/require-hq-permission';
import { getHqAccountBundle } from '@/lib/hq/accounts/store';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const { id } = await params;
  const gate = await requireHqPermission(req, {
    permission: 'hq:users:read',
    targetUserId: id,
  });
  if (!gate.ok) return gate.response;
  const bundle = await getHqAccountBundle(id);
  if (!bundle) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }
  return NextResponse.json({ bundle });
}
