/**
 * /chat/[conversationId] — canonical user-facing chat route
 * (owner-authorised Phase E 2026-12-28).
 *
 * Purpose: the chat audit called out that the only chat surface on
 * device was `/demo/chat/[conversationId]`, which refuses any id that
 * is not `demo_conv_*`. This page is the real counterpart: for a
 * genuine conversation id backed by the JSON store, server-render the
 * participant check, pass the hydrated message list into an inline
 * client view, and let the user carry on the conversation via
 * `/api/messages`. The demo route is retained as a fixture (it still
 * handles its own `demo_conv_*` ids); real chat links now resolve
 * against this canonical path.
 *
 * Deliberately thin: the inbox's existing `Thread` component already
 * contains the full message-rendering, composer, attachment, draft,
 * long-press, and polling behaviour. We reuse it here as a single
 * `rows=[row]` InboxClient render so there is ONE chat UI, not two.
 * The separate `Thread` surface will be broken out as a dedicated
 * screen later if the owner authorises further polish — not now.
 */
import { notFound, redirect } from 'next/navigation';
import { getOrCreateVisitor } from '@/lib/session/session';
import { getConversation, getUser, listMessages } from '@/lib/data/store';
import InboxClient from '@/components/InboxClient';

export const dynamic = 'force-dynamic';

export default async function CanonicalChatPage({
  params,
}: {
  params: Promise<{ conversationId: string }>;
}) {
  const { conversationId } = await params;

  // Demo ids never belong on the canonical route. Preserve the demo
  // fixture at /demo/chat/[id] by redirecting — never break an existing
  // link the owner may have shared (owner directive 2026-12-28 Phase E).
  if (conversationId.startsWith('demo_conv_')) {
    redirect(`/demo/chat/${conversationId}`);
  }

  const me = await getOrCreateVisitor();
  const conversation = await getConversation(conversationId);
  if (!conversation) notFound();

  // Participant-only authorisation. Mirrors the `GET /api/messages`
  // check in src/app/api/messages/route.ts so the two surfaces give
  // identical answers for the same (visitor, conversation) pair.
  if (conversation.ownerUserId !== me.id && conversation.visitorUserId !== me.id) {
    notFound();
  }

  // Load the counterparty display info. We always render the inbox
  // from the "owner" perspective (the party whose inbox hosts this
  // conversation), so if the current viewer is the visitor side we
  // swap the role for rendering so the inbox UI reads the right
  // names/ids. The underlying message records are symmetric.
  const viewerIsOwner = conversation.ownerUserId === me.id;
  const counterpartyId = viewerIsOwner ? conversation.visitorUserId : conversation.ownerUserId;
  const counterparty = await getUser(counterpartyId);
  const messages = await listMessages(conversation.id);

  // Build the exact row shape InboxClient expects on hydration.
  const row = {
    conversation: {
      id: conversation.id,
      // Render as if the current viewer is the inbox owner of this row.
      ownerUserId: me.id,
      visitorUserId: counterpartyId,
      status: conversation.status,
      firstMessagePreview: conversation.firstMessagePreview,
      lastMessageAt: conversation.lastMessageAt,
    },
    visitor: counterparty
      ? { nexId: counterparty.nexId, displayName: counterparty.displayName, state: counterparty.state }
      : null,
    messages: messages.map((m) => ({
      id: m.id,
      senderUserId: m.senderUserId,
      body: m.body,
      createdAt: m.createdAt,
      readAt: m.readAt ?? undefined,
    })),
  };

  return (
    <InboxClient
      me={{ id: me.id, nexId: me.nexId, displayName: me.displayName, state: me.state }}
      rows={[row]}
    />
  );
}
