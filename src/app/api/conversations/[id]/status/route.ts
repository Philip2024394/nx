import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getOrCreateVisitor } from '@/lib/session/session';
import { getConversation, updateConversationStatus } from '@/lib/data/store';

const Body = z.object({ status: z.enum(['accepted', 'declined', 'blocked']) });

/**
 * PATCH /api/conversations/:id/status
 * Owner-only moderation action. Guest cannot change status.
 */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let json: unknown;
  try { json = await req.json(); } catch { return bad('invalid_json'); }
  const parsed = Body.safeParse(json);
  if (!parsed.success) return bad('invalid_body');

  const visitor = await getOrCreateVisitor();
  const c = await getConversation(id);
  if (!c) return bad('not_found', 404);
  if (c.ownerUserId !== visitor.id) return bad('forbidden', 403);

  const updated = await updateConversationStatus(id, parsed.data.status);
  return NextResponse.json({ conversation: updated });
}

function bad(code: string, status = 400) {
  return NextResponse.json({ error: code }, { status });
}
