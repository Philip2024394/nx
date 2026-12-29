import { getOrCreateVisitor } from '@/lib/session/session';
import { getUser, listInbox, listMessages } from '@/lib/data/store';
import InboxClient from '@/components/InboxClient';

export const dynamic = 'force-dynamic';

export default async function InboxPage() {
  const me = await getOrCreateVisitor();
  const conversations = await listInbox(me.id);
  // Hydrate the visitor display name for each conversation (safe — public profile only).
  const rows = await Promise.all(conversations.map(async (c) => {
    const visitor = await getUser(c.visitorUserId);
    const messages = await listMessages(c.id);
    return {
      conversation: c,
      visitor: visitor ? { nexId: visitor.nexId, displayName: visitor.displayName, state: visitor.state } : null,
      messages: messages.map((m) => ({ id: m.id, senderUserId: m.senderUserId, body: m.body, createdAt: m.createdAt })),
    };
  }));
  return <InboxClient me={{ id: me.id, nexId: me.nexId, displayName: me.displayName, state: me.state }} rows={rows} />;
}
