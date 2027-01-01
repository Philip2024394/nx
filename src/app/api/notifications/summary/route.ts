/**
 * GET /api/notifications/summary
 *
 * Single authoritative source for the unread-notification count shown
 * in the footer red pill AND the Notifications Centre header. Sums the
 * three honestly-countable real producers:
 *
 *   • unreadMessages        — messages addressed TO the caller with
 *                             `read_at` still null (existing semantics
 *                             from /api/inbox + computeUnread).
 *   • pendingContactRequests — incoming contact invitations where the
 *                             caller is the recipient and status is
 *                             still 'pending' (same source that feeds
 *                             /api/contacts/unread).
 *   • unreadShopMessages    — quote requests addressed to the caller
 *                             (as shop owner) whose status is still
 *                             'submitted'. The status transitions to
 *                             'viewed' when the owner opens the
 *                             notification, so the count is bounded.
 *
 * Why only these three in the pill: the Notifications Centre also
 * surfaces Feed Updates (status mentions of the caller) and Creators
 * (recent posts from creators the caller follows). Both of those are
 * event streams without a server-side readAt, so the Centre tracks
 * them with a per-device localStorage watermark rather than including
 * them in the pill — this keeps the pill authoritative against the
 * database and prevents inflation.
 *
 * Shape:
 *   {
 *     unreadMessages:         number,
 *     pendingContactRequests: number,
 *     unreadShopMessages:     number,
 *     total:                  number  // sum — the footer pill number
 *   }
 *
 * Authorisation: HMAC session; caller only sees their own counts.
 * No cross-user disclosure — the underlying store calls are scoped by
 * the caller's user id.
 *
 * Cache policy: `no-store` — staleness directly shows as a wrong
 * badge count.
 */
import 'server-only';
import { NextResponse } from 'next/server';
import { getOrCreateVisitor } from '@/lib/session/session';
import {
  listInbox,
  listMessages,
  listIncomingContactRequests,
  listIncomingQuotesForOwner,
} from '@/lib/data/store';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET() {
  const me = await getOrCreateVisitor();

  // Unread messages = sum across conversations of messages whose
  // sender is NOT me and whose readAt is still null. Matches the
  // InboxClient.computeUnread() semantics exactly so the Centre
  // badge and per-thread badges cannot drift.
  const conversations = await listInbox(me.id);
  let unreadMessages = 0;
  for (const c of conversations) {
    const messages = await listMessages(c.id);
    for (const m of messages) {
      if (m.senderUserId === me.id) continue;
      if (m.readAt) continue;
      unreadMessages += 1;
    }
  }

  // Pending incoming contact requests — one row per real pending
  // invitation where the caller is the recipient.
  const incoming = await listIncomingContactRequests(me.id);
  const pendingContactRequests = incoming.length;

  // Shop Messages = quote requests submitted to the caller's shop
  // that the caller has not yet opened. 'viewed' transition happens
  // when /api/shop/quotes/[id]/viewed is called from the Centre, so
  // this number tracks real buyer activity rather than outstanding.
  const quotes = await listIncomingQuotesForOwner(me.id);
  const unreadShopMessages = quotes.length;

  const total = unreadMessages + pendingContactRequests + unreadShopMessages;

  return NextResponse.json(
    {
      unreadMessages,
      pendingContactRequests,
      unreadShopMessages,
      total,
    },
    { headers: { 'cache-control': 'no-store, max-age=0' } },
  );
}
