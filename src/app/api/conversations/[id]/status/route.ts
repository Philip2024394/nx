import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getOrCreateVisitor } from '@/lib/session/session';
import { getConversation } from '@/lib/data/store';
import { updateConversationStatusTransactional } from '@/lib/chat/transactional';
import { checkSameOrigin } from '@/lib/security/same-origin';
import { allow } from '@/lib/ratelimit';

const Body = z.object({ status: z.enum(['accepted', 'declined', 'blocked']) });

/**
 * PATCH /api/conversations/:id/status
 * Owner-only moderation action. Guest cannot change status.
 */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  // CSRF: reject cross-origin conversation-status change.
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json({ error: 'forbidden_origin', reason: origin.reason }, { status: 403 });
  }

  const { id } = await params;
  let json: unknown;
  try { json = await req.json(); } catch { return bad('invalid_json'); }
  const parsed = Body.safeParse(json);
  if (!parsed.success) return bad('invalid_body');

  const visitor = await getOrCreateVisitor();
  // Rate limit before the store read: moderation is bursty-legitimate
  // (triage a batch of requests) but not THAT bursty — 30/min covers it
  // and bounds a hostile loop against the status endpoint.
  if (!allow(`conv-status:${visitor.id}`, 30, 60_000)) {
    return bad('rate_limited', 429);
  }
  const c = await getConversation(id);
  if (!c) return bad('not_found', 404);
  if (c.ownerUserId !== visitor.id) return bad('forbidden', 403);

  const updated = await updateConversationStatusTransactional(id, visitor.id, parsed.data.status);
  return NextResponse.json({ conversation: updated });
}

function bad(code: string, status = 400) {
  return NextResponse.json({ error: code }, { status });
}
