/**
 * Sample 2 — Owner demo · Conversation view.
 *
 * Shows a single customer's full thread (name / country / contact number
 * card at the top) and lets the owner send replies. Opening the page
 * clears the unread pill for this contact.
 *
 * NX chat parity (2026-12-31): the feed renders through the shared
 * `<ChatBubble>` from `src/components/chat/**` — same reactions,
 * reply-quote strip, long-press menu, delete-for-everyone/for-me,
 * product-card detection and NEX Support badge as the production
 * `/chat/[conversationId]` surface. The viewer is the owner
 * (`SAMPLE2_OWNER_USER_ID`), so seller rows render as "mine" and the
 * visitor's messages render on the left. All mutations are localStorage
 * ops via `chatStorage.ts` — no network, no production backend.
 */
'use client';

import Link from 'next/link';
import { use, useEffect, useRef, useState } from 'react';
import { Sample2BackgroundLayer } from '@/lib/sample-2/BackgroundLayer';
import { Sample2Icon } from '@/lib/sample-2/Icons';
import { Sample2OwnerHeader } from '@/lib/sample-2/OwnerHeader';
import ChatBubble from '@/components/chat/ChatBubble';
import {
  appendMessage,
  clearUnread,
  computeGroupingFlags,
  generateId,
  getContact,
  hideForMe,
  loadThread,
  markThreadRead,
  replyToMessage,
  resolveSenderUserId,
  SAMPLE2_OWNER_USER_ID,
  softDeleteForEveryone,
  subscribeChatChanges,
  toggleReaction,
  toProductionMessage,
  visibleThreadFor,
  type Sample2ChatMessage,
  type Sample2Visitor,
} from '@/lib/sample-2/chatStorage';
import type { Message } from '@/lib/types';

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
  /**
   * In-flight reply pointer — mirrors the visitor-side composer. When
   * non-null, the composer renders a quote strip and the next Send
   * writes a denormalised reply preview via `replyToMessage`.
   */
  const [replyingTo, setReplyingTo] = useState<Sample2ChatMessage | null>(null);
  const feedRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  // Hydrate contact + thread + clear unread on mount. Also mark the
  // thread read from the owner's perspective so the visitor side sees
  // a "Read" delivery label on their outgoing messages.
  useEffect(() => {
    setContact(getContact(contactId));
    setMessages(loadThread(contactId));
    clearUnread(contactId);
    markThreadRead(contactId, SAMPLE2_OWNER_USER_ID);
    const unsub = subscribeChatChanges(() => {
      setContact(getContact(contactId));
      setMessages(loadThread(contactId));
    });
    return unsub;
  }, [contactId]);

  // Clear unread + re-mark read whenever new messages land while open.
  useEffect(() => {
    clearUnread(contactId);
    markThreadRead(contactId, SAMPLE2_OWNER_USER_ID);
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
    const mine: Sample2ChatMessage = {
      id: generateId('m'),
      author: 'seller',
      senderUserId: SAMPLE2_OWNER_USER_ID,
      text,
      at: Date.now(),
      clientMessageId: generateId('cmid'),
    };
    if (replyingTo) {
      replyToMessage(contact.id, replyingTo.id, mine);
      setReplyingTo(null);
    } else {
      appendMessage(contact.id, mine);
    }
    setDraft('');
  }

  /* ─── Production-parity message handlers ─────────────────────── */

  function handleToggleReaction(messageId: string, emoji: string) {
    if (!contact) return;
    toggleReaction(contact.id, messageId, SAMPLE2_OWNER_USER_ID, emoji);
  }

  function handleReply(target: Sample2ChatMessage) {
    setReplyingTo(target);
    textareaRef.current?.focus();
  }

  function handleDeleteForEveryone(messageId: string) {
    if (!contact) return;
    softDeleteForEveryone(contact.id, messageId, SAMPLE2_OWNER_USER_ID);
  }

  function handleDeleteForMe(messageId: string) {
    if (!contact) return;
    hideForMe(contact.id, messageId, SAMPLE2_OWNER_USER_ID);
  }

  function handleOpenProduct(productId: string) {
    if (typeof window !== 'undefined') {
      window.location.href = `/link-page/sample-2/products/${productId}`;
    }
  }

  function resolveAuthorName(userId: string): string {
    if (userId === SAMPLE2_OWNER_USER_ID) return 'You';
    if (contact && userId === contact.id) return contact.name;
    return 'Someone';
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

        {/* ─── Feed ──────────────────────────────────────────────── *
            Light surface so ChatBubble's ink-900 body text is legible.
            Dark phone-frame branding wraps around it, matching the
            visitor-side chat panel. */}
        <div
          ref={feedRef}
          className="flex min-h-0 flex-1 flex-col gap-0 overflow-y-auto rounded-2xl bg-white/95 ring-1 ring-inset ring-ink-200/40 py-1"
        >
          {(() => {
            if (loading) return null;
            // Hide messages the owner has locally deleted for themselves.
            const visible = visibleThreadFor(messages, SAMPLE2_OWNER_USER_ID);
            if (visible.length === 0) {
              return (
                <div className="my-auto px-3 py-6 text-center text-[11px] text-ink-500">
                  No messages in this thread yet.
                </div>
              );
            }
            const grouping = computeGroupingFlags(visible, SAMPLE2_OWNER_USER_ID);
            return visible.map((m, i) => {
              if (m.author === 'system') {
                return (
                  <div
                    key={m.id}
                    className="mx-auto my-1.5 max-w-[80%] rounded-full bg-brand-50 px-3 py-1 text-center text-[10.5px] font-medium text-brand-700 ring-1 ring-inset ring-brand-200/60"
                  >
                    {m.text}
                  </div>
                );
              }
              const senderUserId = resolveSenderUserId(m, contact.id);
              const isOwner = senderUserId === SAMPLE2_OWNER_USER_ID;
              const sender = isOwner
                ? { id: SAMPLE2_OWNER_USER_ID, displayName: 'You' }
                : { id: contact.id, displayName: contact.name };
              const flags =
                grouping[i] ?? { isFirstOfGroup: true, isLastOfGroup: true };
              const prodShaped = toProductionMessage(m, contact.id) as unknown as Message;
              return (
                <ChatBubble
                  key={m.id}
                  message={prodShaped}
                  viewerUserId={SAMPLE2_OWNER_USER_ID}
                  sender={sender}
                  isFirstOfGroup={flags.isFirstOfGroup}
                  isLastOfGroup={flags.isLastOfGroup}
                  onToggleReaction={(emoji) => handleToggleReaction(m.id, emoji)}
                  onReply={() => handleReply(m)}
                  onDeleteForEveryone={() => handleDeleteForEveryone(m.id)}
                  onDeleteForMe={() => handleDeleteForMe(m.id)}
                  onOpenProduct={handleOpenProduct}
                  resolveAuthorName={resolveAuthorName}
                />
              );
            });
          })()}
        </div>

        {/* ─── Composer ──────────────────────────────────────────── */}
        <div className="rounded-2xl bg-black/60 p-2 ring-1 ring-inset ring-white/15">
          {replyingTo && (
            <div className="mb-2 flex items-start gap-2 rounded-xl bg-white/10 px-2.5 py-1.5 ring-1 ring-inset ring-orange-300/35">
              <span className="mt-0.5 inline-block h-full w-[2px] shrink-0 rounded-full bg-gradient-to-b from-[#ffb45a] to-[#ff5a00]" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[10px] font-semibold uppercase tracking-wider text-orange-300/90">
                  Replying to {contact ? resolveAuthorName(resolveSenderUserId(replyingTo, contact.id)) : 'message'}
                </div>
                <div className="truncate text-[11px] text-white/75">
                  {replyingTo.text || '(message)'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setReplyingTo(null)}
                aria-label="Cancel reply"
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-black/40 text-white/70 ring-1 ring-inset ring-white/15 hover:text-white"
              >
                <span className="h-3 w-3">
                  <Sample2Icon k="close" />
                </span>
              </button>
            </div>
          )}
          <textarea
            ref={textareaRef}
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
