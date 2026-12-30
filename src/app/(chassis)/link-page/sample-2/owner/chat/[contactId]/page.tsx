/**
 * Sample 2 — Owner demo · Conversation view.
 *
 * Shows a single customer's full thread (name / country / contact number
 * card at the top) and lets the owner send replies. Opening the page
 * clears the unread pill for this contact.
 */
'use client';

import Link from 'next/link';
import { use, useEffect, useRef, useState } from 'react';
import { Sample2BackgroundLayer } from '@/lib/sample-2/BackgroundLayer';
import { Sample2Icon } from '@/lib/sample-2/Icons';
import { Sample2OwnerHeader } from '@/lib/sample-2/OwnerHeader';
import {
  appendMessage,
  clearUnread,
  formatShortTime,
  generateId,
  getContact,
  loadThread,
  subscribeChatChanges,
  type Sample2ChatMessage,
  type Sample2Visitor,
} from '@/lib/sample-2/chatStorage';

export default function Sample2OwnerConversationPage({
  params,
}: {
  params: Promise<{ contactId: string }>;
}) {
  const { contactId } = use(params);
  const [contact, setContact] = useState<Sample2Visitor | null | undefined>(
    undefined,
  );
  const [messages, setMessages] = useState<Sample2ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const feedRef = useRef<HTMLDivElement | null>(null);

  // Hydrate contact + thread + clear unread on mount.
  useEffect(() => {
    setContact(getContact(contactId));
    setMessages(loadThread(contactId));
    clearUnread(contactId);
    const unsub = subscribeChatChanges(() => {
      setContact(getContact(contactId));
      setMessages(loadThread(contactId));
    });
    return unsub;
  }, [contactId]);

  // Clear unread again whenever new messages land while open.
  useEffect(() => {
    clearUnread(contactId);
  }, [contactId, messages.length]);

  // Scroll to bottom when messages change.
  useEffect(() => {
    const el = feedRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [messages]);

  function handleSend() {
    const text = draft.trim();
    if (!text || !contact) return;
    appendMessage(contact.id, {
      id: generateId('m'),
      author: 'seller',
      text,
      at: Date.now(),
    });
    setDraft('');
  }

  // Contact not found.
  if (contact === null) {
    return (
      <Sample2BackgroundLayer scrim="strong">
        <div className="relative mx-auto flex w-full max-w-sm flex-1 flex-col gap-2 px-4 pb-3 pt-3">
          <Sample2OwnerHeader
            eyebrow="Owner demo"
            title="Conversation"
            backHref="/link-page/sample-2/owner/contacts"
          />
          <div className="rounded-2xl bg-black/55 p-6 text-center ring-1 ring-inset ring-white/10">
            <div className="text-[12.5px] font-semibold text-white">
              Contact not found
            </div>
            <p className="mt-1 text-[11px] leading-snug text-white/55">
              This conversation is not in this browser&apos;s demo storage. It
              may have been cleared.
            </p>
            <Link
              href="/link-page/sample-2/owner/contacts"
              prefetch={false}
              className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-black/60 px-3 py-1.5 text-[11px] font-semibold text-white ring-1 ring-inset ring-orange-300/40 hover:bg-black/80"
            >
              Back to contacts
              <span className="h-3 w-3">
                <Sample2Icon k="arrowRight" />
              </span>
            </Link>
          </div>
        </div>
      </Sample2BackgroundLayer>
    );
  }

  const loading = contact === undefined;

  return (
    <Sample2BackgroundLayer scrim="strong">
      <div className="relative mx-auto flex min-h-screen max-w-sm flex-col gap-3 px-5 pb-6 pt-5">
        <Sample2OwnerHeader
          eyebrow="Owner demo"
          title={loading ? 'Conversation' : contact.name}
          backHref="/link-page/sample-2/owner/contacts"
        />

        {/* ─── Contact card ───────────────────────────────────────── */}
        <section className="rounded-2xl bg-black/60 p-3 ring-1 ring-inset ring-orange-400/40">
          <div className="flex items-start gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-orange-500/15 text-orange-300 ring-1 ring-inset ring-orange-400/50">
              <span className="h-6 w-6">
                <Sample2Icon k="user" />
              </span>
            </span>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[13.5px] font-semibold text-white">
                {loading ? '—' : contact.name}
              </div>
              <div className="mt-0.5 flex items-center gap-1 text-[11px] text-white/65">
                <span className="h-3 w-3 text-white/55">
                  <Sample2Icon k="globe" />
                </span>
                <span className="truncate">{loading ? '—' : contact.country}</span>
              </div>
              <div className="mt-0.5 flex items-center gap-1 text-[11px] text-white/65">
                <span className="h-3 w-3 text-white/55">
                  <Sample2Icon k="phone" />
                </span>
                <span className="truncate">{loading ? '—' : contact.contact}</span>
              </div>
            </div>
          </div>
        </section>

        {/* ─── Feed ──────────────────────────────────────────────── */}
        <div
          ref={feedRef}
          className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto rounded-2xl bg-black/45 p-3 ring-1 ring-inset ring-white/10"
        >
          {messages.length === 0 ? (
            <div className="my-auto text-center text-[11px] text-white/45">
              No messages in this thread yet.
            </div>
          ) : (
            messages.map((m) => {
              if (m.author === 'system') {
                return (
                  <div
                    key={m.id}
                    className="mx-auto max-w-[80%] rounded-full bg-orange-500/15 px-3 py-1 text-center text-[10.5px] font-medium text-orange-200 ring-1 ring-inset ring-orange-400/40"
                  >
                    {m.text}
                  </div>
                );
              }
              // Owner's view: seller messages ("us") are right-aligned
              // orange; customer messages ("them") are left-aligned dark.
              const mine = m.author === 'seller';
              return (
                <div
                  key={m.id}
                  className={
                    'flex w-full ' + (mine ? 'justify-end' : 'justify-start')
                  }
                >
                  <div
                    className={
                      'max-w-[78%] whitespace-pre-wrap break-words rounded-2xl px-3 py-2 text-[12px] leading-snug ring-1 ring-inset ' +
                      (mine
                        ? 'text-white shadow-[0_6px_18px_rgba(255,120,30,0.3)] ring-orange-300/40'
                        : 'bg-black/65 text-white/90 ring-white/10')
                    }
                    style={
                      mine
                        ? {
                            backgroundImage:
                              'linear-gradient(135deg, #ff8a2a 0%, #ff5a00 100%)',
                          }
                        : undefined
                    }
                  >
                    {m.text}
                    <div
                      className={
                        'mt-1 text-[9px] ' +
                        (mine ? 'text-white/80' : 'text-white/45')
                      }
                    >
                      {formatShortTime(m.at)}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* ─── Composer ──────────────────────────────────────────── */}
        <div className="rounded-2xl bg-black/60 p-2 ring-1 ring-inset ring-white/15">
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                handleSend();
              }
            }}
            disabled={loading}
            rows={draft.includes('\n') ? Math.min(6, draft.split('\n').length) : 1}
            placeholder={loading ? 'Loading…' : `Reply to ${contact.name.split(' ')[0]}…`}
            className="w-full resize-none bg-transparent px-2 py-2 text-[12px] text-white placeholder:text-white/40 focus:outline-none disabled:opacity-60"
          />
          <div className="flex items-center justify-between gap-2 border-t border-white/10 px-1 pt-2">
            <div className="text-[9.5px] text-white/40">
              ⌘/Ctrl + Enter to send
            </div>
            <button
              type="button"
              onClick={handleSend}
              disabled={loading || draft.trim().length === 0}
              className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[11.5px] font-semibold text-white shadow-[0_6px_18px_rgba(255,120,30,0.4)] ring-1 ring-inset ring-orange-300/40 transition-transform active:scale-[0.98] disabled:opacity-40 disabled:shadow-none"
              style={{
                backgroundImage:
                  'linear-gradient(90deg, #ff8a2a 0%, #ff5a00 100%)',
              }}
            >
              Send reply
              <span className="h-3 w-3">
                <Sample2Icon k="send" />
              </span>
            </button>
          </div>
        </div>
      </div>
    </Sample2BackgroundLayer>
  );
}
