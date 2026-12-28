import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getOrCreateVisitor } from '@/lib/session/session';
import {
  getConversation,
  getMessage,
  getSubscription,
  getUser,
} from '@/lib/data/store';
import { addReplyMessageTransactional } from '@/lib/chat/transactional';
import { checkSameOrigin } from '@/lib/security/same-origin';
import { allow } from '@/lib/ratelimit';
import { classifyAccount } from '@/lib/policy/account-class';
import { authorizeWrite } from '@/lib/policy/storage-boundary';

const MAX_TEXT_BODY_CHARS = 4000;
const ATTACHMENT_PREFIXES = ['[📎 attachment]\n', '[📷 photo]\n'] as const;

const Body = z.object({
  body: z.string().min(1),
});

/**
 * POST /api/messages/:id/reply
 * Append a new message that quotes the given message id. Mirrors the
 * validation + rate-limit + storage-boundary posture of POST /api/messages
 * but carries the `replyToMessageId` denormalised preview so the quote
 * strip survives a later soft-delete on the target.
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
  const { body } = parsed.data;

  const isAttachment = ATTACHMENT_PREFIXES.some((p) => body.startsWith(p));
  if (isAttachment) {
    return NextResponse.json(
      {
        error: 'attachment_not_supported_on_server',
        detail: 'Attachments and inline photos must remain device-local.',
      },
      { status: 413 },
    );
  }
  if (body.length > MAX_TEXT_BODY_CHARS) {
    return NextResponse.json(
      { error: 'message_too_long', max: MAX_TEXT_BODY_CHARS, got: body.length },
      { status: 413 },
    );
  }

  const visitor = await getOrCreateVisitor();
  if (!allow(`msg:${visitor.id}`, 30, 60_000)) return bad('rate_limited', 429);

  const target = await getMessage(id);
  if (!target) return bad('not_found', 404);
  const c = await getConversation(target.conversationId);
  if (!c) return bad('not_found', 404);
  if (c.ownerUserId !== visitor.id && c.visitorUserId !== visitor.id) {
    return bad('forbidden', 403);
  }
  if (c.status === 'blocked' || c.status === 'declined') {
    return bad('conversation_closed', 403);
  }

  // Confirm the counterparty exists before writing — mirrors the /messages
  // POST posture where owner_not_found is a distinct 404.
  const counterpartyId = c.ownerUserId === visitor.id ? c.visitorUserId : c.ownerUserId;
  const counterparty = await getUser(counterpartyId);
  if (!counterparty) return bad('owner_not_found', 404);

  // Storage-boundary gate — identical policy to the primary messages
  // route; a reply is still a personal_message write intent.
  const sub = await getSubscription(visitor.id);
  const decision = authorizeWrite({
    accountClass: classifyAccount(sub),
    resource: 'personal_message',
    destination: 'local_server_mock',
    mode: 'transitional',
  });
  if (!decision.allow) {
    return NextResponse.json(
      { error: 'storage_boundary', code: decision.code },
      { status: 403 },
    );
  }

  const message = await addReplyMessageTransactional(c.id, visitor.id, body, id);
  if (!message) return bad('not_found', 404);
  return NextResponse.json({ conversation: c, message });
}

function bad(code: string, status = 400) {
  return NextResponse.json({ error: code }, { status });
}
