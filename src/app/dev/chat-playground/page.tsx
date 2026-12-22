'use client';

/**
 * /dev/chat-playground — isolated harness for the chat toolkit.
 *
 * Exercises every new chat capability end-to-end against the real
 * API routes without retrofitting into PersonalDestination.tsx:
 *   - Create a pending conversation via POST /api/messages
 *   - Accept it via PATCH /api/conversations/:id/status (owner)
 *   - Toggle reactions, reply, delete-for-everyone
 *   - Mark-read, emoji picker, Giphy picker, Sticker picker
 *   - Block / Unblock / Report via BlockReportMenu
 *   - Send product cards and render them with ProductCardMessage
 *
 * Non-production: this route exists for manual QA and the Playwright
 * `chat-actions` spec. Mirrors the status-playground pattern.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Message } from '@/lib/types';
import {
  deleteMessage,
  markConversationRead,
  replyToMessage,
  toggleReaction,
} from '@/lib/chat/client';
import ChatBubble, { type ChatBubbleParticipant } from '@/components/chat/ChatBubble';
import EmojiPicker from '@/components/chat/EmojiPicker';
import GiphyPicker from '@/components/chat/GiphyPicker';
import StickerPicker from '@/components/chat/StickerPicker';
import BlockReportMenu from '@/components/chat/BlockReportMenu';
import { serializeProductCard } from '@/components/chat/ProductCardMessage';

interface ConversationShape {
  id: string;
  status: 'pending' | 'accepted' | 'declined' | 'blocked';
  ownerUserId: string;
  visitorUserId: string;
}

interface SelfShape {
  id: string;
  displayName: string;
  profileImage: string | null;
}

type PickerKind = 'emoji' | 'giphy' | 'sticker' | null;

export default function ChatPlaygroundPage() {
  const [self, setSelf] = useState<SelfShape | null>(null);
  const [ownerUserId, setOwnerUserId] = useState<string>('');
  const [ownerName, setOwnerName] = useState<string>('Owner');
  const [conversation, setConversation] = useState<ConversationShape | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [compose, setCompose] = useState('');
  const [replyTarget, setReplyTarget] = useState<Message | null>(null);
  const [picker, setPicker] = useState<PickerKind>(null);
  const [moderationOpen, setModerationOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [status, setStatus] = useState<'idle' | 'sending' | 'error'>('idle');
  const taRef = useRef<HTMLTextAreaElement | null>(null);

  // Bootstrap: identify the current session via the existing /api/session
  // endpoint. Everything else routes through the normal messaging APIs.
  useEffect(() => {
    (async () => {
      try {
        const res = await fetch('/api/session');
        if (res.ok) {
          const data = await res.json() as { user?: SelfShape };
          if (data.user) setSelf(data.user);
        }
      } catch (err) {
        setNotice(err instanceof Error ? err.message : 'session fetch failed');
      }
    })();
  }, []);

  // Helper: refresh the message history for the current conversation.
  const refreshHistory = useCallback(async (conversationId: string) => {
    const res = await fetch(`/api/messages?conversationId=${encodeURIComponent(conversationId)}`);
    if (!res.ok) return;
    const data = await res.json() as { conversation: ConversationShape; messages: Message[] };
    setConversation(data.conversation);
    setMessages(data.messages);
  }, []);

  // Open or create the conversation with the entered owner id. Uses the
  // existing /api/messages POST — the first message creates a pending
  // conversation, so the playground sends a short bootstrap message to
  // kick off the thread (in a real surface this would be elided).
  async function openConversation() {
    if (!ownerUserId.trim()) { setNotice('Enter the destination user id.'); return; }
    setStatus('sending');
    const res = await fetch('/api/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ownerUserId: ownerUserId.trim(), body: 'Hello from chat playground' }),
    });
    setStatus('idle');
    if (!res.ok) {
      const payload = await res.json().catch(() => ({})) as { error?: string };
      setNotice(`Could not open conversation: ${payload.error ?? res.status}`);
      return;
    }
    const data = await res.json() as { conversation: ConversationShape; message: Message };
    setConversation(data.conversation);
    await refreshHistory(data.conversation.id);
  }

  async function sendMessage() {
    if (!conversation || !self) return;
    const body = compose.trim();
    if (!body) return;
    setStatus('sending');
    if (replyTarget) {
      const res = await replyToMessage(replyTarget.id, body);
      setStatus(res.ok ? 'idle' : 'error');
      if (!res.ok) { setNotice(`Reply failed (${res.code})`); return; }
      setReplyTarget(null);
    } else {
      const res = await fetch('/api/messages', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ownerUserId: conversation.ownerUserId, body }),
      });
      setStatus(res.ok ? 'idle' : 'error');
      if (!res.ok) { setNotice(`Send failed (${res.status})`); return; }
    }
    setCompose('');
    await refreshHistory(conversation.id);
  }

  async function handleReact(message: Message, emoji: string) {
    const res = await toggleReaction(message.id, emoji);
    if (!res.ok) { setNotice(`Reaction failed (${res.code})`); return; }
    if (conversation) await refreshHistory(conversation.id);
  }

  async function handleDelete(message: Message) {
    const res = await deleteMessage(message.id);
    if (!res.ok) { setNotice(`Delete failed (${res.code})`); return; }
    if (conversation) await refreshHistory(conversation.id);
  }

  async function handleMarkRead() {
    if (!conversation) return;
    const res = await markConversationRead(conversation.id);
    if (res.ok) {
      setNotice(`Marked ${res.data.flipped} message${res.data.flipped === 1 ? '' : 's'} as read.`);
      await refreshHistory(conversation.id);
    } else {
      setNotice(`Mark read failed (${res.code})`);
    }
  }

  async function handleModerationChange(next: 'accepted' | 'blocked') {
    if (!conversation) return;
    const res = await fetch(`/api/conversations/${conversation.id}/status`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ status: next }),
    });
    if (!res.ok) { setNotice(`Status change failed (${res.status})`); return; }
    await refreshHistory(conversation.id);
  }

  function insertIntoCompose(text: string) {
    const el = taRef.current;
    if (!el) { setCompose((v) => v + text); return; }
    const start = el.selectionStart ?? el.value.length;
    const end = el.selectionEnd ?? el.value.length;
    const next = el.value.slice(0, start) + text + el.value.slice(end);
    setCompose(next);
    // Restore caret after the insertion in the next microtask so React
    // has re-rendered with the new value.
    Promise.resolve().then(() => {
      if (!el) return;
      const pos = start + text.length;
      el.focus();
      el.setSelectionRange(pos, pos);
    });
  }

  async function sendProductCardSample() {
    if (!conversation) return;
    const body = serializeProductCard(
      {
        id: 'sample-product',
        title: 'Walnut side table',
        priceMinor: 12500,
        currency: 'GBP',
        image: null,
        shopUserId: conversation.ownerUserId,
      },
      'I saw this in your shop — is it still available?',
    );
    const res = await fetch('/api/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ownerUserId: conversation.ownerUserId, body }),
    });
    if (!res.ok) setNotice(`Product card send failed (${res.status})`);
    else await refreshHistory(conversation.id);
  }

  async function sendGiphy(url: string) {
    if (!conversation) return;
    const body = `[GIF]\n${url}`;
    await fetch('/api/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ownerUserId: conversation.ownerUserId, body }),
    });
    await refreshHistory(conversation.id);
  }

  const resolveAuthorName = useCallback((userId: string) => {
    if (self && userId === self.id) return self.displayName;
    if (conversation && userId === conversation.ownerUserId) return ownerName;
    return 'Someone';
  }, [self, conversation, ownerName]);

  const groups = useMemo(() => messages, [messages]);

  return (
    <main className="min-h-screen bg-ink-50 py-4">
      <div className="max-w-md mx-auto bg-white border border-ink-200 rounded-xl overflow-hidden flex flex-col">
        <header className="px-4 py-3 border-b border-ink-100 flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <h1 className="text-sm font-semibold text-ink-900 m-0">Chat playground</h1>
            <div className="text-[11px] text-ink-500">Isolated harness · real API</div>
          </div>
          {conversation && (
            <button
              type="button"
              onClick={() => setModerationOpen((v) => !v)}
              aria-label="Moderation menu"
              className="text-xs px-2 py-1 rounded-md bg-ink-100 hover:bg-ink-200 text-ink-800"
            >
              ⋯
            </button>
          )}
        </header>

        {!conversation && (
          <div className="p-4 flex flex-col gap-2">
            <label className="text-xs text-ink-700">
              Destination user id
              <input
                value={ownerUserId}
                onChange={(e) => setOwnerUserId(e.target.value)}
                className="mt-1 block w-full text-sm border border-ink-200 rounded px-2 py-1"
                placeholder="usr_..."
              />
            </label>
            <label className="text-xs text-ink-700">
              Display name (for your UI only)
              <input
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                className="mt-1 block w-full text-sm border border-ink-200 rounded px-2 py-1"
              />
            </label>
            <button
              type="button"
              onClick={openConversation}
              disabled={status === 'sending'}
              className="mt-1 text-sm px-3 py-1.5 rounded-md bg-brand-500 hover:bg-brand-600 disabled:bg-ink-300 text-white"
            >
              Open conversation
            </button>
          </div>
        )}

        {conversation && (
          <div className="flex-1 flex flex-col">
            <div className="flex-1 min-h-[280px] max-h-[520px] overflow-y-auto">
              {groups.length === 0 && (
                <div className="p-4 text-sm text-ink-500 text-center">No messages yet.</div>
              )}
              {groups.map((m, i) => {
                const prev = i > 0 ? groups[i - 1] : undefined;
                const next = i < groups.length - 1 ? groups[i + 1] : undefined;
                const sameAsPrev = !!prev && prev.senderUserId === m.senderUserId;
                const sameAsNext = !!next && next.senderUserId === m.senderUserId;
                const isFirstOfGroup = !sameAsPrev;
                const isLastOfGroup = !sameAsNext;
                const senderIsMe = self && m.senderUserId === self.id;
                const sender: ChatBubbleParticipant = senderIsMe
                  ? { id: self!.id, displayName: self!.displayName, profileImage: self!.profileImage }
                  : { id: m.senderUserId, displayName: ownerName };
                return (
                  <ChatBubble
                    key={m.id}
                    message={m}
                    viewerUserId={self?.id ?? ''}
                    sender={sender}
                    isFirstOfGroup={isFirstOfGroup}
                    isLastOfGroup={isLastOfGroup}
                    onToggleReaction={(emoji) => handleReact(m, emoji)}
                    onReply={() => setReplyTarget(m)}
                    onDeleteForEveryone={() => handleDelete(m)}
                    onDeleteForMe={() => setNotice('Device-local delete-for-me is not wired in the playground.')}
                    resolveAuthorName={resolveAuthorName}
                  />
                );
              })}
            </div>

            {replyTarget && (
              <div className="flex items-start gap-2 px-3 py-2 border-t border-ink-100 bg-brand-50/40">
                <div className="min-w-0 flex-1 text-[12px] text-ink-700">
                  <div className="font-semibold text-brand-700">
                    Replying to {resolveAuthorName(replyTarget.senderUserId)}
                  </div>
                  <div className="truncate">{replyTarget.body}</div>
                </div>
                <button
                  type="button"
                  onClick={() => setReplyTarget(null)}
                  aria-label="Cancel reply"
                  className="shrink-0 h-6 w-6 grid place-items-center rounded-full text-ink-500 hover:bg-ink-100"
                >×</button>
              </div>
            )}

            <div className="relative p-2 border-t border-ink-100 flex items-end gap-1.5">
              <button
                type="button"
                aria-label="Open emoji picker"
                onClick={() => setPicker((p) => (p === 'emoji' ? null : 'emoji'))}
                className="shrink-0 h-9 w-9 grid place-items-center rounded-full bg-white border border-ink-200 hover:bg-ink-50 text-ink-700"
              >
                <span aria-hidden="true">😊</span>
              </button>
              <button
                type="button"
                aria-label="Open GIF picker"
                onClick={() => setPicker((p) => (p === 'giphy' ? null : 'giphy'))}
                className="shrink-0 h-9 w-9 grid place-items-center text-[11px] font-semibold rounded-full bg-white border border-ink-200 hover:bg-ink-50 text-ink-700"
              >
                GIF
              </button>
              <button
                type="button"
                aria-label="Open sticker picker"
                onClick={() => setPicker((p) => (p === 'sticker' ? null : 'sticker'))}
                className="shrink-0 h-9 w-9 grid place-items-center rounded-full bg-white border border-ink-200 hover:bg-ink-50 text-ink-700"
              >
                <span aria-hidden="true">🖼️</span>
              </button>
              <textarea
                ref={taRef}
                value={compose}
                onChange={(e) => setCompose(e.target.value)}
                placeholder="Type a message"
                aria-label="Message compose"
                rows={1}
                className="flex-1 min-w-0 px-2 py-1.5 text-sm border border-ink-200 rounded-md focus:outline-none focus:ring-2 focus:ring-brand-500 resize-none"
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void sendMessage();
                  }
                }}
              />
              <button
                type="button"
                onClick={sendMessage}
                disabled={status === 'sending' || !compose.trim()}
                className="shrink-0 text-xs px-3 py-1.5 rounded-md bg-brand-500 hover:bg-brand-600 disabled:bg-ink-300 text-white"
              >
                Send
              </button>

              {picker && (
                <div className="absolute bottom-full left-2 mb-1">
                  {picker === 'emoji' && (
                    <EmojiPicker
                      onPick={(e) => { insertIntoCompose(e); }}
                      onClose={() => setPicker(null)}
                    />
                  )}
                  {picker === 'giphy' && (
                    <GiphyPicker
                      onPick={(gif) => { void sendGiphy(gif.url); setPicker(null); }}
                      onClose={() => setPicker(null)}
                    />
                  )}
                  {picker === 'sticker' && (
                    <StickerPicker
                      onPick={(dataUrl) => { insertIntoCompose(`[STICKER]\n${dataUrl.slice(0, 80)}…`); setPicker(null); }}
                      onClose={() => setPicker(null)}
                    />
                  )}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 px-3 py-2 border-t border-ink-100 text-[11px] text-ink-700 bg-ink-50">
              <button type="button" onClick={handleMarkRead} className="px-2 py-1 rounded bg-white border border-ink-200 hover:bg-ink-100">Mark read</button>
              <button type="button" onClick={sendProductCardSample} className="px-2 py-1 rounded bg-white border border-ink-200 hover:bg-ink-100">Send sample product card</button>
              <span>Status: {conversation.status}</span>
            </div>
          </div>
        )}

        {moderationOpen && conversation && self && (
          <div className="absolute right-4 top-14 z-40">
            <BlockReportMenu
              conversationId={conversation.id}
              subjectUserId={conversation.ownerUserId === self.id ? conversation.visitorUserId : conversation.ownerUserId}
              subjectDisplayName={ownerName}
              viewerIsOwner={conversation.ownerUserId === self.id}
              currentStatus={conversation.status}
              onStatusChange={handleModerationChange}
              onRemoveFromHome={() => setNotice('Removed from home screen (client-only placeholder).')}
              onClose={() => setModerationOpen(false)}
            />
          </div>
        )}

        {notice && (
          <div role="status" aria-live="polite" className="px-3 py-1.5 text-[11px] text-ink-600 border-t border-ink-100 bg-yellow-50">
            {notice}
            <button type="button" onClick={() => setNotice(null)} aria-label="Dismiss notice" className="ml-2 text-ink-500 hover:text-ink-700">×</button>
          </div>
        )}
      </div>
    </main>
  );
}
