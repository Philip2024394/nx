/**
 * /inbox — the Notifications Centre destination.
 *
 * Owner decision on this task: the existing Inbox route is redesigned
 * as the NEX Notifications Centre. The URL `/inbox` stays for
 * backward compatibility; the underlying surface is now a read-model
 * aggregator over the existing notification producers (conversations,
 * pending contact invitations, incoming shop quotes, status mentions
 * and subscribed-creator posts). The original chat experience is
 * unaffected — InboxClient continues to be embedded by
 * PersonalDestination for the Chat tab; only the standalone /inbox
 * page swaps to the new Centre client.
 */
import {
  getUser,
  listInbox,
  listMessages,
  listIncomingContactRequests,
  listIncomingQuotesForOwner,
  listRecentMentionsForUser,
} from '@/lib/data/store';
import { listSubscribingFeed } from '@/lib/live/store';
import { getOrCreateVisitor } from '@/lib/session/session';
import NotificationsCentreClient from '@/components/NotificationsCentreClient';
import type {
  NotifMessageRow,
  NotifContactRequestRow,
  NotifShopMessageRow,
  NotifFeedMentionRow,
  NotifCreatorUpdateRow,
} from '@/components/NotificationsCentreClient';

export const dynamic = 'force-dynamic';

/** Must match /api/notifications/centre — both surfaces share the
 *  same rolling window so the first paint and the first poll agree. */
const EVENT_STREAM_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

export default async function InboxPage() {
  const me = await getOrCreateVisitor();
  const windowStart = new Date(Date.now() - EVENT_STREAM_WINDOW_MS).toISOString();

  // Same aggregation the /api/notifications/centre polling endpoint
  // uses — kept identical on purpose so the first render matches the
  // first poll response exactly (no flash of wrong count).

  // ─── Messages ───
  const conversations = await listInbox(me.id);
  const messages: NotifMessageRow[] = [];
  for (const c of conversations) {
    const msgs = await listMessages(c.id);
    let unreadCount = 0;
    let newest: { createdAt: string; body: string } | null = null;
    for (const m of msgs) {
      if (m.senderUserId === me.id) continue;
      if (m.readAt) continue;
      unreadCount += 1;
      if (!newest || m.createdAt > newest.createdAt) {
        newest = { createdAt: m.createdAt, body: m.body };
      }
    }
    if (unreadCount === 0) continue;
    const otherId = c.ownerUserId === me.id ? c.visitorUserId : c.ownerUserId;
    const other = await getUser(otherId);
    messages.push({
      conversationId: c.id,
      other: other
        ? { nexId: other.nexId, displayName: other.displayName, state: other.state }
        : null,
      unreadCount,
      preview: (newest?.body ?? c.firstMessagePreview ?? '').slice(0, 140),
      occurredAt: newest?.createdAt ?? c.lastMessageAt,
    });
  }

  // ─── Contact requests ───
  const incoming = await listIncomingContactRequests(me.id);
  const contactRequests: NotifContactRequestRow[] = incoming.map((row) => ({
    invitationId: row.invitation.id,
    requester: {
      nexId: row.requester.nexId,
      displayName: row.requester.displayName,
      state: row.requester.state,
    },
    occurredAt: row.invitation.createdAt,
  }));

  // ─── Shop messages (incoming quote requests, status='submitted') ───
  const quotes = await listIncomingQuotesForOwner(me.id);
  const shopMessages: NotifShopMessageRow[] = [];
  for (const q of quotes) {
    const buyer = q.visitorUserId ? await getUser(q.visitorUserId) : null;
    shopMessages.push({
      quoteId: q.id,
      reference: q.reference,
      conversationId: q.conversationId,
      customerName: q.customer?.fullName ?? buyer?.displayName ?? 'Unknown buyer',
      customerHandle: buyer?.nexId ?? '',
      preview: (q.customerMessage ?? '').slice(0, 140),
      itemCount: q.items?.length ?? 0,
      subtotalMinor: q.subtotalMinor,
      currency: q.currency,
      occurredAt: q.createdAt,
    });
  }

  // ─── Feed mentions (last 7 days) ───
  const mentions = await listRecentMentionsForUser(me.id, windowStart);
  const feedMentions: NotifFeedMentionRow[] = [];
  for (const m of mentions) {
    const author = await getUser(m.byUserId);
    feedMentions.push({
      mentionId: m.id,
      statusId: m.statusId,
      byUser: author
        ? { nexId: author.nexId, displayName: author.displayName, state: author.state }
        : null,
      occurredAt: m.createdAt,
    });
  }

  // ─── Creator updates (posts from followed creators, last 7 days) ───
  const creatorUpdates: NotifCreatorUpdateRow[] = [];
  try {
    const feedPosts = await listSubscribingFeed(me.id, { limit: 30 });
    for (const p of feedPosts) {
      const when = p.publishedAt ?? p.createdAt;
      if (when < windowStart) continue;
      const creator = await getUser(p.creatorUserId);
      creatorUpdates.push({
        postId: p.id,
        creator: creator
          ? { nexId: creator.nexId, displayName: creator.displayName, state: creator.state }
          : null,
        caption: (p.caption ?? '').slice(0, 140),
        occurredAt: when,
      });
    }
  } catch {
    // Matches the defensive pattern in the centre API route — a live
    // store problem must not blow up the whole Notifications Centre.
  }

  return (
    <NotificationsCentreClient
      me={{
        id: me.id,
        nexId: me.nexId,
        displayName: me.displayName,
        state: me.state,
      }}
      messages={messages}
      contactRequests={contactRequests}
      shopMessages={shopMessages}
      feedMentions={feedMentions}
      creatorUpdates={creatorUpdates}
    />
  );
}
