/**
 * Sample 2 — Owner demo · Contacts list.
 *
 * Every customer who has started a chat (ever, in this browser) with
 * their latest message preview and an orange unread pill. Tapping a row
 * opens the owner's view of that conversation.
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
  type Sample2ChatMessage,
  type Sample2Visitor,
} from '@/lib/sample-2/chatStorage';

interface Row {
  contact: Sample2Visitor;
  unread: number;
  lastMessage: Sample2ChatMessage | null;
  messageCount: number;
}

function buildRows(): Row[] {
  const contacts = loadContacts();
  const threads = loadAllThreads();
  const unread = loadUnread();
  return contacts.map((c) => {
    const list = threads[c.id] ?? [];
    const lastMessage = list.length > 0 ? (list[list.length - 1] ?? null) : null;
    return {
      contact: c,
      unread: unread[c.id] ?? 0,
      lastMessage,
      messageCount: list.length,
    } satisfies Row;
  });
}

export default function Sample2OwnerContactsPage() {
  const [rows, setRows] = useState<Row[] | null>(null);

  useEffect(() => {
    setRows(buildRows());
    const unsub = subscribeChatChanges(() => setRows(buildRows()));
    return unsub;
  }, []);

  return (
    <Sample2BackgroundLayer scrim="strong">
      <div className="relative mx-auto flex min-h-screen max-w-sm flex-col gap-3 px-5 pb-6 pt-5">
        <Sample2OwnerHeader eyebrow="Owner demo" title="Contacts" />

        <section className="rounded-2xl bg-black/55 p-3 ring-1 ring-inset ring-white/10">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-white/55">
            {rows === null
              ? 'Loading…'
              : rows.length === 0
                ? 'No contacts yet'
                : `${rows.length} contact${rows.length === 1 ? '' : 's'}`}
          </div>
          <p className="mt-1 text-[10.5px] leading-snug text-white/55">
            Everyone who has started a conversation. Tap a contact to open
            their card and continue chatting.
          </p>
        </section>

        {rows === null ? (
          <div className="rounded-2xl bg-black/45 p-6 text-center text-[11.5px] text-white/60 ring-1 ring-inset ring-white/10">
            Loading contacts…
          </div>
        ) : rows.length === 0 ? (
          <div className="rounded-2xl bg-black/45 p-6 text-center ring-1 ring-inset ring-white/10">
            <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-orange-500/15 text-orange-300 ring-1 ring-inset ring-orange-400/40">
              <span className="h-5 w-5">
                <Sample2Icon k="user" />
              </span>
            </div>
            <div className="mt-3 text-[12.5px] font-semibold text-white">
              No conversations yet
            </div>
            <p className="mt-1 text-[11px] leading-snug text-white/55">
              Open the customer chat, introduce yourself, and the new contact
              will appear here instantly.
            </p>
            <Link
              href="/link-page/sample-2/chat"
              prefetch={false}
              className="mt-3 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold text-white shadow-[0_6px_18px_rgba(255,120,30,0.4)] ring-1 ring-inset ring-orange-300/40 transition-transform active:scale-[0.98]"
              style={{
                backgroundImage:
                  'linear-gradient(90deg, #ff8a2a 0%, #ff5a00 100%)',
              }}
            >
              Open customer chat
              <span className="h-3 w-3">
                <Sample2Icon k="arrowRight" />
              </span>
            </Link>
          </div>
        ) : (
          <ul className="flex flex-col gap-2">
            {rows.map(({ contact, unread, lastMessage, messageCount }) => (
              <li key={contact.id}>
                <Link
                  href={`/link-page/sample-2/owner/chat/${contact.id}`}
                  prefetch={false}
                  className="flex items-center gap-3 rounded-2xl bg-black/60 p-3 ring-1 ring-inset ring-white/10 transition-colors hover:ring-orange-400/40"
                >
                  <span className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-black/60 text-white/85 ring-1 ring-inset ring-white/15">
                    <span className="h-5 w-5">
                      <Sample2Icon k="user" />
                    </span>
                    {unread > 0 && (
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
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="truncate text-[13px] font-semibold text-white">
                        {contact.name}
                      </div>
                      {lastMessage && (
                        <div className="shrink-0 text-[9.5px] text-white/45">
                          {formatRelative(lastMessage.at)}
                        </div>
                      )}
                    </div>
                    <div className="mt-0.5 flex items-center gap-1 text-[10.5px] text-white/55">
                      <span className="h-3 w-3 text-white/45">
                        <Sample2Icon k="globe" />
                      </span>
                      <span className="truncate">{contact.country}</span>
                      <span className="mx-1 text-white/25">·</span>
                      <span className="truncate">{contact.contact}</span>
                    </div>
                    <div className="mt-1 truncate text-[10.5px] text-white/60">
                      {lastMessage
                        ? lastMessage.text.split('\n')[0]
                        : `${messageCount} message${messageCount === 1 ? '' : 's'}`}
                    </div>
                  </div>
                  <span className="h-4 w-4 shrink-0 text-white/40">
                    <Sample2Icon k="chevronRight" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}

        <p className="mt-auto text-center text-[9.5px] text-white/35">
          Demo contacts list — stored on this browser only.
        </p>
      </div>
    </Sample2BackgroundLayer>
  );
}
