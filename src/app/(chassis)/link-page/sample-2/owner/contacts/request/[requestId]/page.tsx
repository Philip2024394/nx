/**
 * Sample 2 — Inbound invite preview.
 *
 * Owner directive 2026-12-31: accepting a contact should feel like
 * opening a chat with that person. Tapping an inbound invite card in
 * the Contacts hub routes here, which shows:
 *
 *   • sender identity (avatar, name, @id, 72h countdown, Shop pill
 *     when applicable)
 *   • their optional note rendered as a left-aligned message bubble
 *     in the same flat style as the main chat page
 *   • an Accept / Reject action container pinned to the bottom
 *     (replacing the composer on a normal chat)
 *
 * On Accept the request is converted to a Friend and the user is
 * routed to the real chat with them.
 * On Reject the request is silently removed; user goes back to Contacts.
 *
 * If the request has expired or been removed between navigation and
 * mount, we render a friendly empty state with a link back.
 */
'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { use, useEffect, useMemo, useState } from 'react';
import { Sample2BackgroundLayer } from '@/lib/sample-2/BackgroundLayer';
import { Sample2Icon } from '@/lib/sample-2/Icons';
import {
  acceptInbound,
  expireStale,
  formatRemaining,
  loadFriendsState,
  rejectInbound,
  subscribeFriends,
  type Sample2FriendRequestInbound,
} from '@/lib/sample-2/friendsStorage';

export default function Sample2InboundInvitePreviewPage({
  params,
}: {
  params: Promise<{ requestId: string }>;
}) {
  const { requestId } = use(params);
  const router = useRouter();
  const [req, setReq] = useState<Sample2FriendRequestInbound | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [working, setWorking] = useState(false);
  const [, setTick] = useState(0);

  const refresh = useMemo(
    () => () => {
      const state = loadFriendsState();
      setReq(state.inbound.find((r) => r.id === requestId) ?? null);
    },
    [requestId],
  );

  useEffect(() => {
    refresh();
    setHydrated(true);
    const unsub = subscribeFriends(refresh);
    const id = window.setInterval(() => {
      expireStale();
      setTick((t) => t + 1);
    }, 60_000);
    return () => {
      unsub();
      window.clearInterval(id);
    };
  }, [refresh]);

  function handleAccept() {
    if (!req || working) return;
    setWorking(true);
    const friend = acceptInbound(req.id);
    if (friend) {
      // Route into the actual chat with them. The chat page is the
      // demo's single conversation surface; we pass ?with= so the
      // real feature can target that identity.
      router.push(
        `/link-page/sample-2/chat?with=${encodeURIComponent(friend.nexappId)}`,
      );
    } else {
      router.push('/link-page/sample-2/owner/contacts');
    }
  }

  function handleReject() {
    if (!req || working) return;
    setWorking(true);
    rejectInbound(req.id);
    router.push('/link-page/sample-2/owner/contacts');
  }

  // ─── Empty state (request not found / expired) ─────────────────
  if (hydrated && !req) {
    return (
      <Sample2BackgroundLayer scrim="strong">
        <div className="relative mx-auto flex min-h-screen w-full max-w-sm flex-col gap-4 px-5 pb-6 pt-5">
          <header className="flex items-start gap-3">
            <Link
              href="/link-page/sample-2/owner/contacts"
              prefetch={false}
              aria-label="Back to Contacts"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-black/60 text-white/85 ring-1 ring-inset ring-white/15 hover:bg-black/75"
            >
              <span className="h-4 w-4">
                <Sample2Icon k="arrowLeft" />
              </span>
            </Link>
            <div className="min-w-0">
              <div className="text-[9.5px] font-semibold uppercase tracking-wider text-orange-300/90">
                Invite
              </div>
              <h1 className="text-[15.5px] font-semibold text-white">
                No longer available
              </h1>
            </div>
          </header>
          <section className="rounded-2xl bg-black/55 p-5 text-center ring-1 ring-inset ring-white/10">
            <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-white/5 text-white/60 ring-1 ring-inset ring-white/10">
              <span className="h-5 w-5">
                <Sample2Icon k="close" />
              </span>
            </div>
            <p className="mt-3 text-[12px] leading-snug text-white/70">
              This invite has expired, been withdrawn, or was already
              handled. There's nothing to accept or reject here.
            </p>
            <Link
              href="/link-page/sample-2/owner/contacts"
              prefetch={false}
              className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-black/60 px-3.5 py-2 text-[11.5px] font-semibold text-white/85 ring-1 ring-inset ring-white/15 hover:bg-black/75"
            >
              <span className="h-3.5 w-3.5">
                <Sample2Icon k="arrowLeft" />
              </span>
              Back to Contacts
            </Link>
          </section>
        </div>
      </Sample2BackgroundLayer>
    );
  }

  // ─── Main preview ──────────────────────────────────────────────
  const displayName = req?.fromDisplayName ?? req?.fromNexappId ?? '';
  const initials = displayName
    .replace(/^@nx-/, '')
    .split(/[\s._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('')
    .slice(0, 2);

  return (
    <Sample2BackgroundLayer scrim="strong">
      <div className="relative mx-auto flex min-h-screen w-full max-w-sm flex-col px-5 pb-6 pt-5">
        {/* ─── Header ─────────────────────────────────────────── *
            Owner directive 2026-12-31: one single chat-style header —
            back arrow, avatar, name (+ optional Shop pill), status line
            (@id / "Runs · shop"), and a countdown pill. Previously the
            page had an eyebrow header AND a separate identity card
            repeating the same name; both are now merged so the header
            matches the normal chat header pattern used elsewhere. */}
        <header className="flex items-center gap-3 rounded-2xl bg-black/60 p-3 ring-1 ring-inset ring-orange-400/40">
          <Link
            href="/link-page/sample-2/owner/contacts"
            prefetch={false}
            aria-label="Back to Contacts"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-black/55 text-white/85 ring-1 ring-inset ring-white/15 hover:bg-black/75"
          >
            <span className="h-4 w-4">
              <Sample2Icon k="arrowLeft" />
            </span>
          </Link>
          <span
            className={
              'flex h-11 w-11 shrink-0 items-center justify-center rounded-full ring-1 ring-inset ' +
              (req?.hasShop
                ? 'bg-orange-500/20 text-orange-200 ring-orange-400/50'
                : 'bg-black/55 text-white/85 ring-white/15')
            }
          >
            {initials ? (
              <span className="text-[12.5px] font-bold">{initials}</span>
            ) : (
              <span className="h-5 w-5">
                <Sample2Icon k="user" />
              </span>
            )}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <div className="truncate text-[13.5px] font-semibold leading-tight text-white">
                {displayName}
              </div>
              {req?.hasShop && (
                <span className="inline-flex items-center gap-1 rounded-full bg-orange-500/20 px-1.5 py-[1px] text-[8.5px] font-semibold uppercase tracking-wider text-orange-200 ring-1 ring-inset ring-orange-400/40">
                  <span className="h-2.5 w-2.5">
                    <Sample2Icon k="cart" />
                  </span>
                  Shop
                </span>
              )}
            </div>
            <div className="truncate text-[10.5px] text-orange-300/85">
              {req?.hasShop && req.shopName
                ? `Runs · ${req.shopName}`
                : (req?.fromNexappId ?? 'Invite')}
            </div>
          </div>
          {req && (
            <div className="shrink-0 rounded-full bg-black/55 px-2 py-1 text-[9.5px] font-semibold text-white/75 ring-1 ring-inset ring-white/10">
              {formatRemaining(req.expiresAt)}
            </div>
          )}
        </header>

        {/* ─── Chat-style feed (just the invite note as one bubble) *
            Owner directive 2026-12-31: no container — the invite note
            floats directly on the background image, same as the normal
            chat window. Only the bubble itself carries chrome. */}
        {req && (
          <div className="mt-3 flex-1 py-1">
            <div className="mx-auto mb-2 w-max rounded-full bg-orange-500/15 px-2.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wider text-orange-200 ring-1 ring-inset ring-orange-400/30">
              Invite from {req.fromNexappId}
            </div>
            {req.note ? (
              <div className="flex items-end gap-2">
                <span
                  className={
                    'flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ring-1 ring-inset ' +
                    (req.hasShop
                      ? 'bg-orange-500/20 text-orange-200 ring-orange-400/50'
                      : 'bg-black/60 text-white/85 ring-white/15')
                  }
                >
                  {initials || <span className="h-3.5 w-3.5"><Sample2Icon k="user" /></span>}
                </span>
                <div className="max-w-[78%] rounded-2xl rounded-bl-md bg-black/55 px-3 py-2 ring-1 ring-inset ring-white/15 shadow-[0_6px_16px_rgba(0,0,0,0.25)]">
                  <div className="text-[9.5px] font-semibold uppercase tracking-wider text-white/60">
                    {req.fromDisplayName ?? req.fromNexappId}
                  </div>
                  <p className="mt-0.5 whitespace-pre-wrap text-[12.5px] leading-snug text-white/90">
                    {req.note}
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-center text-[11px] italic text-white/50">
                No message attached — just wants to connect.
              </p>
            )}
            <p className="mt-3 text-center text-[9.5px] text-white/35">
              Accept to start a conversation. Reject will silently
              remove this invite.
            </p>
          </div>
        )}

        {/* ─── Accept / Reject container ──────────────────────── */}
        {req && (
          <section className="mt-3 rounded-2xl bg-black/65 p-3 ring-1 ring-inset ring-orange-400/30 shadow-[0_10px_30px_rgba(255,120,30,0.18)]">
            <div className="text-center">
              <div className="text-[9.5px] font-semibold uppercase tracking-wider text-orange-300/90">
                They want to connect
              </div>
              <p className="mt-0.5 text-[11px] leading-snug text-white/70">
                Accepting lets you message each other
                {req.hasShop ? ' and opens their shop on your card.' : '.'}
              </p>
            </div>
            <div className="mt-2.5 flex gap-2">
              <button
                type="button"
                onClick={handleReject}
                disabled={working}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-black/60 px-3 py-2.5 text-[12px] font-semibold text-white/85 ring-1 ring-inset ring-white/15 hover:bg-black/75 disabled:opacity-50"
              >
                <span className="h-3.5 w-3.5">
                  <Sample2Icon k="close" />
                </span>
                Reject
              </button>
              <button
                type="button"
                onClick={handleAccept}
                disabled={working}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-full px-3 py-2.5 text-[12px] font-semibold text-white shadow-[0_6px_22px_rgba(255,120,30,0.4)] ring-1 ring-inset ring-orange-300/40 disabled:opacity-50"
                style={{
                  backgroundImage:
                    'linear-gradient(90deg, #ff8a2a 0%, #ff5a00 100%)',
                }}
              >
                <span className="h-3.5 w-3.5">
                  <Sample2Icon k="check" />
                </span>
                Accept & chat
              </button>
            </div>
          </section>
        )}

        <p className="mt-3 text-center text-[9.5px] text-white/35">
          Demo invite — all data stored on this browser only.
        </p>
      </div>
    </Sample2BackgroundLayer>
  );
}
