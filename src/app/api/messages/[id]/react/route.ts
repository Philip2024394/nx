import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getOrCreateVisitor } from '@/lib/session/session';
import {
  getConversation,
  getMessage,
} from '@/lib/data/store';
import { toggleMessageReactionTransactional } from '@/lib/chat/transactional';
import { checkSameOrigin } from '@/lib/security/same-origin';
import { allow } from '@/lib/ratelimit';

// Short allow-list keeps the server from accumulating arbitrary unicode
// "reactions". These six are the standard WhatsApp/iMessage set and
// cover the vast majority of real traffic; keeping the list closed also
// bounds the shape of `message.reactions` for persistence and axe
// auditing of any future reaction UI.
const ALLOWED_REACTIONS = new Set(['👍', '❤️', '😂', '😮', '😢', '🙏']);

const Body = z.object({
  emoji: z.string().min(1).max(8),
});

/**
 * POST /api/messages/:id/react
 * Toggle a reaction on a message that the caller participates in.
 * Toggle semantics: a second call with the same (user, emoji) removes it.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json({ error: 'forbidden_origin', reason: origin.reason }, { status: 403 });
  }

  const { id } = await params;
  let json: unknown;
  try { json = await req.json(); } catch { return bad('invalid_json'); }
  const parsed = Body.safeParse(json);
  if (!parsed.success) return bad('invalid_body');
  const { emoji } = parsed.data;
  if (!ALLOWED_REACTIONS.has(emoji)) return bad('emoji_not_allowed');

  const visitor = await getOrCreateVisitor();
  // Reactions are chatty but bounded — 60/min matches the 30/min message
  // ceiling times a small burst factor for taps.
  if (!allow(`react:${visitor.id}`, 60, 60_000)) return bad('rate_limited', 429);

  const m = await getMessage(id);
  if (!m) return bad('not_found', 404);
  const c = await getConversation(m.conversationId);
  if (!c) return bad('not_found', 404);
  if (c.ownerUserId !== visitor.id && c.visitorUserId !== visitor.id) {
    return bad('forbidden', 403);
  }
  if (c.status === 'blocked' || c.status === 'declined') {
    return bad('conversation_closed', 403);
  }

  const updated = await toggleMessageReactionTransactional(id, visitor.id, emoji);
  return NextResponse.json({ message: updated });
}

function bad(code: string, status = 400) {
  return NextResponse.json({ error: code }, { status });
}
