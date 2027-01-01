/**
 * Sample 2 — Contacts hub.
 *
 * Owner directive 2026-12-31: Contacts is the one place where a
 * nexapp user invites another user by ID, sees pending invites
 * (inbound + outbound with 72h silent expiry), and browses their
 * accepted contacts. Contacts who run a shop get a cart thumbnail
 * on the right of their card — tapping the cart opens their shop,
 * tapping the main row opens the chat conversation.
 *
 * Path stays /owner/contacts to preserve existing links from the
 * dashboard, owner header bell, and /owner/chat/[contactId]
 * back-buttons. The page serves BOTH owners and visitors; owners
 * additionally see shop customers from chatStorage (people who
 * started a chat with the shop) above the connected contacts list.
 *
 * Nothing in this file touches a backend — identical isolation
 * posture as the rest of sample-2. The real feature belongs in the
 * Friends Chat workstream with server-enforced expiry and
 * notifications.
 */
'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { Sample2BackgroundLayer } from '@/lib/sample-2/BackgroundLayer';
import { Sample2Icon } from '@/lib/sample-2/Icons';
import { Sample2OwnerHeader } from '@/lib/sample-2/OwnerHeader';
import {
  formatRelative,
  loadAllThreads,
  loadContacts,
  loadUnread,
  resolveSenderUserId,
  SAMPLE2_OWNER_USER_ID,
  subscribeChatChanges,
  visibleThreadFor,
  type Sample2ChatMessage,
  type Sample2Visitor,
} from '@/lib/sample-2/chatStorage';
import {
  cancelOutbound,
  expireStale,
  formatRemaining,
  loadFriendsState,
  normaliseNexappId,
  removeFriend,
  seedDemoInboundIfFirstVisit,
  sendRequest,
  subscribeFriends,
  type Sample2Friend,
  type Sample2FriendRequestInbound,
  type Sample2FriendRequestOutbound,
} from '@/lib/sample-2/friendsStorage';
import {
  loadOwnerAuth,
  subscribeOwnerAuth,
  type OwnerAuthState,
} from '@/lib/sample-2/ownerAuthState';

interface ShopCustomerRow {
  contact: Sample2Visitor;
  unread: number;
  lastMessage: Sample2ChatMessage | null;
  lastSentByOwner: boolean;
  lastIsDeleted: boolean;
}

function buildShopCustomerRows(): ShopCustomerRow[] {
  const contacts = loadContacts();
  const threads = loadAllThreads();
  const unread = loadUnread();
  return contacts.map((c) => {
    const visible = visibleThreadFor(threads[c.id] ?? [], SAMPLE2_OWNER_USER_ID);
    const lastMessage = visible.length > 0 ? (visible[visible.length - 1] ?? null) : null;
    const lastSentByOwner = lastMessage
      ? resolveSenderUserId(lastMessage, c.id) === SAMPLE2_OWNER_USER_ID
      : false;
    const lastIsDeleted = !!lastMessage?.deletedForEveryoneAt;
    return { contact: c, unread: unread[c.id] ?? 0, lastMessage, lastSentByOwner, lastIsDeleted };
  });
}

interface ViewState {
  me: string | null;
  outbound: Sample2FriendRequestOutbound[];
  inbound: Sample2FriendRequestInbound[];
  friends: Sample2Friend[];
}

const EMPTY_FRIENDS: ViewState = { me: null, outbound: [], inbound: [], friends: [] };

export default function Sample2ContactsHubPage() {
  const [friendView, setFriendView] = useState<ViewState>(EMPTY_FRIENDS);
  const [shopRows, setShopRows] = useState<ShopCustomerRow[] | null>(null);
  const [auth, setAuth] = useState<OwnerAuthState>({ signedIn: false });
  const [hydrated, setHydrated] = useState(false);
  const [input, setInput] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [, setTick] = useState(0);

  const refreshFriends = useMemo(
    () => () => {
      const s = loadFriendsState();
      setFriendView({
        me: s.me.nexappId,
        outbound: [...s.outbound].sort((a, b) => b.sentAt - a.sentAt),
        inbound: [...s.inbound].sort((a, b) => b.receivedAt - a.receivedAt),
        friends: [...s.friends].sort((a, b) => b.connectedAt - a.connectedAt),
      });
    },
    [],
  );

  useEffect(() => {
    seedDemoInboundIfFirstVisit();
    refreshFriends();
    setShopRows(buildShopCustomerRows());
    setAuth(loadOwnerAuth());
    setHydrated(true);
    const unsubF = subscribeFriends(refreshFriends);
    const unsubC = subscribeChatChanges(() => setShopRows(buildShopCustomerRows()));
    const unsubA = subscribeOwnerAuth(() => setAuth(loadOwnerAuth()));
    const id = window.setInterval(() => {
      expireStale();
      setTick((t) => t + 1);
    }, 60_000);
    return () => {
      unsubF();
      unsubC();
      unsubA();
      window.clearInterval(id);
    };
  }, [refreshFriends]);

  const signedInOwner = hydrated && auth.signedIn;

  function handleConnect(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setFlash(null);
    const normalised = normaliseNexappId(input);
    if (!normalised) {
      setError('Enter a nexapp ID (3–40 letters, numbers, dash or underscore).');
      return;
    }
    if (friendView.me && normalised === friendView.me) {
      setError("That's your own ID — connect to someone else.");
      return;
    }
    if (friendView.friends.some((f) => f.nexappId === normalised)) {
      setError('Already connected.');
      return;
    }
    if (friendView.outbound.some((r) => r.toNexappId === normalised)) {
      setError('Request already pending to that ID.');
      return;
    }
    const sent = sendRequest(input, note);
    if (!sent) {
      setError('Could not send — please check the ID.');
      return;
    }
    setInput('');
    setNote('');
    setFlash(`Request sent to ${sent.toNexappId}. They have 72 hours to respond.`);
    refreshFriends();
  }

  async function handleCopyId() {
    if (!friendView.me) return;
    try {
      await navigator.clipboard.writeText(friendView.me);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard denied — no-op */
    }
  }

  // ─── Header ────────────────────────────────────────────────────
  // Owners get the standard OwnerHeader (bell + burger). Visitors
  // get a plain back header.

  return (
    <Sample2BackgroundLayer scrim="strong">
      <div className="relative mx-auto flex min-h-screen w-full max-w-sm flex-col gap-3 px-5 pb-6 pt-5">
        {signedInOwner ? (
          <Sample2OwnerHeader eyebrow="Your network" title="Contacts" />
        ) : (
          <header className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <Link
                href="/link-page/sample-2/menu"
                prefetch={false}
                aria-label="Back to directory"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-black/60 text-white/85 ring-1 ring-inset ring-white/15 hover:bg-black/75"
              >
                <span className="h-4 w-4">
                  <Sample2Icon k="arrowLeft" />
                </span>
              </Link>
              <div className="min-w-0">
                <div className="text-[9.5px] font-semibold uppercase tracking-wider text-orange-300/90">
                  Your network
                </div>
                <h1 className="truncate text-[15.5px] font-semibold leading-tight text-white">
                  Contacts
                </h1>
              </div>
            </div>
          </header>
        )}

        {/* ─── Your ID card ─────────────────────────────────── */}
        <section className="rounded-2xl bg-black/55 p-3 ring-1 ring-inset ring-white/10">
          <div className="text-[9.5px] font-semibold uppercase tracking-wider text-white/55">
            Your nexapp ID
          </div>
          <div className="mt-1 flex items-center gap-2">
            <code className="min-w-0 flex-1 truncate rounded-lg bg-black/60 px-2.5 py-1.5 text-[13px] font-semibold text-orange-300 ring-1 ring-inset ring-white/10">
              {hydrated ? (friendView.me ?? '—') : '…'}
            </code>
            <button
              type="button"
              onClick={handleCopyId}
              disabled={!friendView.me}
              className="flex h-8 shrink-0 items-center gap-1 rounded-full bg-black/60 px-3 text-[11px] font-semibold text-white/85 ring-1 ring-inset ring-white/15 hover:bg-black/75 disabled:opacity-50"
            >
              {copied ? (
                <>
                  <span className="h-3.5 w-3.5 text-emerald-300">
                    <Sample2Icon k="check" />
                  </span>
                  Copied
                </>
              ) : (
                <>Copy</>
              )}
            </button>
          </div>
          <p className="mt-2 text-[10.5px] leading-snug text-white/55">
            Share your ID so other nexapp users can connect with you.
            Demo IDs live on this browser only.
          </p>
        </section>

        {/* ─── Invite by ID ─────────────────────────────────── */}
        <section className="rounded-2xl bg-black/55 p-3 ring-1 ring-inset ring-white/10">
          <div className="text-[9.5px] font-semibold uppercase tracking-wider text-white/55">
            Invite someone
          </div>
          <form onSubmit={handleConnect} className="mt-2 flex flex-col gap-2">
            <label className="flex flex-col gap-1">
              <span className="text-[10.5px] font-semibold text-white/75">
                Their nexapp ID
              </span>
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="@nx-xxxxxx"
                autoComplete="off"
                spellCheck={false}
                className="rounded-lg bg-black/60 px-2.5 py-2 text-[13px] font-semibold text-white placeholder:text-white/35 ring-1 ring-inset ring-white/10 focus:outline-none focus:ring-orange-400/60"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[10.5px] font-semibold text-white/75">
                Message (optional)
              </span>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={140}
                placeholder="A short hello…"
                className="rounded-lg bg-black/60 px-2.5 py-2 text-[12px] text-white placeholder:text-white/35 ring-1 ring-inset ring-white/10 focus:outline-none focus:ring-orange-400/60"
              />
            </label>
            {error && (
              <div className="rounded-lg bg-red-500/15 px-2.5 py-1.5 text-[11px] text-red-200 ring-1 ring-inset ring-red-400/40">
                {error}
              </div>
            )}
            {flash && (
              <div className="rounded-lg bg-emerald-500/15 px-2.5 py-1.5 text-[11px] text-emerald-200 ring-1 ring-inset ring-emerald-400/40">
                {flash}
              </div>
            )}
            <button
              type="submit"
              className="mt-1 flex w-full items-center justify-center gap-2 rounded-full px-4 py-2.5 text-[12.5px] font-semibold text-white shadow-[0_6px_22px_rgba(255,120,30,0.35)] ring-1 ring-inset ring-orange-300/40"
              style={{
                backgroundImage: 'linear-gradient(90deg, #ff8a2a 0%, #ff5a00 100%)',
              }}
            >
              <span className="h-3.5 w-3.5">
                <Sample2Icon k="plus" />
              </span>
              Send connect request
            </button>
          </form>
          <p className="mt-2 text-[10px] leading-snug text-white/50">
            Requests silently expire after 72 hours if there's no reply.
          </p>
        </section>

        {/* ─── Inbound ─────────────────────────────────────── */}
        <SectionCard
          title="Requests to you"
          count={friendView.inbound.length}
          emptyText={hydrated ? 'No incoming requests right now.' : 'Loading…'}
        >
          {friendView.inbound.map((req) => (
            <Link
              key={req.id}
              href={`/link-page/sample-2/owner/contacts/request/${req.id}`}
              prefetch={false}
              aria-label={`Review invite from ${req.fromDisplayName ?? req.fromNexappId}`}
              className="group flex flex-col gap-2 rounded-xl bg-white/[0.04] p-3 ring-1 ring-inset ring-white/10 transition-colors hover:bg-orange-500/10 hover:ring-orange-400/40"
            >
              <div className="flex items-center gap-2">
                <AvatarBubble label={req.fromDisplayName ?? req.fromNexappId} hasShop={req.hasShop} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <div className="truncate text-[12.5px] font-semibold text-white">
                      {req.fromDisplayName ?? req.fromNexappId}
                    </div>
                    {req.hasShop && <ShopPill />}
                  </div>
                  <div className="truncate text-[10.5px] text-orange-300/85">
                    {req.fromNexappId}
                  </div>
                </div>
                <div className="shrink-0 rounded-full bg-black/60 px-2 py-0.5 text-[9.5px] font-semibold text-white/70 ring-1 ring-inset ring-white/10">
                  {formatRemaining(req.expiresAt)}
                </div>
              </div>
              {req.note && (
                <p className="line-clamp-2 rounded-lg bg-black/40 px-2.5 py-1.5 text-[11.5px] leading-snug text-white/75 ring-1 ring-inset ring-white/5">
                  “{req.note}”
                </p>
              )}
              <div className="flex items-center justify-between text-[10px] text-white/55">
                <span className="inline-flex items-center gap-1">
                  <span className="h-3 w-3 text-orange-300/80">
                    <Sample2Icon k="chat" />
                  </span>
                  Tap to open invite
                </span>
                <span className="h-3.5 w-3.5 text-white/40 transition-transform group-hover:translate-x-0.5 group-hover:text-orange-300">
                  <Sample2Icon k="chevronRight" />
                </span>
              </div>
            </Link>
          ))}
        </SectionCard>

        {/* ─── Outbound pending ────────────────────────────── */}
        <SectionCard
          title="Waiting for a reply"
          count={friendView.outbound.length}
          emptyText={hydrated ? 'No pending invites. Send one above.' : 'Loading…'}
        >
          {friendView.outbound.map((req) => (
            <article
              key={req.id}
              className="flex items-center gap-3 rounded-xl bg-white/[0.04] p-3 ring-1 ring-inset ring-white/10"
            >
              <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-black/60 text-white/85 ring-1 ring-inset ring-white/15">
                <span className="h-4 w-4">
                  <Sample2Icon k="user" />
                </span>
                <span
                  aria-hidden="true"
                  className="absolute inset-[-3px] animate-pulse rounded-full ring-1 ring-orange-400/40"
                />
              </span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[12.5px] font-semibold text-white">
                  {req.toNexappId}
                </div>
                <div className="truncate text-[10.5px] text-white/55">
                  Sent · {formatRemaining(req.expiresAt)}
                </div>
                {req.note && (
                  <div className="mt-0.5 line-clamp-1 text-[10.5px] italic text-white/50">
                    “{req.note}”
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  cancelOutbound(req.id);
                  setFlash(null);
                  setError(null);
                  refreshFriends();
                }}
                aria-label="Cancel request"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-black/60 text-white/75 ring-1 ring-inset ring-white/15 hover:bg-black/75 hover:text-white"
              >
                <span className="h-3.5 w-3.5">
                  <Sample2Icon k="close" />
                </span>
              </button>
            </article>
          ))}
        </SectionCard>

        {/* ─── Shop customers (owner-only) ─────────────────── */}
        {signedInOwner && shopRows && shopRows.length > 0 && (
          <SectionCard title="Shop customers" count={shopRows.length} emptyText="">
            {shopRows.map((row) => {
              const { contact, unread, lastMessage } = row;
              const preview = !lastMessage
                ? '—'
                : row.lastIsDeleted
                  ? 'Message deleted'
                  : row.lastSentByOwner
                    ? `You: ${lastMessage.text.split('\n')[0] ?? ''}`
                    : (lastMessage.text.split('\n')[0] ?? '');
              return (
                <Link
                  key={contact.id}
                  href={`/link-page/sample-2/owner/chat/${contact.id}`}
                  prefetch={false}
                  className="flex items-center gap-3 rounded-xl bg-white/[0.04] p-3 ring-1 ring-inset ring-white/10 transition-colors hover:ring-orange-400/40"
                >
                  <AvatarBubble label={contact.name} unread={unread} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="truncate text-[12.5px] font-semibold text-white">
                        {contact.name}
                      </div>
                      {lastMessage && (
                        <div className="shrink-0 text-[9.5px] text-white/45">
                          {formatRelative(lastMessage.at)}
                        </div>
                      )}
                    </div>
                    <div
                      className={
                        'truncate text-[10.5px] ' +
                        (row.lastIsDeleted ? 'italic text-white/40' : 'text-white/60')
                      }
                    >
                      {preview}
                    </div>
                  </div>
                  <span className="h-4 w-4 shrink-0 text-white/40">
                    <Sample2Icon k="chevronRight" />
                  </span>
                </Link>
              );
            })}
          </SectionCard>
        )}

        {/* ─── Contacts (accepted friends) ─────────────────── */}
        <SectionCard
          title="Contacts"
          count={friendView.friends.length}
          emptyText={
            hydrated
              ? 'No contacts yet — accept a request or send an invite.'
              : 'Loading…'
          }
        >
          {friendView.friends.map((f) => {
            const chatHref = `/link-page/sample-2/chat?with=${encodeURIComponent(f.nexappId)}`;
            return (
              <article
                key={f.nexappId}
                className="flex items-stretch gap-2 rounded-xl bg-white/[0.04] p-2.5 ring-1 ring-inset ring-white/10 transition-colors hover:ring-orange-400/40"
              >
                {/* Main row = chat action. */}
                <Link
                  href={chatHref}
                  prefetch={false}
                  className="group flex min-w-0 flex-1 items-center gap-3"
                  aria-label={`Chat with ${f.displayName ?? f.nexappId}`}
                >
                  <AvatarBubble label={f.displayName ?? f.nexappId} hasShop={f.hasShop} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <div className="truncate text-[12.5px] font-semibold text-white">
                        {f.displayName ?? f.nexappId}
                      </div>
                      {f.hasShop && <ShopPill />}
                    </div>
                    <div className="truncate text-[10.5px] text-orange-300/80">
                      {f.nexappId}
                    </div>
                    <div className="mt-0.5 flex items-center gap-1 text-[10px] text-white/50">
                      <span className="h-3 w-3 text-white/45">
                        <Sample2Icon k="chat" />
                      </span>
                      Tap to open chat
                    </div>
                  </div>
                </Link>

                {/* Right-side shop card — only visible if this contact
                    runs a shop. Tapping opens their shop. */}
                {f.hasShop && (
                  <Link
                    href={f.shopHref ?? '/link-page/sample-2'}
                    prefetch={false}
                    aria-label={`Open ${f.shopName ?? f.nexappId}'s shop`}
                    className="flex w-14 shrink-0 flex-col items-center justify-center gap-0.5 rounded-lg px-1.5 py-1 text-white/90 shadow-[0_6px_18px_rgba(255,120,30,0.35)] ring-1 ring-inset ring-orange-300/50 transition-transform hover:scale-[1.02] active:scale-[0.98]"
                    style={{
                      backgroundImage:
                        'linear-gradient(135deg, rgba(255,138,42,0.2) 0%, rgba(255,90,0,0.25) 100%)',
                    }}
                  >
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-black/55 text-orange-300 ring-1 ring-inset ring-orange-400/50">
                      <span className="h-3.5 w-3.5">
                        <Sample2Icon k="cart" />
                      </span>
                    </span>
                    <span className="text-[8.5px] font-semibold uppercase tracking-wider text-orange-200">
                      Shop
                    </span>
                  </Link>
                )}

                {/* Remove — tucked to the far right. */}
                <button
                  type="button"
                  onClick={() => removeFriend(f.nexappId)}
                  aria-label={`Remove ${f.nexappId}`}
                  className="flex w-7 shrink-0 items-center justify-center rounded-lg bg-black/55 text-white/55 ring-1 ring-inset ring-white/10 hover:text-white"
                >
                  <span className="h-3.5 w-3.5">
                    <Sample2Icon k="trash" />
                  </span>
                </button>
              </article>
            );
          })}
        </SectionCard>

        <p className="mt-auto text-center text-[9.5px] text-white/35">
          Demo contacts — all data stored on this browser only.
        </p>
      </div>
    </Sample2BackgroundLayer>
  );
}

// ─── Small internal pieces ──────────────────────────────────────

function SectionCard({
  title,
  count,
  emptyText,
  children,
}: {
  title: string;
  count: number;
  emptyText: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl bg-black/55 p-3 ring-1 ring-inset ring-white/10">
      <div className="flex items-center justify-between">
        <div className="text-[9.5px] font-semibold uppercase tracking-wider text-white/55">
          {title}
        </div>
        {count > 0 && (
          <div className="rounded-full bg-orange-500/15 px-2 py-0.5 text-[9.5px] font-bold text-orange-300 ring-1 ring-inset ring-orange-400/40">
            {count}
          </div>
        )}
      </div>
      {count === 0 ? (
        emptyText ? (
          <p className="mt-2 text-[11px] leading-snug text-white/55">{emptyText}</p>
        ) : null
      ) : (
        <div className="mt-2 flex flex-col gap-2">{children}</div>
      )}
    </section>
  );
}

function AvatarBubble({
  label,
  hasShop,
  unread,
}: {
  label: string;
  hasShop?: boolean;
  unread?: number;
}) {
  // Two-letter initials from the label.
  const initials = label
    .replace(/^@nx-/, '')
    .split(/[\s._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('')
    .slice(0, 2);
  return (
    <span
      className={
        'relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full ring-1 ring-inset ' +
        (hasShop
          ? 'bg-orange-500/20 text-orange-200 ring-orange-400/50'
          : 'bg-black/60 text-white/85 ring-white/15')
      }
    >
      {initials ? (
        <span className="text-[12px] font-bold">{initials}</span>
      ) : (
        <span className="h-5 w-5">
          <Sample2Icon k="user" />
        </span>
      )}
      {!!unread && unread > 0 && (
        <span
          aria-hidden="true"
          className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[9px] font-bold text-white shadow-[0_2px_6px_rgba(255,120,30,0.55)] ring-1 ring-black/60"
          style={{ backgroundImage: 'linear-gradient(90deg, #ff8a2a 0%, #ff5a00 100%)' }}
        >
          {unread > 9 ? '9+' : unread}
        </span>
      )}
    </span>
  );
}

function ShopPill() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-orange-500/20 px-1.5 py-[1px] text-[8.5px] font-semibold uppercase tracking-wider text-orange-200 ring-1 ring-inset ring-orange-400/40">
      <span className="h-2.5 w-2.5">
        <Sample2Icon k="cart" />
      </span>
      Shop
    </span>
  );
}
