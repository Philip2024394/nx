import { NextResponse } from 'next/server';
import { getOrCreateVisitor } from '@/lib/session/session';
import { getConversation } from '@/lib/data/store';
import { markConversationReadTransactional } from '@/lib/chat/transactional';
import { checkSameOrigin } from '@/lib/security/same-origin';
import { allow } from '@/lib/ratelimit';

/**
 * POST /api/conversations/:id/read
 * Mark every incoming message in this conversation as read by the caller.
 * No body. Returns { flipped: n } so clients can optimistic-skip zero
 * updates.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json({ error: 'forbidden_origin', reason: origin.reason }, { status: 403 });
  }

  const { id } = await params;
  const visitor = await getOrCreateVisitor();
  if (!allow(`read:${visitor.id}`, 60, 60_000)) return bad('rate_limited', 429);

  const c = await getConversation(id);
  if (!c) return bad('not_found', 404);
  if (c.ownerUserId !== visitor.id && c.visitorUserId !== visitor.id) {
    return bad('forbidden', 403);
  }

  const flipped = await markConversationReadTransactional(id, visitor.id);
  return NextResponse.json({ flipped });
}

function bad(code: string, status = 400) {
  return NextResponse.json({ error: code }, { status });
}
