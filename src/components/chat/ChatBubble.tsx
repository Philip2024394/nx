'use client';

/**
 * ChatBubble — self-contained message row used by the chat playground
 * and the chat test harness.
 *
 * Deliberately separate from the existing BubbleShell in
 * PersonalDestination.tsx so we can exercise every new chat action
 * (reply / react / delete / long-press menu) end-to-end without
 * retrofitting into the much larger PersonalDestination component.
 *
 * Renders:
 *   - sender name + time (first-of-group)
 *   - optional reply preview strip when this message quotes another
 *   - the body (plain, product-card, or GIF)
 *   - reactions row
 *   - "mine" delivery label on last-of-group
 *   - kebab trigger that opens the MessageActions menu
 *   - tombstone body when deletedForEveryoneAt is set
 */

import { useRef, useState } from 'react';
import Avatar from '@/components/Avatar';
import type { Message } from '@/lib/types';
import ReactionRow from './ReactionRow';
import ReplyPreview from './ReplyPreview';
import MessageActions from './MessageActions';
import ProductCardMessage, { PRODUCT_CARD_PREFIX } from './ProductCardMessage';
import FindItOfferCardMessage, { FIND_IT_OFFER_PREFIX } from './FindItOfferCardMessage';

export interface ChatBubbleParticipant {
  id: string;
  displayName: string;
  profileImage?: string | null;
}

export default function ChatBubble({
  message,
  viewerUserId,
  sender,
  isFirstOfGroup,
  isLastOfGroup,
  onToggleReaction,
  onReply,
  onDeleteForEveryone,
  onDeleteForMe,
  onOpenProduct,
  onOpenFindItRequest,
  resolveAuthorName,
}: {
  message: Message;
  viewerUserId: string;
  sender: ChatBubbleParticipant;
  isFirstOfGroup: boolean;
  isLastOfGroup: boolean;
  onToggleReaction?: (emoji: string) => void | Promise<void>;
  onReply?: () => void;
  onDeleteForEveryone?: () => void | Promise<void>;
  onDeleteForMe?: () => void;
  onOpenProduct?: (productId: string) => void;
  /**
   * Host-controlled navigation for [FIND_IT_OFFER] chat cards. The card
   * is deep-link only — Accept/Decline always happen inside the Find It
   * detail page so the find-it store stays the single authority.
   */
  onOpenFindItRequest?: (requestId: string) => void;
  /** Map a userId → display name for the reply preview strip. */
  resolveAuthorName?: (userId: string) => string;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const mine = message.senderUserId === viewerUserId;
  const deleted = !!message.deletedForEveryoneAt;

  // Touch long-press to open the MessageActions menu. The kebab button
  // remains the pointer/keyboard affordance; long-press mirrors the
  // iMessage/WhatsApp interaction on mobile. We only open on pointerup
  // if the pointer has not moved beyond a small threshold — a scroll
  // gesture starting on a bubble must not fire the menu.
  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pressOrigin = useRef<{ x: number; y: number } | null>(null);
  const pressFired = useRef(false);
  const LONG_PRESS_MS = 450;
  const MOVE_TOLERANCE_PX = 10;

  function clearPressTimer() {
    if (longPressTimer.current) {
      clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
  }
  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (deleted || e.pointerType === 'mouse') return;
    pressOrigin.current = { x: e.clientX, y: e.clientY };
    pressFired.current = false;
    clearPressTimer();
    longPressTimer.current = setTimeout(() => {
      pressFired.current = true;
      setMenuOpen(true);
    }, LONG_PRESS_MS);
  }
  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!pressOrigin.current) return;
    const dx = e.clientX - pressOrigin.current.x;
    const dy = e.clientY - pressOrigin.current.y;
    if (Math.hypot(dx, dy) > MOVE_TOLERANCE_PX) clearPressTimer();
  }
  function handlePointerEnd() {
    clearPressTimer();
    pressOrigin.current = null;
  }

  const createdTime = new Date(message.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  return (
    <div
      data-message-id={message.id}
      className={`flex gap-3 ${isFirstOfGroup ? 'pt-3' : 'pt-0.5'} ${isLastOfGroup ? 'pb-3 border-b border-ink-200/60' : 'pb-0'} px-3`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      onContextMenu={(e) => {
        // Prevent the browser's native long-press context menu from
        // competing with our MessageActions popover on mobile Safari.
        if (pressFired.current) e.preventDefault();
      }}
    >
      <div className="shrink-0 w-9">
        {isFirstOfGroup && (
          <Avatar name={sender.displayName} src={sender.profileImage ?? undefined} size={36} />
        )}
      </div>
      <div className="min-w-0 flex-1 flex flex-col relative">
        {isFirstOfGroup && (
          <div className="flex items-baseline gap-2">
            <span className="font-semibold text-[14px] text-ink-900 truncate">{sender.displayName}</span>
            {message.sentByHq && (
              <span
                aria-label="Sent by NEX Support on behalf of this account"
                className="inline-flex items-center shrink-0 rounded-full px-1.5 py-[1px] text-[9px] font-semibold uppercase tracking-wider bg-brand-500 text-white"
                title="This message was sent by a NEX Support operator on behalf of the account owner."
              >
                NEX Support
              </span>
            )}
            <span className="ml-auto shrink-0 text-[11px] text-ink-400">{createdTime}</span>
          </div>
        )}
        {message.replyToPreview && (
          <ReplyPreview
            preview={message.replyToPreview}
            authorName={resolveAuthorName ? resolveAuthorName(message.replyToPreview.senderUserId) : 'Someone'}
          />
        )}
        <div className="text-[15px] leading-snug text-ink-900 mt-0.5 flex items-start gap-2">
          <div className="min-w-0 flex-1">
            {deleted ? (
              <span className="italic text-ink-500">Message deleted</span>
            ) : message.body.startsWith(PRODUCT_CARD_PREFIX) ? (
              <ProductCardMessage body={message.body} onOpenProduct={onOpenProduct} />
            ) : message.body.startsWith(FIND_IT_OFFER_PREFIX) ? (
              <FindItOfferCardMessage body={message.body} onOpenRequest={onOpenFindItRequest} />
            ) : (
              <span className="whitespace-pre-wrap break-words">{message.body}</span>
            )}
          </div>
          {!deleted && (
            <button
              type="button"
              aria-label="Message actions"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((v) => !v)}
              className="shrink-0 h-7 w-7 grid place-items-center rounded-full text-ink-400 hover:text-ink-700 hover:bg-ink-100 focus:outline-none focus:ring-2 focus:ring-brand-500"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <circle cx="12" cy="6" r="1.6" />
                <circle cx="12" cy="12" r="1.6" />
                <circle cx="12" cy="18" r="1.6" />
              </svg>
            </button>
          )}
        </div>
        {menuOpen && (
          <div className="absolute right-0 top-8 z-30">
            <MessageActions
              target={{ id: message.id, body: message.body, mine, deletedForEveryoneAt: message.deletedForEveryoneAt }}
              onReact={onToggleReaction}
              onReply={onReply}
              onDelete={onDeleteForEveryone}
              onDeleteForMe={onDeleteForMe}
              onClose={() => setMenuOpen(false)}
            />
          </div>
        )}
        <ReactionRow
          reactions={message.reactions}
          viewerUserId={viewerUserId}
          onToggle={(emoji) => onToggleReaction?.(emoji)}
        />
        {isLastOfGroup && mine && !deleted && (
          <div className="mt-1 inline-flex items-center gap-1 text-[11px] text-ink-400">
            {message.readAt ? (
              <span aria-label="Read">Read</span>
            ) : (
              <span>Sent</span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
