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
import { isBlockedBetween } from '@/lib/socials/connections';

// Server body cap. 4000 chars is a chat-text ceiling; inline
// attachments (base64 blobs that the client wraps with the
// `[📎 attachment]` / `[📷 photo]` prefix) do NOT fit and must be
// rejected EXPLICITLY, not silently via a schema failure. See the
// attachment check below.
const MAX_TEXT_BODY_CHARS = 4000;
const ATTACHMENT_PREFIXES = ['[📎 attachment]\n', '[📷 photo]\n'] as const;

// URL-reference attachments (launch-day minimal): the client first POSTs
// the file bytes to /api/upload/live-media, receives a `/uploads/...`
// path, and then sends the chat message with a URL REFERENCE here. The
// server never accepts raw base64 blobs.
//
// Only `/uploads/live-media/...` URLs are honoured so the attachment
// cannot be used to grief arbitrary origins. Image attachments only for
// launch; the Phase 1 endpoint caps images at 10MB which naturally
// enforces the "≤5MB inline reference" launch rule at the upload edge.
const ATTACHMENT_URL_RE = /^\/uploads\/live-media\/[A-Za-z0-9/._-]{3,256}$/;
const ATTACHMENT_IMG_RE = /\.(?:jpg|jpeg|png|webp)$/i;
const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024;

const AttachmentSchema = z.object({
  kind: z.literal('image'),
  url: z.string().regex(ATTACHMENT_URL_RE, 'attachment_url_disallowed'),
  mimeType: z.string().max(100).optional(),
  width: z.number().int().positive().max(10_000).optional(),
  height: z.number().int().positive().max(10_000).optional(),
  sizeBytes: z.number().int().nonnegative().max(MAX_ATTACHMENT_BYTES).optional(),
});

const Body = z.object({
  ownerUserId: z.string().min(1),
  // No max here — the `max` check used to silently fail attachments
  // with `invalid_body`. We now short-circuit with an explicit 413
  // before Zod runs so the client sees the real reason.
  body: z.string().min(1),
  // Optional URL-reference attachment. Not inline bytes — see the top
  // of this file for the model.
  attachment: AttachmentSchema.optional(),
  // Optional idempotency token minted by the client. When supplied, a
  // retry of the exact same POST (same sender + conversation + token)
  // returns the previously-stored message instead of inserting a
  // duplicate. Bounded so an attacker can't exhaust the dedup table.
  // Owner-authorised Phase B 2026-12-28.
  clientMessageId: z.string().min(1).max(128).optional(),
});

/**
 * POST /api/messages
 * - Creates a conversation request on first message, or appends to an accepted one.
 * - Guest users are created automatically if the visitor has no session.
 * - Owner-side authorisation is enforced here, not in the client.
 */
export async function POST(req: Request) {
  try {
  // CSRF: reject cross-origin message post.
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json({ error: 'forbidden_origin', reason: origin.reason }, { status: 403 });
  }

  let json: unknown;
  try { json = await req.json(); } catch { return bad('invalid_json'); }
  const parsed = Body.safeParse(json);
  if (!parsed.success) return bad('invalid_body');
  const { ownerUserId, body, attachment, clientMessageId } = parsed.data;

  // Attachment handling — URL-reference model only.
  //
  // Legacy: the chat client historically wrapped attachments in-line as
  // base64 data URLs inside `body` with a sentinel prefix. That path is
  // kept rejected 413 — we never want to grow the JSON sidecar with
  // multi-megabyte base64 payloads. Launch-day attachments go via the
  // separate /api/upload/live-media upload followed by a message whose
  // body is short text and whose `attachment` field names the URL.
  const isInlineAttachment = ATTACHMENT_PREFIXES.some((p) => body.startsWith(p));
  if (isInlineAttachment) {
    return NextResponse.json(
      {
        error: 'inline_attachment_not_supported',
        detail:
          'Upload the file to /api/upload/live-media first, then send the returned URL as `attachment.url` on this request. Base64 payloads inside `body` are rejected.',
        maxBytes: MAX_ATTACHMENT_BYTES,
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
  if (attachment) {
    // Belt-and-braces defence in case the Zod max lets a value through
    // (shouldn't). Match the exact 413 contract.
    if (
      typeof attachment.sizeBytes === 'number' &&
      attachment.sizeBytes > MAX_ATTACHMENT_BYTES
    ) {
      return NextResponse.json(
        { error: 'attachment_too_large', max: MAX_ATTACHMENT_BYTES, got: attachment.sizeBytes },
        { status: 413 },
      );
    }
    // Extension gate — mirrors Phase 1's accepted image set.
    if (!ATTACHMENT_IMG_RE.test(attachment.url)) {
      return NextResponse.json(
        { error: 'attachment_mime_rejected', accepted: ['jpg','jpeg','png','webp'] },
        { status: 415 },
      );
    }
  }

  const visitor = await getOrCreateVisitor();
  const owner = await getUser(ownerUserId);
  if (!owner) return bad('owner_not_found', 404);
  if (owner.id === visitor.id) return bad('cannot_message_self');

  // Socials-origin block. Either direction refuses the message. This
  // is stronger than firstMessageBlockReason: existing conversations
  // were purged when the block was created, so allowing a message here
  // would re-open a thread the other user deliberately deleted.
  // Owner-sealed doctrine §6b (2027-01-02).
  if (await isBlockedBetween(owner.id, visitor.id)) {
    return bad('blocked', 403);
  }

  // ─── M-1 (owner-sealed 2026-12-29) ───────────────────────────────────
  // Friends Chat architecture doctrine: "Subscription tier NEVER blocks
  // personal friend-to-friend communication." The previous 2026-12-28
  // two-tier gate (free → relay, lookup-failed → 503) was removed here
  // under explicit owner approval. Personal messaging now flows through
  // this route regardless of tier; the storage-boundary gate below still
  // enforces write-destination policy.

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

  // Carry a URL-reference attachment as a trailing sentinel on the
  // persisted body. The sentinel is deliberately parseable but keeps
  // the message model (single `body` string) intact — no schema change
  // in the JSON sidecar. Clients render the tail specially.
  const persistedBody = attachment
    ? `${body}\n[📷 photo] ${attachment.url}`
    : body;

  const conversation = await findOrCreateConversationTransactional(
    owner.id,
    visitor.id,
    persistedBody,
  );
  if (conversation.status === 'blocked' || conversation.status === 'declined') {
    return bad('conversation_closed', 403);
  }
  const message = await insertMessageTransactional(
    conversation.id,
    visitor.id,
    persistedBody,
    null,
    clientMessageId ?? null,
  );
  return NextResponse.json({ conversation, message, attachment: attachment ?? null });
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('[/api/messages] POST failed:', err);
    return NextResponse.json(
      { error: 'internal', detail: String((err as Error)?.message ?? err) },
      { status: 500 },
    );
  }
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
