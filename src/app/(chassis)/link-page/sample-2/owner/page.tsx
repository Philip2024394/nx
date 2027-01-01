/**
 * Sample 2 — Owner demo dashboard.
 *
 * Demo-only owner surface. Shows a summary of customers who have started
 * a chat (reading the same localStorage the customer page writes to) and
 * surfaces unread counts. No backend.
 */
'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Sample2BackgroundLayer } from '@/lib/sample-2/BackgroundLayer';
import { Sample2Icon } from '@/lib/sample-2/Icons';
import { Sample2OwnerHeader } from '@/lib/sample-2/OwnerHeader';
import {
  formatRelative,
  loadAllThreads,
  loadContacts,
  loadUnread,
  subscribeChatChanges,
  totalUnread,
  type Sample2ChatMessage,
  type Sample2Visitor,
} from '@/lib/sample-2/chatStorage';
import {
  loadSample2Owner,
  subscribeSample2OwnerChanges,
  type Sample2OwnerProfile,
} from '@/lib/sample-2/ownerStorage';

interface SnapshotRow {
  contact: Sample2Visitor;
  unread: number;
  lastMessage: Sample2ChatMessage | null;
}

function buildSnapshot(): {
  rows: SnapshotRow[];
  total: number;
  totalUnreadCount: number;
} {
  const contacts = loadContacts();
  const threads = loadAllThreads();
  const unread = loadUnread();
  const rows = contacts.map((c) => {
    const list = threads[c.id] ?? [];
    const lastMessage = list.length > 0 ? (list[list.length - 1] ?? null) : null;
    return {
      contact: c,
      unread: unread[c.id] ?? 0,
      lastMessage,
    } satisfies SnapshotRow;
  });
  return {
    rows,
    total: contacts.length,
    totalUnreadCount: totalUnread(),
  };
}

export default function Sample2OwnerDashboardPage() {
  const [snapshot, setSnapshot] = useState<{
    rows: SnapshotRow[];
    total: number;
    totalUnreadCount: number;
  } | null>(null);
  const [owner, setOwner] = useState<Sample2OwnerProfile | null>(null);

  useEffect(() => {
    setSnapshot(buildSnapshot());
    setOwner(loadSample2Owner());
    const unsubChat = subscribeChatChanges(() => setSnapshot(buildSnapshot()));
    const unsubOwner = subscribeSample2OwnerChanges(() =>
      setOwner(loadSample2Owner()),
    );
    return () => {
      unsubChat();
      unsubOwner();
    };
  }, []);

  const recent = snapshot?.rows.slice(0, 3) ?? [];
  const displayBusiness = owner?.businessName.trim() || 'Scaffolders HQ';
  const displayOwner = owner?.ownerName.trim() || 'Scaffolders Desk';

  return (
    <Sample2BackgroundLayer scrim="strong">
      <div className="relative mx-auto flex min-h-screen max-w-sm flex-col gap-3 px-5 pb-6 pt-5">
        <Sample2OwnerHeader
          eyebrow="Owner demo"
          title={displayBusiness}
          showBack={false}
          rightAction="home"
        />

        {!owner && (
          <Link
            href="/link-page/sample-2/owner/settings/shop"
            prefetch={false}
            className="flex items-start gap-3 rounded-2xl bg-orange-500/10 p-3 ring-1 ring-inset ring-orange-400/40 transition-colors hover:bg-orange-500/15"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-orange-500/20 text-orange-300 ring-1 ring-inset ring-orange-400/50">
              <span className="h-4 w-4">
                <Sample2Icon k="shield" />
              </span>
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-[12.5px] font-semibold text-orange-200">
                Set up your shop
              </div>
              <div className="text-[10.5px] leading-snug text-white/70">
                Enter demo business details to personalise your owner workspace.
              </div>
            </div>
            <span className="mt-1 h-3 w-3 shrink-0 text-orange-300">
              <Sample2Icon k="arrowRight" />
            </span>
          </Link>
        )}

        <section className="rounded-2xl bg-black/60 p-4 ring-1 ring-inset ring-orange-400/40">
          <div className="flex items-start gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-orange-500/15 text-orange-300 ring-1 ring-inset ring-orange-400/50">
              <span className="h-6 w-6">
                <Sample2Icon k="shield" />
              </span>
            </span>
            <div className="min-w-0">
              <div className="text-[13px] font-semibold text-white">
                Welcome back, {displayOwner}
              </div>
              <p className="mt-1 text-[11px] leading-snug text-white/65">
                You can see every customer who has started a conversation, open
                their contact card, and continue chatting any time.
              </p>
            </div>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Stat
              label="Contacts"
              value={snapshot ? String(snapshot.total) : '—'}
            />
            {/* Unread is tappable when > 0 — opens the focused unread
                list where the owner picks a contact and lands directly
                in that chat. Falls back to a static tile at zero so
                it doesn't look like a dead link. */}
            {snapshot && snapshot.totalUnreadCount > 0 ? (
              <Link
                href="/link-page/sample-2/owner/unread"
                prefetch={false}
                aria-label={`Open ${snapshot.totalUnreadCount} unread conversations`}
                className="block rounded-xl bg-orange-500/15 p-2 ring-1 ring-inset ring-orange-400/50 transition-colors hover:bg-orange-500/25 hover:ring-orange-400/70"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="text-[9.5px] font-semibold uppercase tracking-wider text-white/65">
                    Unread
                  </div>
                  <span className="h-3 w-3 shrink-0 text-orange-200">
                    <Sample2Icon k="chevronRight" />
                  </span>
                </div>
                <div className="text-[18px] font-semibold leading-none text-orange-200">
                  {snapshot.totalUnreadCount}
                </div>
                <div className="mt-1 text-[9.5px] text-orange-200/80">
                  Tap to see who's waiting
                </div>
              </Link>
            ) : (
              <Stat
                label="Unread"
                value={snapshot ? String(snapshot.totalUnreadCount) : '—'}
              />
            )}
          </div>
        </section>

        <div className="grid grid-cols-2 gap-2">
          <Link
            href="/link-page/sample-2/owner/products"
            prefetch={false}
            className="col-span-2 flex items-center gap-2 rounded-2xl bg-black/60 p-3 ring-1 ring-inset ring-orange-400/40 transition-colors hover:ring-orange-400/60"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-orange-500/20 text-orange-300 ring-1 ring-inset ring-orange-400/50">
              <span className="h-4 w-4">
                <Sample2Icon k="package" />
              </span>
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-[12.5px] font-semibold text-white">
                Products
              </div>
              <div className="text-[10.5px] text-white/60">
                Upload and manage your shop catalogue.
              </div>
            </div>
            <span className="h-3 w-3 shrink-0 text-orange-300">
              <Sample2Icon k="arrowRight" />
            </span>
          </Link>
          <Link
            href="/link-page/sample-2/owner/contacts"
            prefetch={false}
            className="flex flex-col items-start gap-2 rounded-2xl bg-black/60 p-3 ring-1 ring-inset ring-white/15 transition-colors hover:ring-orange-400/40"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-500/15 text-orange-300 ring-1 ring-inset ring-orange-400/50">
              <span className="h-4 w-4">
                <Sample2Icon k="user" />
              </span>
            </span>
            <div>
              <div className="text-[12.5px] font-semibold text-white">
                Contacts
              </div>
              <div className="text-[10.5px] text-white/60">
                See everyone who has chatted.
              </div>
            </div>
          </Link>
          <Link
            href="/link-page/sample-2/owner/settings"
            prefetch={false}
            className="flex flex-col items-start gap-2 rounded-2xl bg-black/60 p-3 ring-1 ring-inset ring-white/15 transition-colors hover:ring-orange-400/40"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-500/15 text-orange-300 ring-1 ring-inset ring-orange-400/50">
              <span className="h-4 w-4">
                <Sample2Icon k="shield" />
              </span>
            </span>
            <div>
              <div className="text-[12.5px] font-semibold text-white">
                Settings
              </div>
              <div className="text-[10.5px] text-white/60">
                {owner ? 'Edit business details.' : 'Add your business details.'}
              </div>
            </div>
          </Link>
          <Link
            href="/link-page/sample-2"
            prefetch={false}
            className="col-span-2 flex items-center gap-2 rounded-2xl bg-black/60 p-3 ring-1 ring-inset ring-white/15 transition-colors hover:ring-orange-400/40"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-orange-500/15 text-orange-300 ring-1 ring-inset ring-orange-400/50">
              <span className="h-4 w-4">
                <Sample2Icon k="globe" />
              </span>
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-[12.5px] font-semibold text-white">
                View as customer
              </div>
              <div className="text-[10.5px] text-white/60">
                Open the public shop demo.
              </div>
            </div>
            <span className="h-3 w-3 shrink-0 text-white/50">
              <Sample2Icon k="arrowRight" />
            </span>
          </Link>
        </div>

        <section className="rounded-2xl bg-black/55 p-3 ring-1 ring-inset ring-white/10">
          <div className="flex items-center justify-between">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-white/55">
              Recent activity
            </div>
            <Link
              href="/link-page/sample-2/owner/contacts"
              prefetch={false}
              className="text-[10.5px] font-semibold text-orange-300 hover:text-orange-200"
            >
              See all
            </Link>
          </div>
          {snapshot === null ? (
            <div className="mt-3 text-[11px] text-white/50">Loading…</div>
          ) : recent.length === 0 ? (
            <div className="mt-3 rounded-xl bg-black/40 p-3 text-center text-[11px] text-white/55 ring-1 ring-inset ring-white/5">
              No conversations yet. Open the customer chat and send a message
              to see it appear here.
            </div>
          ) : (
            <ul className="mt-2 flex flex-col divide-y divide-white/5">
              {recent.map(({ contact, unread, lastMessage }) => (
                <li key={contact.id}>
                  <Link
                    href={`/link-page/sample-2/owner/chat/${contact.id}`}
                    prefetch={false}
                    className="flex items-center gap-3 py-2"
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-black/60 text-white/85 ring-1 ring-inset ring-white/15">
                      <span className="h-4 w-4">
                        <Sample2Icon k="user" />
                      </span>
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="truncate text-[12px] font-semibold text-white">
                          {contact.name}
                        </div>
                        {lastMessage && (
                          <div className="shrink-0 text-[9.5px] text-white/45">
                            {formatRelative(lastMessage.at)}
                          </div>
                        )}
                      </div>
                      <div className="truncate text-[10.5px] text-white/55">
                        {lastMessage?.text.split('\n')[0] ?? contact.country}
                      </div>
                    </div>
                    {unread > 0 && (
                      <span
                        aria-hidden="true"
                        className="flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full px-1.5 text-[10px] font-bold text-white shadow-[0_2px_6px_rgba(255,120,30,0.55)] ring-1 ring-black/60"
                        style={{
                          backgroundImage:
                            'linear-gradient(90deg, #ff8a2a 0%, #ff5a00 100%)',
                        }}
                      >
                        {unread > 9 ? '9+' : unread}
                      </span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <p className="mt-auto text-center text-[9.5px] text-white/35">
          Demo owner workspace — customer notifications are limited to this
          browser. Real cross-device notifications require the production
          messaging system.
        </p>
      </div>
    </Sample2BackgroundLayer>
  );
}

function Stat({
  label,
  value,
  highlight,
}: {
  label: string;
  value: string;
  highlight?: boolean;
}) {
  return (
    <div
      className={
        'rounded-xl p-2 ring-1 ring-inset ' +
        (highlight
          ? 'bg-orange-500/15 ring-orange-400/50'
          : 'bg-black/45 ring-white/10')
      }
    >
      <div className="text-[9.5px] font-semibold uppercase tracking-wider text-white/55">
        {label}
      </div>
      <div
        className={
          'text-[18px] font-semibold leading-none ' +
          (highlight ? 'text-orange-200' : 'text-white')
        }
      >
        {value}
      </div>
    </div>
  );
}
