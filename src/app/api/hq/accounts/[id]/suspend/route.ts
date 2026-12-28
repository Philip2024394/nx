/**
 * POST /api/hq/accounts/[id]/suspend
 */
import 'server-only';
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { requireHqPermission } from '@/lib/hq/server/require-hq-permission';
import { suspendHqManagedUser } from '@/lib/hq/accounts/store';
import { appendHqAuditEvent } from '@/lib/hq/audit/write';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const Body = z.object({ reason: z.string().min(1).max(200) }).strict();

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const { id } = await params;
  const gate = await requireHqPermission(req, {
    permission: 'hq:users:suspend',
    targetUserId: id,
  });
  if (!gate.ok) return gate.response;
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: 'bad_json' }, { status: 400 });
  }
  const parsed = Body.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: 'validation' }, { status: 400 });
  }
  const updated = await suspendHqManagedUser(id, gate.ctx.user.id, parsed.data.reason);
  if (!updated) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  await appendHqAuditEvent({
    req,
    actorNexId: gate.ctx.user.id,
    actorRole: gate.ctx.role,
    action: 'account.suspended_by_hq',
    target: { table: 'users', id },
    details: { reason: parsed.data.reason },
  });
  return NextResponse.json({ ok: true, user: updated });
}
