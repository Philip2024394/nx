/**
 * Sample 2 — Chat "checkout" interface.
 *
 * Demo flow:
 *   1. First-time visitors see the welcome modal (name / country / contact).
 *      Returning visitors skip it.
 *   2. The visitor's intro is auto-inserted as the opening chat message so
 *      the (demo) seller can see who they are.
 *   3. Header shows the visitor's name with their country underneath.
 *   4. All messages are persisted to shared Sample-2 chat storage keyed by
 *      visitor id. The owner demo surfaces at /link-page/sample-2/owner/*
 *      read from the same storage.
 *
 * No real seller, no real payment, no network calls. Replies from the
 * seller on this page are canned demo responses; the owner surface can
 * send its own replies into the same thread.
 */
'use client';

import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Sample2BackgroundLayer } from '@/lib/sample-2/BackgroundLayer';
import { Sample2CartBadge } from '@/lib/sample-2/CartBadge';
import { Sample2Icon } from '@/lib/sample-2/Icons';
import { useSample2Cart } from '@/lib/sample-2/CartProvider';
import {
  SAMPLE_2_PRODUCTS,
  findSample2Product,
  formatSample2Price,
} from '@/lib/sample-2/catalogue';
import ChatBubble from '@/components/chat/ChatBubble';
import {
  appendMessage,
  buildIntroMessageText,
  clearThread,
  computeGroupingFlags,
  generateId,
  hideForMe,
  incrementUnread,
  loadThread,
  markThreadRead,
  replyToMessage,
  resolveSenderUserId,
  softDeleteForEveryone,
  subscribeChatChanges,
  SAMPLE2_OWNER_USER_ID,
  toggleReaction,
  toProductionMessage,
  visibleThreadFor,
  type Sample2ChatMessage,
  type Sample2IntroContext,
} from '@/lib/sample-2/chatStorage';
import type { Message } from '@/lib/types';
import { useSample2Visitor } from '@/lib/sample-2/VisitorProvider';
import {
  Sample2WelcomeModal,
  type Sample2WelcomeSubmit,
} from '@/lib/sample-2/WelcomeModal';
import {
  DEFAULT_SAMPLE2_CHAT_SETTINGS,
  loadSample2ChatSettings,
  type Sample2ChatSettings,
} from '@/lib/sample-2/chatSettings';
import {
  dismissInvitedBy,
  loadInvitedBy,
  seedDemoInboundIfFirstVisit,
  subscribeInvitedBy,
  type Sample2InvitedBy,
} from '@/lib/sample-2/friendsStorage';

/**
 * Narrow shape of the non-standard BeforeInstallPromptEvent — enough for
 * the "Add to home screen" CTA. Only Chromium-based browsers fire it; iOS
 * Safari falls back to the inline Share → Add to Home Screen instructions.
 */
interface Sample2InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

function Sample2ChatInner() {
  const search = useSearchParams();
  const fromCart = search?.get('from') === 'cart';
  const { lines, hydrated: cartHydrated, clear } = useSample2Cart();
  const { visitor, hydrated: visitorHydrated, register } = useSample2Visitor();

  const resolved = useMemo(
    () =>
      lines
        .map((l) => {
          const product = findSample2Product(l.slug);
          return product ? { line: l, product } : null;
        })
        .filter((x): x is NonNullable<typeof x> => x !== null),
    [lines],
  );

  const subtotalMinor = resolved.reduce(
    (n, { line, product }) => n + product.priceMinor * line.qty,
    0,
  );

  const composedOrder = useMemo(() => {
    if (resolved.length === 0) return '';
    const header = 'I would like to order:';
    const body = resolved
      .map(
        ({ line, product }) =>
          `• ${line.qty} × ${product.name} — ${formatSample2Price(product.priceMinor * line.qty)}`,
      )
      .join('\n');
    return `${header}\n${body}\n\nSubtotal: ${formatSample2Price(subtotalMinor)}`;
  }, [resolved, subtotalMinor]);

  const [messages, setMessages] = useState<Sample2ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [sellerTyping, setSellerTyping] = useState(false);
  const [orderPlaced, setOrderPlaced] = useState(false);
  const [welcomeDismissed, setWelcomeDismissed] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<Sample2InstallPromptEvent | null>(null);
  const [installState, setInstallState] = useState<'idle' | 'installed' | 'instructions'>('idle');
  /**
   * In-flight reply pointer — when non-null, the composer renders a
   * quote strip above the textarea and the next Send call writes a
   * `replyToPreview` via `replyToMessage`. Mirrors the production
   * reply-compose state in `/components/InboxClient.tsx`.
   */
  const [replyingTo, setReplyingTo] = useState<Sample2ChatMessage | null>(null);
  /**
   * Device-local chat settings (sample-2 scoped). Loaded once on mount
   * and then used to gate the typing indicator + read-receipt
   * behaviour, mirroring how the production chat honours the
   * equivalent /settings/chat flags.
   */
  const [chatPrefs, setChatPrefs] = useState<Sample2ChatSettings>(
    DEFAULT_SAMPLE2_CHAT_SETTINGS,
  );
  const feedRef = useRef<HTMLDivElement | null>(null);
  const prefilledRef = useRef(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  /**
   * Detect coarse pointer (phones / tablets). On those devices the
   * virtual-keyboard "Send" key dispatches Enter — we treat plain
   * Enter as a Send trigger so iOS and Android keypads feel native.
   * Desktop keeps the existing ⌘/Ctrl + Enter shortcut, so no UI
   * affordance changes.
   */
  const [isCoarsePointer, setIsCoarsePointer] = useState(false);

  // Hydrate chat prefs once on mount.
  useEffect(() => {
    setChatPrefs(loadSample2ChatSettings());
  }, []);

  // ─── Invited-by attribution ─────────────────────────────────────
  // The strip above the composer credits whoever brought this user
  // onto the app. Seeded to "X Rated Boss" on first visit; written
  // on accept-inbound thereafter. Sticky dismiss via the × control.
  const [invitedBy, setInvitedBy] = useState<Sample2InvitedBy | null>(null);
  useEffect(() => {
    // Ensure the seed has run so the strip is populated even if the
    // user lands on /chat before visiting Contacts. Idempotent.
    seedDemoInboundIfFirstVisit();
    setInvitedBy(loadInvitedBy());
    const unsub = subscribeInvitedBy(() => setInvitedBy(loadInvitedBy()));
    return unsub;
  }, []);

  // Track pointer-coarseness so mobile Enter sends, desktop requires
  // ⌘/Ctrl + Enter. Updates live if the user plugs in a keyboard.
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mql = window.matchMedia('(pointer: coarse)');
    setIsCoarsePointer(mql.matches);
    const handler = (e: MediaQueryListEvent) => setIsCoarsePointer(e.matches);
    mql.addEventListener('change', handler);
    return () => mql.removeEventListener('change', handler);
  }, []);

  // Capture the browser's install prompt so the CTA button can trigger it.
  useEffect(() => {
    function onBeforeInstall(e: Event) {
      e.preventDefault();
      setInstallPrompt(e as Sample2InstallPromptEvent);
    }
    function onInstalled() {
      setInstallPrompt(null);
      setInstallState('installed');
    }
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  async function handleInstall() {
    if (installPrompt) {
      try {
        await installPrompt.prompt();
        const choice = await installPrompt.userChoice;
        if (choice.outcome === 'accepted') setInstallState('installed');
        setInstallPrompt(null);
      } catch {
        setInstallState('instructions');
      }
    } else {
      // iOS / unsupported — show inline Add to Home Screen instructions.
      setInstallState('instructions');
    }
  }

  // Hydrate thread from storage whenever the visitor changes. Also mark
  // any messages from the opposite side as read so the owner's delivery
  // label flips from "Sent" to "Read" the moment the visitor looks at
  // the thread — mirrors production `/api/conversations/[id]/read`.
  useEffect(() => {
    if (!visitor) return;
    if (chatPrefs.privacy.readReceipts) markThreadRead(visitor.id, visitor.id);
    setMessages(loadThread(visitor.id));
    const unsub = subscribeChatChanges(() => {
      setMessages(loadThread(visitor.id));
    });
    return unsub;
  }, [visitor, chatPrefs.privacy.readReceipts]);

  // Whenever new messages arrive while the visitor has the thread open,
  // mark them read immediately. Production polls every 6s and re-marks
  // on each delta; sample-2 mirrors the invariant.
  useEffect(() => {
    if (!visitor) return;
    if (messages.length === 0) return;
    if (chatPrefs.privacy.readReceipts) markThreadRead(visitor.id, visitor.id);
  }, [visitor, messages.length, chatPrefs.privacy.readReceipts]);

  // Prefill the draft with the composed order (once) when arriving from cart.
  useEffect(() => {
    if (prefilledRef.current) return;
    if (!cartHydrated) return;
    if (!visitor) return;
    if (!fromCart) return;
    if (!composedOrder) return;
    setDraft(composedOrder);
    prefilledRef.current = true;
  }, [cartHydrated, visitor, fromCart, composedOrder]);

  // Keep the feed scrolled to the bottom.
  useEffect(() => {
    const el = feedRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [messages, sellerTyping]);

  function handleSend() {
    if (!visitor) return;
    const text = draft.trim();
    if (!text) return;
    const looksLikeOrder =
      text.includes('would like to order') || text.includes('Subtotal:');
    // Every outgoing message gets a client-minted idempotency token so
    // that a Send-button double-tap or useEffect-triggered re-send does
    // not duplicate the row. Mirrors the production `clientMessageId`
    // dedup on `/api/messages`.
    const mine: Sample2ChatMessage = {
      id: generateId('m'),
      author: 'customer',
      senderUserId: visitor.id,
      text,
      at: Date.now(),
      clientMessageId: generateId('cmid'),
    };
    // Reply-aware send — when the visitor has quoted a message, write
    // the denormalised preview so the quote strip survives if the
    // target is later soft-deleted-for-everyone.
    if (replyingTo) {
      replyToMessage(visitor.id, replyingTo.id, mine);
      setReplyingTo(null);
    } else {
      appendMessage(visitor.id, mine);
    }
    incrementUnread(visitor.id);
    setDraft('');
    // Honour the viewer's typing-indicator preference, matching how
    // production surfaces the same flag on /settings/chat.
    if (chatPrefs.privacy.typingIndicator) setSellerTyping(true);
    window.setTimeout(() => {
      setSellerTyping(false);
      if (looksLikeOrder && resolved.length > 0) {
        appendMessage(visitor.id, {
          id: generateId('m'),
          author: 'seller',
          senderUserId: SAMPLE2_OWNER_USER_ID,
          text:
            `Got it — I've pencilled in ${resolved.length} line${resolved.length === 1 ? '' : 's'} at ${formatSample2Price(subtotalMinor)}. ` +
            `I'll confirm shipping and a final total in a moment. Want me to lock it in?`,
          at: Date.now(),
        });
        window.setTimeout(() => {
          appendMessage(visitor.id, {
            id: generateId('m'),
            author: 'system',
            senderUserId: SAMPLE2_OWNER_USER_ID,
            text:
              'Order #SMP-' +
              Math.random().toString(36).slice(2, 7).toUpperCase() +
              ' saved to the sample ledger.',
            at: Date.now(),
          });
          setOrderPlaced(true);
        }, 900);
      } else {
        appendMessage(visitor.id, {
          id: generateId('m'),
          author: 'seller',
          senderUserId: SAMPLE2_OWNER_USER_ID,
          text: "Thanks — I've flagged this for the sample seller. In the real app this would route to the live scaffolders desk.",
          at: Date.now(),
        });
      }
    }, 650);
  }

  /* ─── Production-parity message-level handlers ──────────────────
     Each handler mirrors the semantics of the equivalent production
     route (`/api/messages/[id]/react`, `/api/messages/[id]/reply`,
     `DELETE /api/messages/[id]`, device-local hide) but operates
     entirely on localStorage. The `subscribeChatChanges` effect re-
     renders the feed automatically once storage flips. */

  function handleToggleReaction(messageId: string, emoji: string) {
    if (!visitor) return;
    toggleReaction(visitor.id, messageId, visitor.id, emoji);
  }

  function handleReply(target: Sample2ChatMessage) {
    setReplyingTo(target);
    // Focus the composer so the viewer can start typing immediately.
    textareaRef.current?.focus();
  }

  function handleDeleteForEveryone(messageId: string) {
    if (!visitor) return;
    softDeleteForEveryone(visitor.id, messageId, visitor.id);
  }

  function handleDeleteForMe(messageId: string) {
    if (!visitor) return;
    hideForMe(visitor.id, messageId, visitor.id);
  }

  function handleOpenProduct(productId: string) {
    // Sample-2 product slug === id. Linking to the public detail page
    // keeps the demo contained and matches the "Open product" NX CTA.
    if (typeof window !== 'undefined') {
      window.location.href = `/link-page/sample-2/products/${productId}`;
    }
  }

  /**
   * Resolve a userId to a display name for the reply quote strip. The
   * visitor is "You" from the visitor's perspective; everyone else is
   * labelled "Sample seller" so the demo reads cleanly without us
   * needing to model a seller name.
   */
  function resolveAuthorName(userId: string): string {
    if (!visitor) return 'Someone';
    if (userId === visitor.id) return 'You';
    return 'Sample seller';
  }

  /** Enrich seller messages with a stable participant id for ChatBubble. */
  const seller = { id: SAMPLE2_OWNER_USER_ID, displayName: 'Sample seller' } as const;

  function handleClearAfterOrder() {
    if (!visitor) return;
    clear();
    appendMessage(visitor.id, {
      id: generateId('m'),
      author: 'system',
      senderUserId: SAMPLE2_OWNER_USER_ID,
      text: 'Bag cleared.',
      at: Date.now(),
    });
    setOrderPlaced(false);
  }

  function handleWelcome(data: Sample2WelcomeSubmit) {
    const v = register({
      name: data.name,
      country: data.country,
      contact: data.contact,
    });
    // Brand new visitor id — guarantee a clean thread before seeding.
    clearThread(v.id);

    const ctx: Sample2IntroContext = {};
    if (data.message.trim().length > 0) ctx.message = data.message;

    // Unified container cart: carousel adds + seeded site-cart items.
    const orderLines = data.containerCart
      .map((ci) => {
        const p = findSample2Product(ci.slug);
        if (!p) return null;
        return {
          qty: ci.qty,
          name: p.name,
          lineMinor: p.priceMinor * ci.qty,
        };
      })
      .filter((l): l is { qty: number; name: string; lineMinor: number } => l !== null);

    if (orderLines.length > 0) {
      const orderSubtotalMinor = orderLines.reduce(
        (n, l) => n + l.lineMinor,
        0,
      );
      ctx.order = {
        lines: orderLines,
        subtotalMinor: orderSubtotalMinor,
        formatPrice: formatSample2Price,
      };
      // Suppress the "Compose order message" prefill — the order is in the intro already.
      prefilledRef.current = true;
    }

    appendMessage(v.id, {
      id: generateId('m'),
      author: 'customer',
      senderUserId: v.id,
      text: buildIntroMessageText(v, ctx),
      at: Date.now(),
      clientMessageId: generateId('cmid'),
    });
    incrementUnread(v.id);

    // Canned seller welcome a moment later. Copy sealed 2026-12-31:
    // greets new users with the X-Rated Boss opener so the first
    // message the visitor reads invites them to describe their need.
    // The install CTA is preserved underneath so the add-to-home-screen
    // affordance stays discoverable without cluttering the greeting.
    window.setTimeout(() => {
      appendMessage(v.id, {
        id: generateId('m'),
        author: 'seller',
        senderUserId: SAMPLE2_OWNER_USER_ID,
        text:
          'X Rated Boss welcome to our chat — please feel free to drop a ' +
          'message below regarding our products or service and our team ' +
          'will get back to you soon.',
        at: Date.now(),
        cta: 'install',
      });
    }, 700);
  }

  return (
    <Sample2BackgroundLayer scrim="strong">
      <div className="relative mx-auto flex w-full max-w-sm flex-1 flex-col gap-2 px-4 pb-3 pt-3">
        {/* ─── Seller card ─────────────────────────────────────────── *
            Edited 2026-12-31 per owner: the previous slim header
            (burger + cart badge) was removed entirely; the burger now
            lives INSIDE this seller container, immediately to the right
            of the Bag link. Rationale: one container carries all the
            top-of-page affordances, so the phone's vertical real estate
            is not spent on a separate header row. Visitor identity,
            thread actions and back-to-link-page remain inside the side
            drawer the burger opens. */}
        <section className="flex items-center gap-3 rounded-2xl bg-black/60 p-3 ring-1 ring-inset ring-orange-400/40">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-orange-500/15 text-orange-300 ring-1 ring-inset ring-orange-400/50">
            <span className="h-6 w-6">
              <Sample2Icon k="crown" />
            </span>
          </span>
          {/* Nudge sealed 2026-12-31 per owner: 4px top margin pushes
              the "X Rated Boss" title and "Online · replies instantly"
              status line down together so they sit lower against the
              crown badge. */}
          <div className="mt-[4px] min-w-0 flex-1">
            <div
              className="truncate bg-gradient-to-b from-[#ff9a3c] to-[#ff6a00] bg-clip-text text-[14px] font-black italic leading-tight text-transparent"
              style={{ letterSpacing: '-0.01em' }}
            >
              X Rated Boss
            </div>
            <div className="truncate text-[10.5px] text-emerald-300">
              <span className="mr-1 inline-block h-1.5 w-1.5 rounded-full bg-emerald-400 align-middle shadow-[0_0_6px_rgba(16,185,129,0.9)]" />
              Online · replies instantly
            </div>
          </div>
          <Link
            href="/link-page/sample-2/cart"
            prefetch={false}
            className="inline-flex items-center gap-1 rounded-full bg-black/55 px-2.5 py-1.5 text-[10.5px] font-semibold text-white/85 ring-1 ring-inset ring-white/15 hover:text-orange-300 hover:ring-orange-400/40"
          >
            <span className="h-3 w-3">
              <Sample2Icon k="cart" />
            </span>
            Bag
          </Link>
          <Link
            href="/link-page/sample-2/menu"
            prefetch={false}
            aria-label="Open NX directory menu"
            // Orange brand fill — owner directive 2026-12-31. The burger
            // sits inside the seller card to the right of the Bag link
            // and routes to the full-page NX directory (no side drawer).
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white shadow-[0_6px_18px_rgba(255,120,30,0.4)] ring-1 ring-inset ring-orange-300/40 transition-transform active:scale-[0.96]"
            style={{
              backgroundImage:
                'linear-gradient(90deg, #ff8a2a 0%, #ff5a00 100%)',
            }}
          >
            <span className="h-3.5 w-3.5">
              <Sample2Icon k="menu" />
            </span>
          </Link>
        </section>

        {/* ─── Cart strip (if items present) ───────────────────────── */}
        {cartHydrated && resolved.length > 0 && (
          <section className="rounded-2xl bg-black/55 p-3 ring-1 ring-inset ring-white/10">
            <div className="flex items-center justify-between">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-white/55">
                Your bag
              </div>
              <div className="text-[11.5px] font-semibold text-orange-300">
                {formatSample2Price(subtotalMinor)}
              </div>
            </div>
            <ul className="mt-2 flex flex-col gap-1 text-[11px] text-white/80">
              {resolved.map(({ line, product }) => (
                <li
                  key={product.slug}
                  className="flex items-center justify-between gap-2"
                >
                  <span className="truncate">
                    <span className="tabular-nums text-white/55">
                      {line.qty}×
                    </span>{' '}
                    {product.name}
                  </span>
                  <span className="shrink-0 tabular-nums text-white/60">
                    {formatSample2Price(product.priceMinor * line.qty)}
                  </span>
                </li>
              ))}
            </ul>
            {!prefilledRef.current && (
              <button
                type="button"
                onClick={() => {
                  setDraft(composedOrder);
                  prefilledRef.current = true;
                }}
                className="mt-2 inline-flex w-full items-center justify-center gap-1 rounded-full bg-black/60 px-3 py-1.5 text-[10.5px] font-semibold text-white ring-1 ring-inset ring-orange-300/40 hover:bg-black/75"
              >
                Compose order message
                <span className="h-2.5 w-2.5">
                  <Sample2Icon k="arrowRight" />
                </span>
              </button>
            )}
          </section>
        )}

        {/* ─── Message feed ────────────────────────────────────────── *
            Owner directive 2026-12-31: the dark container that used to
            wrap this feed has been removed so the conversation floats
            directly over the background image. The seller card and
            composer remain the only explicit chrome. Bubble opacities
            are already high enough to stay legible over the strong
            background scrim applied by <Sample2BackgroundLayer>.
            Shared NX <ChatBubble> still drives the message UX (long-
            press menu, reactions, reply quotes, product cards, NEX
            Support badge, grouping-aware avatars). */}
        <div
          ref={feedRef}
          className="flex min-h-0 flex-1 flex-col gap-0 overflow-y-auto py-1"
        >
          {(() => {
            // Hide messages the visitor has locally deleted for themselves.
            const visible = visitor
              ? visibleThreadFor(messages, visitor.id)
              : messages;
            const grouping = visitor
              ? computeGroupingFlags(visible, visitor.id)
              : visible.map(() => ({ isFirstOfGroup: true, isLastOfGroup: true }));
            // `bubbleStyle` is the user-facing opt-in in /chat/settings.
            //   • 'minimal' — default. Flat text rows with a small dotted
            //                 divider between author groups. Keeps the
            //                 focus on the message copy on a dark surface.
            //   • 'rounded' — opt-in. Full <ChatBubble> UX (reactions,
            //                 long-press menu, reply quotes, product
            //                 cards). Dark feed panel still wraps it.
            const useBubbles = chatPrefs.appearance.bubbleStyle === 'rounded';
            return visible.map((m, i) => {
              // System messages render as centered chips (same pattern
              // the production inbox uses for order/system banners).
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
              if (!visitor) return null;
              const isCustomer = m.author === 'customer';
              const sender = isCustomer
                ? { id: visitor.id, displayName: visitor.name }
                : { id: seller.id, displayName: seller.displayName };
              const flags = grouping[i] ?? { isFirstOfGroup: true, isLastOfGroup: true };
              const prodShaped = toProductionMessage(m, visitor.id) as unknown as Message;
              // Flat style: tiny centered dotted divider between author
              // groups (but not before the very first message). Keeps
              // consecutive messages from the same author visually bound.
              const showFlatDivider =
                !useBubbles && flags.isFirstOfGroup && i > 0;
              return (
                <div key={m.id}>
                  {showFlatDivider && (
                    <div
                      aria-hidden="true"
                      className="mx-auto my-1 h-0 w-10 border-t border-dotted border-white/25"
                    />
                  )}
                  {useBubbles ? (
                    <ChatBubble
                    message={prodShaped}
                    viewerUserId={visitor.id}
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
                  ) : (
                    <div className="px-3 py-1">
                      {flags.isFirstOfGroup && (
                        <div
                          className={
                            'text-[10px] font-semibold uppercase tracking-wider ' +
                            (isCustomer
                              ? 'text-orange-300/80'
                              : 'text-white/55')
                          }
                        >
                          {isCustomer ? 'You' : sender.displayName}
                        </div>
                      )}
                      <p className="whitespace-pre-wrap text-[12.5px] leading-snug text-white/90">
                        {m.deletedForEveryoneAt ? (
                          <span className="italic text-white/45">Message deleted</span>
                        ) : (
                          m.text
                        )}
                      </p>
                    </div>
                  )}
                  {/* Preserve the sample-2 install CTA as a separate
                      card beneath the install-tagged seller message.
                      Production chat has no equivalent of this demo-
                      only affordance; extracting it keeps ChatBubble
                      pristine and the CTA still discoverable. */}
                  {m.cta === 'install' && !m.deletedForEveryoneAt && (
                    <div className="mx-12 mt-1 mb-2 flex flex-col gap-1.5">
                      <button
                        type="button"
                        onClick={handleInstall}
                        disabled={installState === 'installed'}
                        className="inline-flex items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold text-white shadow-[0_6px_18px_rgba(255,120,30,0.35)] ring-1 ring-inset ring-orange-300/50 transition-transform active:scale-[0.98] disabled:opacity-60"
                        style={{
                          backgroundImage:
                            'linear-gradient(90deg, #ff8a2a 0%, #ff5a00 100%)',
                        }}
                      >
                        <span className="h-3 w-3">
                          <Sample2Icon k="download" />
                        </span>
                        {installState === 'installed'
                          ? 'Added to home screen'
                          : 'Add to home screen'}
                      </button>
                      {installState === 'instructions' && (
                        <p className="rounded-xl bg-ink-50 px-2.5 py-1.5 text-[10px] leading-snug text-ink-700 ring-1 ring-inset ring-ink-200/70">
                          On iPhone: tap the Share icon, then choose{' '}
                          <strong className="text-ink-900">
                            Add to Home Screen
                          </strong>
                          .
                        </p>
                      )}
                    </div>
                  )}
                </div>
              );
            });
          })()}

          {sellerTyping && (
            <div className="flex justify-start px-3 py-2">
              <div className="inline-flex items-center gap-1 rounded-2xl bg-ink-100 px-3 py-2 ring-1 ring-inset ring-ink-200/60">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-brand-500" />
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-brand-500 [animation-delay:150ms]" />
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-brand-500 [animation-delay:300ms]" />
              </div>
            </div>
          )}
        </div>

        {/* ─── Post-order action strip ─────────────────────────────── */}
        {orderPlaced && resolved.length > 0 && (
          <div className="flex items-center justify-between gap-3 rounded-2xl bg-black/55 p-3 ring-1 ring-inset ring-orange-400/40">
            <div className="min-w-0">
              <div className="truncate text-[12px] font-semibold text-white">
                Order saved to sample ledger
              </div>
              <div className="truncate text-[10.5px] text-white/65">
                Clear your bag to start another sample order.
              </div>
            </div>
            <button
              type="button"
              onClick={handleClearAfterOrder}
              className="inline-flex shrink-0 items-center gap-1 rounded-full bg-black/60 px-3 py-1.5 text-[10.5px] font-semibold text-white ring-1 ring-inset ring-orange-300/40 hover:bg-black/80"
            >
              <span className="h-3 w-3">
                <Sample2Icon k="check" />
              </span>
              Clear bag
            </button>
          </div>
        )}

        {/* ─── Invited-by strip ────────────────────────────────────── *
            Credits the user's inviter directly above the composer so
            it's seen every time they type. Tapping the strip opens
            the inviter's shop (or chat with them if they have no
            shop). The × dismisses the strip for this device. First-
            writer-wins semantics live in friendsStorage.setInvitedBy. */}
        {invitedBy && (
          <div className="flex items-center gap-2 rounded-2xl bg-black/55 px-2.5 py-1.5 ring-1 ring-inset ring-orange-400/30">
            <Link
              href={
                invitedBy.hasShop
                  ? (invitedBy.shopHref ?? '/link-page/sample-2')
                  : `/link-page/sample-2/chat?with=${encodeURIComponent(invitedBy.nexappId)}`
              }
              prefetch={false}
              aria-label={
                invitedBy.hasShop
                  ? `Open ${invitedBy.displayName ?? invitedBy.nexappId}'s shop`
                  : `Chat with ${invitedBy.displayName ?? invitedBy.nexappId}`
              }
              className="group flex min-w-0 flex-1 items-center gap-2"
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-orange-500/20 text-orange-200 ring-1 ring-inset ring-orange-400/50">
                <span className="h-3.5 w-3.5">
                  <Sample2Icon k={invitedBy.hasShop ? 'cart' : 'user'} />
                </span>
              </span>
              <div className="min-w-0 flex-1 leading-tight">
                <div className="text-[9.5px] font-semibold uppercase tracking-wider text-white/55">
                  Invited by
                </div>
                <div className="flex items-center gap-1">
                  <span
                    className="truncate bg-gradient-to-b from-[#ff9a3c] to-[#ff6a00] bg-clip-text text-[12px] font-black italic text-transparent"
                    style={{ letterSpacing: '-0.01em' }}
                  >
                    {invitedBy.displayName ?? invitedBy.nexappId}
                  </span>
                  <span className="h-3 w-3 shrink-0 text-orange-300/80 transition-transform group-hover:translate-x-0.5">
                    <Sample2Icon k="chevronRight" />
                  </span>
                </div>
              </div>
              {invitedBy.hasShop && (
                <span className="shrink-0 rounded-full bg-orange-500/20 px-2 py-[2px] text-[9px] font-semibold uppercase tracking-wider text-orange-200 ring-1 ring-inset ring-orange-400/40">
                  Open shop
                </span>
              )}
            </Link>
            <button
              type="button"
              onClick={() => {
                dismissInvitedBy();
                setInvitedBy(null);
              }}
              aria-label="Dismiss invite credit"
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-black/55 text-white/55 ring-1 ring-inset ring-white/10 hover:text-white"
            >
              <span className="h-3 w-3">
                <Sample2Icon k="close" />
              </span>
            </button>
          </div>
        )}

        {/* ─── Composer ────────────────────────────────────────────── *
            Owner directive 2026-12-31: when the user focuses the text
            field, the composer drops its dark shade and flips into a
            fresh white container with a crisp orange outline — "clear
            fresh container line, no shade". Idle state keeps the dark
            chrome so it reads as a chat affordance; active state reads
            as a clean note being written. All inner elements (reply
            strip, hint, border divider, textarea text + placeholder)
            swap colour via `group-focus-within:` so the transition
            lands as one piece. */}
        <div className="group rounded-2xl bg-black/60 p-2 ring-1 ring-inset ring-white/15 transition-colors focus-within:bg-white focus-within:ring-orange-400/70">
          {/* Reply quote strip — appears above the textarea the moment
              the viewer taps Reply on a message. Mirrors the production
              compose-with-quote affordance in InboxClient. Cancel button
              drops `replyingTo` back to null so the next Send goes out
              as a plain message. */}
          {replyingTo && (
            <div className="mb-2 flex items-start gap-2 rounded-xl bg-white/10 px-2.5 py-1.5 ring-1 ring-inset ring-orange-300/35 transition-colors group-focus-within:bg-orange-500/10 group-focus-within:ring-orange-400/50">
              <span className="mt-0.5 inline-block h-full w-[2px] shrink-0 rounded-full bg-gradient-to-b from-[#ffb45a] to-[#ff5a00]" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[10px] font-semibold uppercase tracking-wider text-orange-300/90 transition-colors group-focus-within:text-orange-600">
                  Replying to {resolveAuthorName(resolveSenderUserId(replyingTo, visitor?.id ?? ''))}
                </div>
                <div className="truncate text-[11px] text-white/75 transition-colors group-focus-within:text-ink-700">
                  {replyingTo.text || '(message)'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setReplyingTo(null)}
                aria-label="Cancel reply"
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-black/40 text-white/70 ring-1 ring-inset ring-white/15 hover:text-white transition-colors group-focus-within:bg-ink-100 group-focus-within:text-ink-600 group-focus-within:ring-ink-200/80 group-focus-within:hover:text-ink-900"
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
              // Ignore Enter while an IME is mid-composition (Chinese,
              // Japanese, Korean input methods dispatch Enter to commit
              // a candidate — we must not send then).
              if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
              const desktopSend = e.metaKey || e.ctrlKey;
              const mobileSend = isCoarsePointer && !e.shiftKey;
              if (desktopSend || mobileSend) {
                e.preventDefault();
                handleSend();
              }
            }}
            disabled={!visitor}
            rows={draft.includes('\n') ? Math.min(6, draft.split('\n').length) : 1}
            placeholder={
              visitor ? 'Message the sample seller…' : 'Say hello first…'
            }
            /* Mobile-keyboard contract (no UI change):
             *   enterKeyHint="send"   — iOS/Android show a Send glyph
             *                           on the virtual Return key.
             *   inputMode="text"      — standard text keypad.
             *   autoCapitalize="sentences" — cap the first letter of
             *                           each sentence (iOS default-safe).
             *   autoCorrect="on"      — Safari auto-correct on.
             *   spellCheck            — platform spellcheck on.
             *   autoComplete="off"    — chat drafts must not auto-fill
             *                           from form history.
             *   name="sample2-chat-draft" — stable field name so OS
             *                           keyboards treat it as chat
             *                           rather than an unknown input.
             */
            enterKeyHint="send"
            inputMode="text"
            autoCapitalize="sentences"
            autoCorrect="on"
            spellCheck
            autoComplete="off"
            name="sample2-chat-draft"
            className="w-full resize-none bg-transparent px-2 py-2 text-[12px] text-white placeholder:text-white/40 focus:outline-none disabled:opacity-60 transition-colors group-focus-within:text-ink-900 group-focus-within:placeholder:text-ink-500 caret-orange-500"
          />
          <div className="flex items-center justify-between gap-2 border-t border-white/10 px-1 pt-2 transition-colors group-focus-within:border-ink-200">
            <div className="text-[9.5px] text-white/40 transition-colors group-focus-within:text-ink-500">
              ⌘/Ctrl + Enter to send
            </div>
            <button
              type="button"
              onClick={handleSend}
              disabled={!visitor || draft.trim().length === 0}
              className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[11.5px] font-semibold text-white shadow-[0_6px_18px_rgba(255,120,30,0.4)] ring-1 ring-inset ring-orange-300/40 transition-transform active:scale-[0.98] disabled:opacity-40 disabled:shadow-none"
              style={{
                backgroundImage:
                  'linear-gradient(90deg, #ff8a2a 0%, #ff5a00 100%)',
              }}
            >
              Send
              <span className="h-3 w-3">
                <Sample2Icon k="send" />
              </span>
            </button>
          </div>
        </div>
      </div>


      {/* Side drawer removed 2026-12-31 — burger now routes to the
          full-page NX directory at /link-page/sample-2/menu so every
          page shares the same menu surface. */}

      <Sample2WelcomeModal
        open={visitorHydrated && !visitor && !welcomeDismissed}
        onClose={() => setWelcomeDismissed(true)}
        mode={fromCart ? 'cart' : 'chat'}
        productOptions={SAMPLE_2_PRODUCTS.map((p) => ({
          slug: p.slug,
          name: p.name,
          priceMinor: p.priceMinor,
        }))}
        cartAttachment={
          fromCart && cartHydrated
            ? {
                lines: resolved.map(({ line, product }) => ({
                  slug: product.slug,
                  name: product.name,
                  qty: line.qty,
                  lineMinor: product.priceMinor * line.qty,
                })),
                subtotalMinor,
              }
            : undefined
        }
        formatPrice={formatSample2Price}
        onSubmit={handleWelcome}
      />
    </Sample2BackgroundLayer>
  );
}

export default function Sample2ChatPage() {
  return (
    <Suspense
      fallback={
        <Sample2BackgroundLayer scrim="strong">
          <div className="relative mx-auto flex w-full max-w-sm flex-1 flex-col gap-2 px-4 pb-3 pt-3">
            <div className="rounded-2xl bg-black/55 p-6 text-center text-[12px] text-white/60 ring-1 ring-inset ring-white/10">
              Loading chat…
            </div>
          </div>
        </Sample2BackgroundLayer>
      }
    >
      <Sample2ChatInner />
    </Suspense>
  );
}
