/**
 * GET /api/notifications/centre
 *
 * The full payload behind the Notifications Centre surface at /inbox.
 * Returns five real notification producers in the shape the client
 * renders directly:
 *
 *   {
 *     messages:        NotifMessageRow[],      // DB-backed unread
 *     contactRequests: NotifContactRequestRow[],// DB-backed pending
 *     shopMessages:    NotifShopMessageRow[],  // DB-backed unread (quote.status='submitted')
 *     feedMentions:    NotifFeedMentionRow[],  // event stream, last 7d
 *     creatorUpdates:  NotifCreatorUpdateRow[],// event stream, last 7d
 *   }
 *
 * Counts here MUST stay identical to /api/notifications/summary for
 * the three DB-backed categories (messages / contactRequests /
 * shopMessages). The two event-stream categories (feedMentions,
 * creatorUpdates) do NOT feed the pill — see summary/route.ts for
 * the reasoning.
 *
 * Authorisation: HMAC session; only the caller's own conversations,
 * invitations, quotes, mentions and subscribed-creator feed are
 * returned. No cross-user disclosure.
 */
import 'server-only';
import { NextResponse } from 'next/server';
import { getOrCreateVisitor } from '@/lib/session/session';
import {
  getUser,
  listInbox,
  listMessages,
  listIncomingContactRequests,
  listIncomingQuotesForOwner,
  listRecentMentionsForUser,
} from '@/lib/data/store';
import { listSubscribingFeed } from '@/lib/live/store';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Rolling window for event-stream categories (Feed Updates, Creators).
 *  Chosen so the count has natural decay without a server-side readAt —
 *  events older than this age out of the Centre automatically. */
const EVENT_STREAM_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

export async function GET() {
  const me = await getOrCreateVisitor();
  const windowStart = new Date(Date.now() - EVENT_STREAM_WINDOW_MS).toISOString();

  // ─── Messages — one row per conversation with unread-to-me activity.
  const conversations = await listInbox(me.id);
  const messageRows = [];
  for (const c of conversations) {
    const messages = await listMessages(c.id);
    let unreadCount = 0;
    let newest: { createdAt: string; body: string } | null = null;
    for (const m of messages) {
      if (m.senderUserId === me.id) continue;
      if (m.readAt) continue;
      unreadCount += 1;
      if (!newest || m.createdAt > newest.createdAt) {
        newest = { createdAt: m.createdAt, body: m.body };
      }
    }
    if (unreadCount === 0) continue;
    const otherId =
      c.ownerUserId === me.id ? c.visitorUserId : c.ownerUserId;
    const other = await getUser(otherId);
    messageRows.push({
      conversationId: c.id,
      other: other
        ? { nexId: other.nexId, displayName: other.displayName, state: other.state }
        : null,
      unreadCount,
      preview: (newest?.body ?? c.firstMessagePreview ?? '').slice(0, 140),
      occurredAt: newest?.createdAt ?? c.lastMessageAt,
    });
  }

  // ─── Contact requests — pending incoming only.
  const incoming = await listIncomingContactRequests(me.id);
  const contactRequestRows = incoming.map((row) => ({
    invitationId: row.invitation.id,
    requester: {
      nexId: row.requester.nexId,
      displayName: row.requester.displayName,
      state: row.requester.state,
    },
    occurredAt: row.invitation.createdAt,
  }));

  // ─── Shop messages — quote requests submitted to the caller's shop
  // that have not yet been opened. Real, bounded, DB-backed.
  const quotes = await listIncomingQuotesForOwner(me.id);
  const shopMessageRows = [];
  for (const q of quotes) {
    const buyer = q.visitorUserId ? await getUser(q.visitorUserId) : null;
    shopMessageRows.push({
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

  // ─── Feed updates — @mentions of the caller in the last 7 days.
  // No server-side readAt — the client applies a per-device watermark
  // (localStorage) to compute the "new since last seen" badge.
  const mentions = await listRecentMentionsForUser(me.id, windowStart);
  const feedMentionRows = [];
  for (const m of mentions) {
    const author = await getUser(m.byUserId);
    feedMentionRows.push({
      mentionId: m.id,
      statusId: m.statusId,
      byUser: author
        ? { nexId: author.nexId, displayName: author.displayName, state: author.state }
        : null,
      occurredAt: m.createdAt,
    });
  }

  // ─── Creator updates — recent published posts from creators the
  // caller follows (existing listSubscribingFeed helper). Windowed to
  // the last 7 days so the count decays naturally.
  let creatorUpdateRows: Array<{
    postId: string;
    creator: { nexId: string; displayName: string; state: string } | null;
    caption: string;
    occurredAt: string;
  }> = [];
  try {
    const feedPosts = await listSubscribingFeed(me.id, { limit: 30 });
    for (const p of feedPosts) {
      const when = p.publishedAt ?? p.createdAt;
      if (when < windowStart) continue;
      const creator = await getUser(p.creatorUserId);
      creatorUpdateRows.push({
        postId: p.id,
        creator: creator
          ? { nexId: creator.nexId, displayName: creator.displayName, state: creator.state }
          : null,
        caption: (p.caption ?? '').slice(0, 140),
        occurredAt: when,
      });
    }
  } catch {
    // listSubscribingFeed throws only on store corruption; degrade to
    // an empty list rather than breaking the whole Centre payload.
    creatorUpdateRows = [];
  }

  return NextResponse.json(
    {
      messages: messageRows,
      contactRequests: contactRequestRows,
      shopMessages: shopMessageRows,
      feedMentions: feedMentionRows,
      creatorUpdates: creatorUpdateRows,
    },
    { headers: { 'cache-control': 'no-store, max-age=0' } },
  );
}
