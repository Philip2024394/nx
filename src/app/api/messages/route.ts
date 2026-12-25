import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getOrCreateVisitor } from '@/lib/session/session';
import {
  areAcceptedContacts,
  findConversationBetween,
  getConversation,
  getSubscription,
  getUser,
} from '@/lib/data/store';
import {
  findOrCreateConversationTransactional,
  insertMessageTransactional,
} from '@/lib/chat/transactional';
import { allow } from '@/lib/ratelimit';
import { classifyAccount } from '@/lib/policy/account-class';
import { authorizeWrite } from '@/lib/policy/storage-boundary';
import { checkSameOrigin } from '@/lib/security/same-origin';
import { firstMessageBlockReason } from '@/lib/account/preferences';

// Server body cap. 4000 chars is a chat-text ceiling; inline
// attachments (base64 blobs that the client wraps with the
// `[📎 attachment]` / `[📷 photo]` prefix) do NOT fit and must be
// rejected EXPLICITLY, not silently via a schema failure. See the
// attachment check below.
const MAX_TEXT_BODY_CHARS = 4000;
const ATTACHMENT_PREFIXES = ['[📎 attachment]\n', '[📷 photo]\n'] as const;

const Body = z.object({
  ownerUserId: z.string().min(1),
  // No max here — the `max` check used to silently fail attachments
  // with `invalid_body`. We now short-circuit with an explicit 413
  // before Zod runs so the client sees the real reason.
  body: z.string().min(1),
});

/**
 * POST /api/messages
 * - Creates a conversation request on first message, or appends to an accepted one.
 * - Guest users are created automatically if the visitor has no session.
 * - Owner-side authorisation is enforced here, not in the client.
 */
export async function POST(req: Request) {
  // CSRF: reject cross-origin message post.
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json({ error: 'forbidden_origin', reason: origin.reason }, { status: 403 });
  }

  let json: unknown;
  try { json = await req.json(); } catch { return bad('invalid_json'); }
  const parsed = Body.safeParse(json);
  if (!parsed.success) return bad('invalid_body');
  const { ownerUserId, body } = parsed.data;

  // Attachment handling — HONEST FAILURE.
  //
  // The client wraps file attachments and captured photos as base64
  // data URLs inside the `body` field with a known prefix. The server
  // cannot persist those in the JSON store today, and this policy
  // workstream will migrate attachment bytes to device-local storage
  // (IndexedDB) rather than NEX infrastructure. Until that lands, we
  // must reject the write EXPLICITLY (413 + structured code) instead
  // of silently returning `invalid_body` when the 4000-char text cap
  // is exceeded.
  const isAttachment = ATTACHMENT_PREFIXES.some((p) => body.startsWith(p));
  if (isAttachment) {
    return NextResponse.json(
      {
        error: 'attachment_not_supported_on_server',
        detail: 'Attachments and inline photos must remain device-local. Server-side attachment storage is not provided for free personal content.',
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
  const owner = await getUser(ownerUserId);
  if (!owner) return bad('owner_not_found', 404);
  if (owner.id === visitor.id) return bad('cannot_message_self');

  // Per-visitor rate limit — 30 messages per minute is comfortable for humans.
  if (!allow(`msg:${visitor.id}`, 30, 60_000)) return bad('rate_limited', 429);
  // First-message rate limit per visitor+owner pair to curb spam.
  if (!allow(`first:${visitor.id}:${owner.id}`, 20, 60_000)) return bad('rate_limited', 429);

  // ─── Storage-boundary gate ────────────────────────────────────────────
  // A personal_message write intent, destined today for the server JSON
  // mock. Mode is `transitional` because the device-local IndexedDB
  // layer does not exist yet; when it lands, this call flips to
  // `strict` and any accidental server fallback for free personal
  // content will be rejected here without further code changes.
  const sub = await getSubscription(visitor.id);
  const accountClass = classifyAccount(sub);
  const decision = authorizeWrite({
    accountClass,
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

  // First-message gate — enforced only when no conversation exists yet
  // between this visitor and this owner. Once a conversation exists, both
  // sides continue to flow regardless of the owner's preference changes
  // (preserves the "do not delete history" doctrine).
  const existingConversation = await findConversationBetween(owner.id, visitor.id);
  if (!existingConversation) {
    const viewerIsAcceptedContact = await areAcceptedContacts(owner.id, visitor.id);
    const blocked = firstMessageBlockReason({ owner, viewerIsAcceptedContact });
    if (blocked) {
      // One structured error code per policy decision — the UI maps these
      // to copy ("This shop is currently unavailable", etc.).
      const status = blocked === 'profile_hidden' ? 404 : 403;
      return NextResponse.json({ error: blocked }, { status });
    }
  }

  const conversation = await findOrCreateConversationTransactional(
    owner.id,
    visitor.id,
    body,
  );
  if (conversation.status === 'blocked' || conversation.status === 'declined') {
    return bad('conversation_closed', 403);
  }
  const message = await insertMessageTransactional(conversation.id, visitor.id, body);
  return NextResponse.json({ conversation, message });
}

/**
 * GET /api/messages?conversationId=...
 * Returns the message history for a conversation the caller participates in.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const conversationId = url.searchParams.get('conversationId');
  if (!conversationId) return bad('missing_conversationId');
  const visitor = await getOrCreateVisitor();
  const c = await getConversation(conversationId);
  if (!c) return bad('not_found', 404);
  if (c.ownerUserId !== visitor.id && c.visitorUserId !== visitor.id) return bad('forbidden', 403);
  const { listMessages } = await import('@/lib/data/store');
  const messages = await listMessages(conversationId);
  return NextResponse.json({ conversation: c, messages });
}

function bad(code: string, status = 400) {
  return NextResponse.json({ error: code }, { status });
}
