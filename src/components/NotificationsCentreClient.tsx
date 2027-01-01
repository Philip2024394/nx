'use client';
/**
 * NotificationsCentreClient — the redesigned /inbox destination.
 *
 * What this is: a read-model Notifications Centre built on top of the
 * existing notification producers (conversations + pending contact
 * invitations). No new database tables, no fabricated counts.
 *
 * Why it is not a chat UI: the original InboxClient — which doubles
 * as the PersonalDestination Chat embed — is untouched and continues
 * to serve the chat experience. This Centre is a distinct surface
 * that *summarises* activity and routes the user onward. When a user
 * taps a Messages notification we deep-link to `/?thread=<id>` so the
 * persistent Chat tab opens the thread; the Centre never duplicates
 * the chat bubble UI.
 *
 * Sources (owner decision on this task):
 *   • Contact Requests — real, from listIncomingContactRequests.
 *   • Messages         — real, per-conversation unread count from
 *                         listInbox + listMessages (senderUserId != me
 *                         AND readAt == null).
 *   • Everything else  — empty state with an honest "no activity"
 *                         card. We do NOT invent producers.
 *
 * Synchronisation with the footer pill: any mutation (mark-one,
 * mark-all, accept, decline) dispatches the NOTIFICATIONS_REFRESH
 * DOM event so both this Centre's header count and the footer pill
 * refetch /api/notifications/summary immediately.
 */
import Link from 'next/link';
import { useEffect, useMemo, useState, useTransition, type ReactNode } from 'react';
import NotificationsUnreadPill, {
  dispatchNotificationsRefresh,
} from '@/components/NotificationsUnreadPill';

/* ───────────────── Types hydrated by the server page ─────────────── */

export interface MeLite {
  id: string;
  nexId: string;
  displayName: string;
  state: string;
}

export interface NotifMessageRow {
  /** Source conversation. */
  conversationId: string;
  /** Other participant — the sender of the unread message(s). */
  other: { nexId: string; displayName: string; state: string } | null;
  /** Count of messages from `other` with readAt == null. */
  unreadCount: number;
  /** Preview of the most recent unread message from `other`, if any. */
  preview: string;
  /** ISO timestamp of the newest unread message — drives ordering. */
  occurredAt: string;
}

export interface NotifContactRequestRow {
  invitationId: string;
  requester: { nexId: string; displayName: string; state: string } | null;
  /** ISO createdAt. */
  occurredAt: string;
}

export interface NotifShopMessageRow {
  quoteId: string;
  reference: string;
  /** Conversation the quote rides on — tapping deep-links to chat. */
  conversationId: string;
  customerName: string;
  customerHandle: string;
  preview: string;
  itemCount: number;
  subtotalMinor: number;
  currency: string;
  /** ISO createdAt of the quote request. */
  occurredAt: string;
}

export interface NotifFeedMentionRow {
  mentionId: string;
  /** Status post the caller was mentioned in — tapping opens /live/:id. */
  statusId: string;
  byUser: { nexId: string; displayName: string; state: string } | null;
  occurredAt: string;
}

export interface NotifCreatorUpdateRow {
  postId: string;
  creator: { nexId: string; displayName: string; state: string } | null;
  caption: string;
  occurredAt: string;
}

export interface CentreProps {
  me: MeLite;
  messages: NotifMessageRow[];
  contactRequests: NotifContactRequestRow[];
  shopMessages: NotifShopMessageRow[];
  feedMentions: NotifFeedMentionRow[];
  creatorUpdates: NotifCreatorUpdateRow[];
}

/* ───────────────── Category model ────────────────────────────────── */

type CategoryKey =
  | 'all'
  | 'contact-requests'
  | 'shop-messages'
  | 'feed'
  | 'creators'
  | 'community'
  | 'messages'
  | 'shop-activity'
  | 'admin'
  | 'other';

interface CategoryDef {
  key: CategoryKey;
  label: string;
  short: string;
  icon: (active: boolean) => ReactNode;
  implemented: boolean; // false → empty-state only
  emptyCopy: string;
}

const CATEGORIES: readonly CategoryDef[] = [
  {
    key: 'contact-requests',
    label: 'Contact Requests',
    short: 'Requests',
    icon: (a) => <UserPlusIcon active={a} />,
    implemented: true,
    emptyCopy: 'No new contact requests.',
  },
  {
    key: 'shop-messages',
    label: 'Shop Messages',
    short: 'Shop msgs',
    icon: (a) => <StoreMessageIcon active={a} />,
    implemented: true,
    emptyCopy: 'No new quote requests for your shop.',
  },
  {
    key: 'feed',
    label: 'Feed Updates',
    short: 'Feed',
    icon: (a) => <HeartIcon active={a} />,
    implemented: true,
    emptyCopy: 'No recent mentions of you on NEX Live.',
  },
  {
    key: 'creators',
    label: 'Creators',
    short: 'Creators',
    icon: (a) => <SparkleIcon active={a} />,
    implemented: true,
    emptyCopy: 'No recent posts from creators you follow.',
  },
  {
    key: 'community',
    label: 'Community',
    short: 'Community',
    icon: (a) => <PeopleIcon active={a} />,
    implemented: false,
    emptyCopy: 'Community notifications will appear here when groups go live.',
  },
  {
    key: 'messages',
    label: 'Messages',
    short: 'Messages',
    icon: (a) => <ChatIcon active={a} />,
    implemented: true,
    emptyCopy: 'You are all caught up. No unread messages.',
  },
  {
    key: 'shop-activity',
    label: 'Shop Activity',
    short: 'Shop',
    icon: (a) => <BagIcon active={a} />,
    implemented: false,
    emptyCopy: 'Shop orders and product activity are not yet surfaced here.',
  },
  {
    key: 'admin',
    label: 'Admin & System',
    short: 'Admin',
    icon: (a) => <ShieldIcon active={a} />,
    implemented: false,
    emptyCopy: 'No admin or system notices.',
  },
  {
    key: 'other',
    label: 'Other',
    short: 'Other',
    icon: (a) => <DotsIcon active={a} />,
    implemented: false,
    emptyCopy: 'Nothing else to show right now.',
  },
];

/* ───────────────── Top-level Notifications Centre ────────────────── */

type ActivityItem =
  | { kind: 'message'; row: NotifMessageRow }
  | { kind: 'contact-request'; row: NotifContactRequestRow }
  | { kind: 'shop-message'; row: NotifShopMessageRow }
  | { kind: 'feed-mention'; row: NotifFeedMentionRow }
  | { kind: 'creator-update'; row: NotifCreatorUpdateRow };

/** Per-device watermark keys for the two event-stream categories that
 *  have no server-side readAt. Written to localStorage when the user
 *  selects the category so the "unseen since" badge clears locally. */
const WATERMARK_KEY_FEED = 'nx:notif:feed-lastseen';
const WATERMARK_KEY_CREATORS = 'nx:notif:creators-lastseen';

function readWatermark(key: string): string {
  if (typeof window === 'undefined') return '';
  try {
    return window.localStorage.getItem(key) ?? '';
  } catch {
    return '';
  }
}
function writeWatermark(key: string, iso: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, iso);
  } catch {
    /* quota / private mode — badge just won't clear persistently */
  }
}

export default function NotificationsCentreClient({
  me: _me,
  messages: initialMessages,
  contactRequests: initialRequests,
  shopMessages: initialShopMessages,
  feedMentions: initialFeedMentions,
  creatorUpdates: initialCreatorUpdates,
}: CentreProps) {
  const [messages, setMessages] = useState(initialMessages);
  const [requests, setRequests] = useState(initialRequests);
  const [shopMessages, setShopMessages] = useState(initialShopMessages);
  const [feedMentions, setFeedMentions] = useState(initialFeedMentions);
  const [creatorUpdates, setCreatorUpdates] = useState(initialCreatorUpdates);
  const [feedWatermark, setFeedWatermark] = useState<string>('');
  const [creatorsWatermark, setCreatorsWatermark] = useState<string>('');
  const [selected, setSelected] = useState<CategoryKey>('all');
  const [isPending, startTransition] = useTransition();
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // Hydrate per-device watermarks on mount so SSR paints the unseen
  // count, then the client corrects it.
  useEffect(() => {
    setFeedWatermark(readWatermark(WATERMARK_KEY_FEED));
    setCreatorsWatermark(readWatermark(WATERMARK_KEY_CREATORS));
  }, []);

  // ── Live refresh: whenever anything calls dispatchNotificationsRefresh
  //    (or the tab regains focus) we refetch the snapshot. This keeps the
  //    Centre, the footer pill, and any other mounted pill synchronised.
  useEffect(() => {
    let cancelled = false;

    async function refetch() {
      try {
        const r = await fetch('/api/notifications/centre', {
          credentials: 'include',
          cache: 'no-store',
        });
        if (!r.ok || cancelled) return;
        const data = (await r.json()) as {
          messages: NotifMessageRow[];
          contactRequests: NotifContactRequestRow[];
          shopMessages: NotifShopMessageRow[];
          feedMentions: NotifFeedMentionRow[];
          creatorUpdates: NotifCreatorUpdateRow[];
        };
        if (cancelled) return;
        setMessages(data.messages ?? []);
        setRequests(data.contactRequests ?? []);
        setShopMessages(data.shopMessages ?? []);
        setFeedMentions(data.feedMentions ?? []);
        setCreatorUpdates(data.creatorUpdates ?? []);
      } catch {
        // Silent — the last known snapshot stays on screen.
      }
    }

    const onRefresh = () => { void refetch(); };
    const onFocus = () => { void refetch(); };
    window.addEventListener('nx:notifications-refresh', onRefresh);
    window.addEventListener('focus', onFocus);
    const poll = setInterval(refetch, 30_000);

    return () => {
      cancelled = true;
      window.removeEventListener('nx:notifications-refresh', onRefresh);
      window.removeEventListener('focus', onFocus);
      clearInterval(poll);
    };
  }, []);

  /* ── Counts per category ──
     Messages / Contact Requests / Shop Messages are DB-backed — the
     count is the raw row length. Feed / Creators are event streams
     without a server readAt, so their badge = "rows newer than this
     device's watermark". Community / Shop Activity / Admin / Other
     stay at zero until producers exist. */
  const counts = useMemo(() => {
    const newerThan = (iso: string, since: string) => !since || iso > since;
    const unseenFeed = feedMentions.filter((r) =>
      newerThan(r.occurredAt, feedWatermark),
    ).length;
    const unseenCreators = creatorUpdates.filter((r) =>
      newerThan(r.occurredAt, creatorsWatermark),
    ).length;
    const m: Record<CategoryKey, number> = {
      all: 0,
      'contact-requests': requests.length,
      'shop-messages': shopMessages.length,
      feed: unseenFeed,
      creators: unseenCreators,
      community: 0,
      messages: messages.reduce((a, r) => a + r.unreadCount, 0),
      'shop-activity': 0,
      admin: 0,
      other: 0,
    };
    // "All" = sum of everything the user can take action on. Feed/
    // Creators are included so tapping "All" shows the complete feed.
    m.all =
      m['contact-requests'] +
      m.messages +
      m['shop-messages'] +
      m.feed +
      m.creators;
    return m;
  }, [
    messages,
    requests,
    shopMessages,
    feedMentions,
    creatorUpdates,
    feedWatermark,
    creatorsWatermark,
  ]);

  /* ── Activity feed: merge real items, sort newest first ── */
  const activity: ActivityItem[] = useMemo(() => {
    const items: ActivityItem[] = [];
    for (const r of requests) items.push({ kind: 'contact-request', row: r });
    for (const r of messages) items.push({ kind: 'message', row: r });
    for (const r of shopMessages) items.push({ kind: 'shop-message', row: r });
    for (const r of feedMentions) items.push({ kind: 'feed-mention', row: r });
    for (const r of creatorUpdates) items.push({ kind: 'creator-update', row: r });
    items.sort((a, b) =>
      getItemTime(b).localeCompare(getItemTime(a)),
    );
    return items;
  }, [messages, requests, shopMessages, feedMentions, creatorUpdates]);

  const filteredActivity = useMemo(() => {
    if (selected === 'all') return activity;
    if (selected === 'contact-requests') {
      return activity.filter((i) => i.kind === 'contact-request');
    }
    if (selected === 'messages') {
      return activity.filter((i) => i.kind === 'message');
    }
    if (selected === 'shop-messages') {
      return activity.filter((i) => i.kind === 'shop-message');
    }
    if (selected === 'feed') {
      return activity.filter((i) => i.kind === 'feed-mention');
    }
    if (selected === 'creators') {
      return activity.filter((i) => i.kind === 'creator-update');
    }
    return []; // unimplemented categories always empty
  }, [activity, selected]);

  /* ── Viewing Feed / Creators clears their unseen badge on this
     device. We fire this on category select so the tile badge decays
     when the user actually looks at the list. */
  useEffect(() => {
    if (selected === 'feed') {
      const newest = feedMentions[0]?.occurredAt;
      if (newest && (!feedWatermark || newest > feedWatermark)) {
        writeWatermark(WATERMARK_KEY_FEED, newest);
        setFeedWatermark(newest);
      }
    }
    if (selected === 'creators') {
      const newest = creatorUpdates[0]?.occurredAt;
      if (newest && (!creatorsWatermark || newest > creatorsWatermark)) {
        writeWatermark(WATERMARK_KEY_CREATORS, newest);
        setCreatorsWatermark(newest);
      }
    }
  }, [selected, feedMentions, creatorUpdates, feedWatermark, creatorsWatermark]);

  /* ── Actions ── */
  async function markAllAsRead() {
    const conversationsToFlip = messages.filter((m) => m.unreadCount > 0);
    if (conversationsToFlip.length === 0) return;
    setErrorBanner(null);
    startTransition(async () => {
      const results = await Promise.all(
        conversationsToFlip.map((row) =>
          fetch(`/api/conversations/${row.conversationId}/read`, {
            method: 'POST',
            credentials: 'include',
            cache: 'no-store',
          })
            .then((r) => r.ok)
            .catch(() => false),
        ),
      );
      const failed = results.filter((ok) => !ok).length;
      if (failed > 0) {
        setErrorBanner(
          `Could not mark ${failed} of ${conversationsToFlip.length} conversation${conversationsToFlip.length === 1 ? '' : 's'} as read. Retry?`,
        );
      }
      // Clear unread counts optimistically for successes (best effort — a
      // refetch will reconcile in the next breath).
      setMessages((prev) =>
        prev.map((m) => (m.unreadCount > 0 ? { ...m, unreadCount: 0 } : m)),
      );
      dispatchNotificationsRefresh();
    });
  }

  async function markShopQuoteViewed(quoteId: string) {
    // Optimistic removal so the tile badge clears immediately. A
    // failed POST leaves the row visible on next poll, so we don't
    // surface an error banner for this best-effort transition.
    setShopMessages((prev) => prev.filter((r) => r.quoteId !== quoteId));
    try {
      await fetch(`/api/shop/quotes/${quoteId}/viewed`, {
        method: 'POST',
        credentials: 'include',
        cache: 'no-store',
      });
    } catch {
      /* swallow — next refetch reconciles */
    }
    dispatchNotificationsRefresh();
  }

  async function markConversationRead(conversationId: string) {
    setErrorBanner(null);
    try {
      const r = await fetch(`/api/conversations/${conversationId}/read`, {
        method: 'POST',
        credentials: 'include',
        cache: 'no-store',
      });
      if (!r.ok) {
        setErrorBanner('Could not mark this conversation as read.');
        return;
      }
      setMessages((prev) =>
        prev.map((m) =>
          m.conversationId === conversationId ? { ...m, unreadCount: 0 } : m,
        ),
      );
      dispatchNotificationsRefresh();
    } catch {
      setErrorBanner('Network error — retry in a moment.');
    }
  }

  async function handleRequest(invitationId: string, action: 'accept' | 'reject') {
    setErrorBanner(null);
    try {
      const r = await fetch(`/api/contacts/requests/${invitationId}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      if (!r.ok) {
        setErrorBanner(
          action === 'accept'
            ? 'Could not accept this request. Try again.'
            : 'Could not decline this request. Try again.',
        );
        return;
      }
      setRequests((prev) => prev.filter((req) => req.invitationId !== invitationId));
      dispatchNotificationsRefresh();
    } catch {
      setErrorBanner('Network error — retry in a moment.');
    }
  }

  const totalUnread = counts.all;

  /* ── Render ── */
  return (
    <main className="relative min-h-full w-full text-white overflow-hidden">
      {/* NX canonical wallpaper layer — the same `/nex-wallpaper-phone.png`
          asset every themed NX surface uses (Call Centre, Directory,
          Support, Settings, Link Page). Keeps the Notifications Centre
          visually continuous with the rest of the app. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage: "url('/nex-wallpaper-phone.png?v=2')",
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          backgroundRepeat: 'no-repeat',
        }}
      />
      {/* Dark scrim — the exact gradient used by CallCentreHubClient so
          the hero copy and tiles read with enough contrast over the
          photo while the skyline still shows through. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/15 via-black/35 to-black/75"
      />
      {/* A subtle brand-toned glow behind the header so the Notifications
          identity still feels distinct — tuned to brand-500 (#FF7200),
          the NX orange, rather than an ad-hoc colour. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-16 left-1/2 h-60 w-[120%] -translate-x-1/2 rounded-full bg-brand-500/15 blur-3xl"
      />

      <div className="relative z-10">
        {/* ── Header ── */}
        <header className="px-5 pt-6 pb-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-3">
                <h1 className="text-[28px] font-bold leading-none tracking-tight text-white">
                  Notifications
                </h1>
                <NotificationsUnreadPill variant="header" />
              </div>
              <p className="mt-1.5 text-sm text-white/70">
                Everything happening across your NEX world.
              </p>
            </div>

            <Link
              href="/me"
              aria-label="Notification preferences"
              className="shrink-0 grid h-9 w-9 place-items-center rounded-full bg-black/55 ring-1 ring-brand-500/40 text-white/80 hover:bg-black/70 hover:text-white hover:ring-brand-500/60 transition"
            >
              <GearIcon />
            </Link>
          </div>

          <div className="mt-4 flex items-center gap-2">
            <button
              type="button"
              onClick={markAllAsRead}
              disabled={isPending || counts.messages === 0}
              className="inline-flex items-center gap-1.5 rounded-full bg-brand-500 px-4 py-1.5 text-xs font-semibold text-white shadow-[0_4px_12px_rgba(255,114,0,0.4)] hover:bg-brand-600 active:translate-y-px transition disabled:opacity-60 disabled:cursor-not-allowed disabled:hover:bg-brand-500"
            >
              <CheckIcon />
              {isPending ? 'Marking…' : 'Mark all as read'}
            </button>
            {totalUnread === 0 && (
              <span className="text-xs text-white/55">You&rsquo;re all caught up.</span>
            )}
          </div>

          {errorBanner && (
            <div
              role="alert"
              className="mt-3 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-200"
            >
              {errorBanner}
            </div>
          )}
        </header>

        {/* ── Category dashboard ── */}
        <section
          aria-label="Notification categories"
          className="px-5"
        >
          <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-5">
            <CategoryTile
              def={{
                key: 'all',
                label: 'All',
                short: 'All',
                icon: (a) => <SparkAllIcon active={a} />,
                implemented: true,
                emptyCopy: '',
              }}
              count={counts.all}
              active={selected === 'all'}
              onSelect={() => setSelected('all')}
            />
            {CATEGORIES.map((def) => (
              <CategoryTile
                key={def.key}
                def={def}
                count={counts[def.key]}
                active={selected === def.key}
                onSelect={() => setSelected(def.key)}
              />
            ))}
          </div>
        </section>

        {/* ── Activity feed ── */}
        <section className="mt-5 px-3">
          <div className="rounded-3xl bg-white/[0.035] ring-1 ring-inset ring-white/10 backdrop-blur-sm">
            <div className="flex items-center justify-between px-4 pt-3 pb-2">
              <h2 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-white/60">
                {selected === 'all'
                  ? 'Recent activity'
                  : CATEGORIES.find((c) => c.key === selected)?.label ?? 'Activity'}
              </h2>
              <span className="text-[11px] text-white/45 tabular-nums">
                {filteredActivity.length === 0 ? '0 items' : `${filteredActivity.length} item${filteredActivity.length === 1 ? '' : 's'}`}
              </span>
            </div>

            {renderFeed({
              selected,
              filteredActivity,
              onOpenConversation: markConversationRead,
              onOpenShopQuote: markShopQuoteViewed,
              onAccept: (id) => handleRequest(id, 'accept'),
              onDecline: (id) => handleRequest(id, 'reject'),
            })}
          </div>
        </section>
      </div>
    </main>
  );
}

/* ───────────────── Feed renderer ─────────────────────────────────── */

function renderFeed({
  selected,
  filteredActivity,
  onOpenConversation,
  onOpenShopQuote,
  onAccept,
  onDecline,
}: {
  selected: CategoryKey;
  filteredActivity: ActivityItem[];
  onOpenConversation: (conversationId: string) => void;
  onOpenShopQuote: (quoteId: string) => void;
  onAccept: (invitationId: string) => void;
  onDecline: (invitationId: string) => void;
}) {
  // Fully-wired categories render real rows; unwired categories fall
  // back to an honest empty state.
  const WIRED: CategoryKey[] = [
    'all',
    'messages',
    'contact-requests',
    'shop-messages',
    'feed',
    'creators',
  ];
  if (!WIRED.includes(selected)) {
    const def = CATEGORIES.find((c) => c.key === selected);
    return (
      <EmptyState
        title={def?.label ?? 'Coming soon'}
        copy={def?.emptyCopy ?? 'No activity to show.'}
        subcopy="This category is ready to receive notifications as soon as the underlying producer is wired up."
      />
    );
  }

  if (filteredActivity.length === 0) {
    const copy =
      selected === 'messages'
        ? 'You are all caught up. No unread messages.'
        : selected === 'contact-requests'
          ? 'No new contact requests.'
          : selected === 'shop-messages'
            ? 'No new quote requests for your shop.'
            : selected === 'feed'
              ? 'No recent mentions of you on NEX Live.'
              : selected === 'creators'
                ? 'No recent posts from creators you follow.'
                : 'Nothing new right now.';
    return (
      <EmptyState
        title="All caught up"
        copy={copy}
        subcopy="When activity arrives it will appear here in real time."
      />
    );
  }

  // Group by date bucket.
  const groups = groupByDate(filteredActivity);

  return (
    <ul className="divide-y divide-white/[0.06] px-2 pb-3">
      {groups.map((g) => (
        <li key={g.label} className="pt-2">
          <div className="px-2 py-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-white/40">
            {g.label}
          </div>
          <ul className="space-y-1.5">
            {g.items.map((item) => (
              <li key={itemKey(item)}>
                {item.kind === 'message' ? (
                  <MessageRow row={item.row} onOpen={onOpenConversation} />
                ) : item.kind === 'contact-request' ? (
                  <ContactRequestRow
                    row={item.row}
                    onAccept={() => onAccept(item.row.invitationId)}
                    onDecline={() => onDecline(item.row.invitationId)}
                  />
                ) : item.kind === 'shop-message' ? (
                  <ShopMessageRow row={item.row} onOpen={onOpenShopQuote} />
                ) : item.kind === 'feed-mention' ? (
                  <FeedMentionRow row={item.row} />
                ) : (
                  <CreatorUpdateRow row={item.row} />
                )}
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  );
}

/* ───────────────── Sub-components ────────────────────────────────── */

function CategoryTile({
  def,
  count,
  active,
  onSelect,
}: {
  def: CategoryDef;
  count: number;
  active: boolean;
  onSelect: () => void;
}) {
  const disabled = !def.implemented && count === 0 && def.key !== 'all';
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={active}
      className={[
        'group relative flex flex-col items-center justify-center rounded-2xl px-2 py-3 text-center transition outline-none border-2',
        'bg-gradient-to-b from-ink-700 via-ink-800 to-black',
        'shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_3px_10px_rgba(255,114,0,0.18)]',
        active
          ? 'border-brand-500 shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_6px_16px_rgba(255,114,0,0.45)]'
          : 'border-brand-500/35 hover:border-brand-500/70 hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.10),0_5px_14px_rgba(255,114,0,0.30)]',
        'focus-visible:ring-2 focus-visible:ring-brand-500/50',
      ].join(' ')}
    >
      <span
        className={[
          'grid h-9 w-9 place-items-center rounded-xl transition',
          active
            ? 'bg-brand-500 text-white shadow-[0_4px_12px_rgba(255,114,0,0.45)]'
            : 'bg-black/40 text-brand-400 group-hover:text-brand-300 ring-1 ring-brand-500/30',
        ].join(' ')}
      >
        {def.icon(active)}
      </span>
      <span
        className={[
          'mt-1.5 line-clamp-1 text-[11px] font-semibold leading-tight',
          active ? 'text-white' : 'text-white/80',
        ].join(' ')}
      >
        {def.short}
      </span>
      {count > 0 ? (
        <span
          aria-label={`${count} unread`}
          className="absolute -top-1 -right-1 inline-flex min-w-[20px] h-5 px-1.5 items-center justify-center rounded-full bg-red-600 text-white text-[10px] font-bold tabular-nums ring-2 ring-black/70"
        >
          {count > 99 ? '99+' : count}
        </span>
      ) : (
        !def.implemented && def.key !== 'all' && (
          <span
            aria-label="Not yet available"
            className="absolute -top-1 -right-1 inline-flex min-w-[20px] h-4 px-1.5 items-center justify-center rounded-full bg-white/10 text-white/50 text-[9px] font-semibold tracking-wide"
          >
            soon
          </span>
        )
      )}
      {disabled && <span className="sr-only">(no activity — category not yet wired)</span>}
    </button>
  );
}

function MessageRow({
  row,
  onOpen,
}: {
  row: NotifMessageRow;
  onOpen: (conversationId: string) => void;
}) {
  const name = row.other?.displayName ?? 'Unknown';
  const handle = row.other?.nexId ?? '';
  const isUnread = row.unreadCount > 0;
  const initials = name
    .split(/\s+/)
    .map((p) => p.charAt(0))
    .slice(0, 2)
    .join('')
    .toUpperCase();
  const href = `/?thread=${encodeURIComponent(row.conversationId)}`;
  return (
    <Link
      href={href}
      onClick={() => {
        if (isUnread) onOpen(row.conversationId);
      }}
      className={[
        'flex items-start gap-3 rounded-xl px-3 py-2.5 transition',
        isUnread
          ? 'bg-white/[0.06] hover:bg-white/[0.09]'
          : 'bg-transparent hover:bg-white/[0.04]',
      ].join(' ')}
    >
      <Avatar initials={initials} accent={isUnread} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className={`truncate text-sm font-semibold ${isUnread ? 'text-white' : 'text-white/80'}`}>
            {name}
          </span>
          {handle && (
            <span className="truncate text-[11px] text-white/45">@{handle}</span>
          )}
          {isUnread && (
            <span className="ml-auto inline-flex min-w-[18px] h-[18px] px-1 items-center justify-center rounded-full bg-red-600 text-[10px] font-bold text-white tabular-nums">
              {row.unreadCount > 99 ? '99+' : row.unreadCount}
            </span>
          )}
        </div>
        <p className={`mt-0.5 line-clamp-2 text-xs ${isUnread ? 'text-white/85' : 'text-white/55'}`}>
          {row.preview || (isUnread ? 'New message' : 'No preview')}
        </p>
        <time className="mt-1 block text-[10px] text-white/40">
          {relativeTime(row.occurredAt)}
        </time>
      </div>
    </Link>
  );
}

function ContactRequestRow({
  row,
  onAccept,
  onDecline,
}: {
  row: NotifContactRequestRow;
  onAccept: () => void;
  onDecline: () => void;
}) {
  const [busy, setBusy] = useState<'accept' | 'decline' | null>(null);
  const name = row.requester?.displayName ?? 'Unknown';
  const handle = row.requester?.nexId ?? '';
  const initials = name
    .split(/\s+/)
    .map((p) => p.charAt(0))
    .slice(0, 2)
    .join('')
    .toUpperCase();
  return (
    <div className="rounded-xl bg-gradient-to-br from-brand-500/15 via-ink-800/60 to-black/40 px-3 py-2.5 ring-1 ring-inset ring-brand-500/30">
      <div className="flex items-start gap-3">
        <Avatar initials={initials} accent />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="truncate text-sm font-semibold text-white">{name}</span>
            {handle && (
              <span className="truncate text-[11px] text-white/50">@{handle}</span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-white/75">
            Wants to connect with you on NEX.
          </p>
          <time className="mt-1 block text-[10px] text-white/40">
            {relativeTime(row.occurredAt)}
          </time>
        </div>
      </div>
      <div className="mt-2.5 flex items-center gap-2">
        <button
          type="button"
          disabled={busy !== null}
          onClick={() => {
            setBusy('accept');
            onAccept();
          }}
          className="inline-flex items-center justify-center rounded-full bg-brand-500 px-4 py-1.5 text-xs font-semibold text-white shadow-[0_4px_12px_rgba(255,114,0,0.4)] hover:bg-brand-600 active:translate-y-px transition disabled:opacity-60"
        >
          {busy === 'accept' ? 'Accepting…' : 'Accept'}
        </button>
        <button
          type="button"
          disabled={busy !== null}
          onClick={() => {
            setBusy('decline');
            onDecline();
          }}
          className="inline-flex items-center justify-center rounded-full bg-black/55 px-4 py-1.5 text-xs font-semibold text-white/85 ring-1 ring-inset ring-brand-500/40 hover:bg-black/70 hover:ring-brand-500/60 active:translate-y-px transition disabled:opacity-60"
        >
          {busy === 'decline' ? 'Declining…' : 'Decline'}
        </button>
      </div>
    </div>
  );
}

function ShopMessageRow({
  row,
  onOpen,
}: {
  row: NotifShopMessageRow;
  onOpen: (quoteId: string) => void;
}) {
  const initials = (row.customerName || 'NX')
    .split(/\s+/)
    .map((p) => p.charAt(0))
    .slice(0, 2)
    .join('')
    .toUpperCase();
  const href = `/?thread=${encodeURIComponent(row.conversationId)}`;
  const subtotal =
    typeof row.subtotalMinor === 'number' && row.subtotalMinor > 0
      ? (row.subtotalMinor / 100).toLocaleString(undefined, {
          style: 'currency',
          currency: row.currency || 'USD',
          maximumFractionDigits: 2,
        })
      : null;
  return (
    <Link
      href={href}
      onClick={() => onOpen(row.quoteId)}
      className="flex items-start gap-3 rounded-xl bg-white/[0.06] hover:bg-white/[0.09] px-3 py-2.5 transition ring-1 ring-inset ring-brand-500/20"
    >
      <Avatar initials={initials} accent />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="truncate text-sm font-semibold text-white">
            {row.customerName}
          </span>
          {row.customerHandle && (
            <span className="truncate text-[11px] text-white/45">@{row.customerHandle}</span>
          )}
          <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-brand-500/20 px-2 py-0.5 text-[10px] font-semibold text-brand-300 ring-1 ring-brand-500/40">
            New quote
          </span>
        </div>
        <p className="mt-0.5 line-clamp-2 text-xs text-white/85">
          {row.preview || `Requested a quote on ${row.itemCount} item${row.itemCount === 1 ? '' : 's'}.`}
        </p>
        <div className="mt-1 flex items-center gap-2 text-[10px] text-white/45">
          <span>#{row.reference}</span>
          {subtotal && <span>·</span>}
          {subtotal && <span className="tabular-nums">{subtotal}</span>}
          <span>·</span>
          <time>{relativeTime(row.occurredAt)}</time>
        </div>
      </div>
    </Link>
  );
}

function FeedMentionRow({ row }: { row: NotifFeedMentionRow }) {
  const name = row.byUser?.displayName ?? 'Someone';
  const handle = row.byUser?.nexId ?? '';
  const initials = name
    .split(/\s+/)
    .map((p) => p.charAt(0))
    .slice(0, 2)
    .join('')
    .toUpperCase();
  const href = `/live/${encodeURIComponent(row.statusId)}`;
  return (
    <Link
      href={href}
      className="flex items-start gap-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] px-3 py-2.5 transition"
    >
      <Avatar initials={initials} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="truncate text-sm font-semibold text-white">{name}</span>
          {handle && (
            <span className="truncate text-[11px] text-white/45">@{handle}</span>
          )}
          <span className="ml-auto text-[10px] font-semibold text-brand-300">
            mentioned you
          </span>
        </div>
        <p className="mt-0.5 line-clamp-2 text-xs text-white/70">
          You were tagged in a NEX Live status. Tap to view.
        </p>
        <time className="mt-1 block text-[10px] text-white/40">
          {relativeTime(row.occurredAt)}
        </time>
      </div>
    </Link>
  );
}

function CreatorUpdateRow({ row }: { row: NotifCreatorUpdateRow }) {
  const name = row.creator?.displayName ?? 'Creator';
  const handle = row.creator?.nexId ?? '';
  const initials = name
    .split(/\s+/)
    .map((p) => p.charAt(0))
    .slice(0, 2)
    .join('')
    .toUpperCase();
  const href = `/live/${encodeURIComponent(row.postId)}`;
  return (
    <Link
      href={href}
      className="flex items-start gap-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] px-3 py-2.5 transition"
    >
      <Avatar initials={initials} accent />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="truncate text-sm font-semibold text-white">{name}</span>
          {handle && (
            <span className="truncate text-[11px] text-white/45">@{handle}</span>
          )}
          <span className="ml-auto text-[10px] font-semibold text-brand-300">
            new post
          </span>
        </div>
        <p className="mt-0.5 line-clamp-2 text-xs text-white/75">
          {row.caption || 'Shared a new NEX Live post.'}
        </p>
        <time className="mt-1 block text-[10px] text-white/40">
          {relativeTime(row.occurredAt)}
        </time>
      </div>
    </Link>
  );
}

function Avatar({ initials, accent }: { initials: string; accent?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={[
        'grid h-10 w-10 shrink-0 place-items-center rounded-full text-sm font-bold text-white',
        accent
          ? 'bg-brand-500 ring-1 ring-brand-400/60 shadow-[0_4px_10px_rgba(255,114,0,0.4)]'
          : 'bg-black/40 ring-1 ring-brand-500/25',
      ].join(' ')}
    >
      {initials || '•'}
    </span>
  );
}

function EmptyState({
  title,
  copy,
  subcopy,
}: {
  title: string;
  copy: string;
  subcopy?: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
      <span
        aria-hidden="true"
        className="grid h-14 w-14 place-items-center rounded-full bg-gradient-to-br from-white/10 to-white/5 ring-1 ring-inset ring-white/10"
      >
        <CheckCircleIcon />
      </span>
      <h3 className="mt-3 text-sm font-semibold text-white">{title}</h3>
      <p className="mt-1 max-w-[28ch] text-xs text-white/60">{copy}</p>
      {subcopy && (
        <p className="mt-2 max-w-[32ch] text-[11px] text-white/40">{subcopy}</p>
      )}
    </div>
  );
}

/* ───────────────── Helpers ───────────────────────────────────────── */

function getItemTime(i: ActivityItem): string {
  return i.row.occurredAt;
}

function itemKey(i: ActivityItem): string {
  switch (i.kind) {
    case 'message':
      return `m:${i.row.conversationId}`;
    case 'contact-request':
      return `c:${i.row.invitationId}`;
    case 'shop-message':
      return `q:${i.row.quoteId}`;
    case 'feed-mention':
      return `fm:${i.row.mentionId}`;
    case 'creator-update':
      return `cu:${i.row.postId}`;
  }
}

interface DateGroup { label: string; items: ActivityItem[]; }

function groupByDate(items: ActivityItem[]): DateGroup[] {
  const today = startOfDay(new Date());
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  const buckets: { today: ActivityItem[]; yesterday: ActivityItem[]; earlier: ActivityItem[] } = {
    today: [],
    yesterday: [],
    earlier: [],
  };
  for (const item of items) {
    const at = new Date(getItemTime(item));
    if (isNaN(at.getTime())) { buckets.earlier.push(item); continue; }
    const day = startOfDay(at);
    if (day.getTime() === today.getTime()) buckets.today.push(item);
    else if (day.getTime() === yesterday.getTime()) buckets.yesterday.push(item);
    else buckets.earlier.push(item);
  }
  const out: DateGroup[] = [];
  if (buckets.today.length) out.push({ label: 'Today', items: buckets.today });
  if (buckets.yesterday.length) out.push({ label: 'Yesterday', items: buckets.yesterday });
  if (buckets.earlier.length) out.push({ label: 'Earlier', items: buckets.earlier });
  return out;
}

function startOfDay(d: Date): Date {
  const out = new Date(d);
  out.setHours(0, 0, 0, 0);
  return out;
}

function relativeTime(iso: string): string {
  const then = new Date(iso);
  if (isNaN(then.getTime())) return '';
  const now = Date.now();
  const diffS = Math.max(0, Math.floor((now - then.getTime()) / 1000));
  if (diffS < 60) return 'just now';
  const diffM = Math.floor(diffS / 60);
  if (diffM < 60) return `${diffM}m ago`;
  const diffH = Math.floor(diffM / 60);
  if (diffH < 24) return `${diffH}h ago`;
  const diffD = Math.floor(diffH / 24);
  if (diffD < 7) return `${diffD}d ago`;
  return then.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

/* ───────────────── Icons (inline SVG — no dependency) ────────────── */

function SparkAllIcon({ active }: { active: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={active ? 2.2 : 2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1" />
      <circle cx="12" cy="12" r="3.2" />
    </svg>
  );
}
function UserPlusIcon({ active }: { active: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={active ? 2.2 : 2} strokeLinecap="round" strokeLinejoin="round">
      <circle cx="10" cy="8" r="4" />
      <path d="M2 21a8 8 0 0 1 16 0" />
      <path d="M20 8v6M17 11h6" />
    </svg>
  );
}
function StoreMessageIcon({ active }: { active: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={active ? 2.2 : 2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 7h16l-1 4H5L4 7Z" />
      <path d="M5 11v8h14v-8" />
      <path d="M9 19v-4h6v4" />
    </svg>
  );
}
function HeartIcon({ active }: { active: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={active ? 2.2 : 2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 21s-7-4.5-9.3-9A5 5 0 0 1 12 6a5 5 0 0 1 9.3 6C19 16.5 12 21 12 21Z" />
    </svg>
  );
}
function SparkleIcon({ active }: { active: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={active ? 2.2 : 2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3l1.8 4.5L18 9l-4.2 1.5L12 15l-1.8-4.5L6 9l4.2-1.5L12 3Z" />
      <path d="M18 15l.9 2.2L21 18l-2.1.8L18 21l-.9-2.2L15 18l2.1-.8L18 15Z" />
    </svg>
  );
}
function PeopleIcon({ active }: { active: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={active ? 2.2 : 2} strokeLinecap="round" strokeLinejoin="round">
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20a6.5 6.5 0 0 1 13 0" />
      <circle cx="17" cy="9" r="2.5" />
      <path d="M15 20a4.5 4.5 0 0 1 6.5-4" />
    </svg>
  );
}
function ChatIcon({ active }: { active: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={active ? 2.2 : 2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 12a7 7 0 0 1-7 7H9l-4 3v-4.5A7 7 0 0 1 14 5h0a7 7 0 0 1 7 7Z" />
    </svg>
  );
}
function BagIcon({ active }: { active: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={active ? 2.2 : 2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 7h14l-1 13H6L5 7Z" />
      <path d="M9 7a3 3 0 0 1 6 0" />
    </svg>
  );
}
function ShieldIcon({ active }: { active: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={active ? 2.2 : 2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3l8 3v6c0 5-3.5 8.5-8 9-4.5-.5-8-4-8-9V6l8-3Z" />
    </svg>
  );
}
function DotsIcon({ active }: { active: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={active ? 2.2 : 2} strokeLinecap="round" strokeLinejoin="round">
      <circle cx="6" cy="12" r="1.2" fill="currentColor" />
      <circle cx="12" cy="12" r="1.2" fill="currentColor" />
      <circle cx="18" cy="12" r="1.2" fill="currentColor" />
    </svg>
  );
}
function GearIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.2a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.2a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.2a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9c.3.6.9 1 1.5 1H21a2 2 0 1 1 0 4h-.2a1.7 1.7 0 0 0-1.5 1Z" />
    </svg>
  );
}
function CheckIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 12l5 5L20 7" />
    </svg>
  );
}
function CheckCircleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6 text-white/55" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="9" />
      <path d="M8 12l3 3 5-6" />
    </svg>
  );
}
