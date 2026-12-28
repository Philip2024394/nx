/**
 * POST /api/hq/accounts/[id]/restore
 */
import 'server-only';
import { NextResponse, type NextRequest } from 'next/server';
import { requireHqPermission } from '@/lib/hq/server/require-hq-permission';
import { restoreHqManagedUser } from '@/lib/hq/accounts/store';
import { appendHqAuditEvent } from '@/lib/hq/audit/write';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const { id } = await params;
  const gate = await requireHqPermission(req, {
    permission: 'hq:users:restore',
    targetUserId: id,
  });
  if (!gate.ok) return gate.response;
  const updated = await restoreHqManagedUser(id, gate.ctx.user.id);
  if (!updated) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  await appendHqAuditEvent({
    req,
    actorNexId: gate.ctx.user.id,
    actorRole: gate.ctx.role,
    action: 'account.restored_by_hq',
    target: { table: 'users', id },
  });
  return NextResponse.json({ ok: true, user: updated });
}
