import { NextResponse } from 'next/server';
import { getOrCreateVisitor } from '@/lib/session/session';
import {
  getMessage,
  getConversation,
} from '@/lib/data/store';
import { softDeleteMessageTransactional } from '@/lib/chat/transactional';
import { checkSameOrigin } from '@/lib/security/same-origin';
import { allow } from '@/lib/ratelimit';

/**
 * DELETE /api/messages/:id
 * Sender-only soft delete that redacts the body for both participants.
 * Device-local "delete for me" is handled client-side in
 * src/lib/device/messages.ts and does NOT touch this endpoint.
 */
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json({ error: 'forbidden_origin', reason: origin.reason }, { status: 403 });
  }

  const { id } = await params;
  const visitor = await getOrCreateVisitor();
  if (!allow(`del-msg:${visitor.id}`, 30, 60_000)) return bad('rate_limited', 429);

  const m = await getMessage(id);
  if (!m) return bad('not_found', 404);
  // The caller must at least be a participant for membership checks to
  // run cleanly — this guards against targeted probes for message ids
  // outside the caller's conversations.
  const c = await getConversation(m.conversationId);
  if (!c) return bad('not_found', 404);
  if (c.ownerUserId !== visitor.id && c.visitorUserId !== visitor.id) {
    return bad('forbidden', 403);
  }

  const result = await softDeleteMessageTransactional(id, visitor.id);
  if (!result.ok) {
    if (result.code === 'not_found') return bad('not_found', 404);
    if (result.code === 'forbidden') return bad('forbidden', 403);
  }
  return NextResponse.json({ message: (result as { ok: true; message: unknown }).message });
}

function bad(code: string, status = 400) {
  return NextResponse.json({ error: code }, { status });
}
