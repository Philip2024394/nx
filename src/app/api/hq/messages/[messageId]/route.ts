/**
 * DELETE /api/hq/messages/[messageId]
 *
 * Soft-redact a message authored by an HQ-managed account.
 */
import 'server-only';
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { requireAdmin } from '@/lib/hq/server/require-admin';
import { softRedactMessage } from '@/lib/hq/accounts/store';
import { getMessage } from '@/lib/data/store';
import { getHqManagedUser } from '@/lib/hq/accounts/store';
import { appendHqAuditEvent } from '@/lib/hq/audit/write';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const Body = z.object({ reason: z.string().min(1).max(200) }).strict();

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ messageId: string }> },
): Promise<NextResponse> {
  const { messageId } = await params;
  // Permission + role gate.
  const admin = await requireAdmin(req, { permission: 'hq:messages:redact' });
  if (!admin.ok) return admin.response;
  // Target enforcement: the message's sender must be HQ-managed.
  const msg = await getMessage(messageId);
  if (!msg) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  const sender = await getHqManagedUser(msg.senderUserId);
  if (!sender) return NextResponse.json({ error: 'not_found' }, { status: 404 });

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
  const result = await softRedactMessage(
    messageId,
    admin.ctx.user.id,
    parsed.data.reason,
  );
  if (!result.ok) {
    const status =
      result.code === 'not_found' ? 404
      : result.code === 'already_deleted' ? 409
      : result.code === 'sender_not_hq_managed' ? 404
      : 403;
    return NextResponse.json({ error: result.code }, { status });
  }
  await appendHqAuditEvent({
    req,
    actorNexId: admin.ctx.user.id,
    actorRole: admin.ctx.role,
    action: 'message.redacted_by_hq',
    target: { table: 'messages', id: messageId },
    details: {
      conversation_id: result.message.conversationId,
      account_user_id: sender.id,
      reason: parsed.data.reason,
    },
  });
  return NextResponse.json({ ok: true });
}
