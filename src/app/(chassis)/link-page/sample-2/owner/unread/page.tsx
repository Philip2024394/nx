/**
 * Sample 2 — Owner unread focus list.
 *
 * Owner directive 2026-12-31: tapping the "Unread" tile on the owner
 * dashboard opens this page — a focused list of ONLY the contacts
 * with unread messages. Tapping any row jumps straight into that
 * contact's chat (`/owner/chat/[contactId]`), where the thread is
 * marked read as soon as it's viewed.
 *
 * No backend. Reads the same device-local `chatStorage` the dashboard
 * and Contacts hub already read.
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

interface UnreadRow {
  contact: Sample2Visitor;
  unread: number;
  lastMessage: Sample2ChatMessage | null;
  lastSentByOwner: boolean;
  lastIsDeleted: boolean;
}

function buildRows(): UnreadRow[] {
  const contacts = loadContacts();
  const threads = loadAllThreads();
  const unread = loadUnread();
  const rows: UnreadRow[] = [];
  contacts.forEach((c) => {
    const count = unread[c.id] ?? 0;
    if (count <= 0) return;
    const visible = visibleThreadFor(threads[c.id] ?? [], SAMPLE2_OWNER_USER_ID);
    const lastMessage = visible.length > 0 ? (visible[visible.length - 1] ?? null) : null;
    const lastSentByOwner = lastMessage
      ? resolveSenderUserId(lastMessage, c.id) === SAMPLE2_OWNER_USER_ID
      : false;
    const lastIsDeleted = !!lastMessage?.deletedForEveryoneAt;
    rows.push({ contact: c, unread: count, lastMessage, lastSentByOwner, lastIsDeleted });
  });
  // Newest-unread-first so the message most likely to need a reply
  // is at the top.
  rows.sort((a, b) => (b.lastMessage?.at ?? 0) - (a.lastMessage?.at ?? 0));
  return rows;
}

export default function Sample2OwnerUnreadPage() {
  const [rows, setRows] = useState<UnreadRow[] | null>(null);

  const refresh = useMemo(() => () => setRows(buildRows()), []);

  useEffect(() => {
    refresh();
    const unsub = subscribeChatChanges(refresh);
    return unsub;
  }, [refresh]);

  const total = rows?.reduce((n, r) => n + r.unread, 0) ?? 0;

  return (
    <Sample2BackgroundLayer scrim="strong">
      <div className="relative mx-auto flex w-full max-w-sm flex-col gap-3 px-5 pb-6 pt-5">
        <Sample2OwnerHeader
          eyebrow={total > 0 ? `${total} unread` : 'All caught up'}
          title="Unread"
          rightAction="home"
        />

        {/* ─── Rows ────────────────────────────────────────────── */}
        {rows === null ? (
          <section className="rounded-2xl bg-black/55 p-4 text-center text-[11.5px] text-white/60 ring-1 ring-inset ring-white/10">
            Loading…
          </section>
        ) : rows.length === 0 ? (
          <section className="rounded-2xl bg-black/55 p-5 text-center ring-1 ring-inset ring-white/10">
            <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-300 ring-1 ring-inset ring-emerald-400/40">
              <span className="h-5 w-5">
                <Sample2Icon k="check" />
              </span>
            </div>
            <p className="mt-3 text-[12.5px] font-semibold text-white">
              All caught up
            </p>
            <p className="mt-1 text-[11px] leading-snug text-white/60">
              No unread messages right now. New customer messages will
              land here the moment they arrive.
            </p>
            <Link
              href="/link-page/sample-2/owner/contacts"
              prefetch={false}
              className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-black/60 px-3.5 py-2 text-[11px] font-semibold text-white/85 ring-1 ring-inset ring-orange-300/40 hover:bg-black/75"
            >
              Open contacts
              <span className="h-3 w-3">
                <Sample2Icon k="arrowRight" />
              </span>
            </Link>
          </section>
        ) : (
          <ul className="flex flex-col gap-2">
            {rows.map((row) => {
              const { contact, unread, lastMessage } = row;
              const preview = !lastMessage
                ? '—'
                : row.lastIsDeleted
                  ? 'Message deleted'
                  : row.lastSentByOwner
                    ? `You: ${lastMessage.text.split('\n')[0] ?? ''}`
                    : (lastMessage.text.split('\n')[0] ?? '');
              const initials = contact.name
                .replace(/^@nx-/, '')
                .split(/[\s._-]+/)
                .filter(Boolean)
                .slice(0, 2)
                .map((w) => w[0]?.toUpperCase() ?? '')
                .join('')
                .slice(0, 2);
              return (
                <li key={contact.id}>
                  <Link
                    href={`/link-page/sample-2/owner/chat/${contact.id}`}
                    prefetch={false}
                    className="group flex items-center gap-3 rounded-xl bg-white/[0.05] p-3 ring-1 ring-inset ring-orange-400/30 transition-colors hover:bg-orange-500/10 hover:ring-orange-400/60"
                  >
                    <span className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-orange-500/20 text-orange-200 ring-1 ring-inset ring-orange-400/50">
                      {initials ? (
                        <span className="text-[12px] font-bold">{initials}</span>
                      ) : (
                        <span className="h-5 w-5">
                          <Sample2Icon k="user" />
                        </span>
                      )}
                      <span
                        aria-hidden="true"
                        className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[9px] font-bold text-white shadow-[0_2px_6px_rgba(255,120,30,0.55)] ring-1 ring-black/60"
                        style={{
                          backgroundImage:
                            'linear-gradient(90deg, #ff8a2a 0%, #ff5a00 100%)',
                        }}
                      >
                        {unread > 9 ? '9+' : unread}
                      </span>
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="truncate text-[13px] font-semibold text-white">
                          {contact.name}
                        </div>
                        {lastMessage && (
                          <div className="shrink-0 text-[9.5px] text-white/50">
                            {formatRelative(lastMessage.at)}
                          </div>
                        )}
                      </div>
                      <div
                        className={
                          'truncate text-[11px] ' +
                          (row.lastIsDeleted ? 'italic text-white/40' : 'text-white/70')
                        }
                      >
                        {preview}
                      </div>
                    </div>
                    <span className="h-4 w-4 shrink-0 text-orange-300 transition-transform group-hover:translate-x-0.5">
                      <Sample2Icon k="chevronRight" />
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}

        <p className="mt-auto text-center text-[9.5px] text-white/35">
          Unread badges clear the moment the chat is opened.
        </p>
      </div>
    </Sample2BackgroundLayer>
  );
}
