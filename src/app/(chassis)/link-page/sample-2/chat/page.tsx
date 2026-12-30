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
import {
  appendMessage,
  buildIntroMessageText,
  clearThread,
  formatShortTime,
  generateId,
  incrementUnread,
  loadThread,
  subscribeChatChanges,
  type Sample2ChatMessage,
  type Sample2IntroContext,
} from '@/lib/sample-2/chatStorage';
import { useSample2Visitor } from '@/lib/sample-2/VisitorProvider';
import {
  Sample2WelcomeModal,
  type Sample2WelcomeSubmit,
} from '@/lib/sample-2/WelcomeModal';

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
  const feedRef = useRef<HTMLDivElement | null>(null);
  const prefilledRef = useRef(false);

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

  // Hydrate thread from storage whenever the visitor changes.
  useEffect(() => {
    if (!visitor) return;
    setMessages(loadThread(visitor.id));
    const unsub = subscribeChatChanges(() => {
      setMessages(loadThread(visitor.id));
    });
    return unsub;
  }, [visitor]);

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
    const mine: Sample2ChatMessage = {
      id: generateId('m'),
      author: 'customer',
      text,
      at: Date.now(),
    };
    appendMessage(visitor.id, mine);
    incrementUnread(visitor.id);
    setDraft('');
    setSellerTyping(true);
    window.setTimeout(() => {
      setSellerTyping(false);
      if (looksLikeOrder && resolved.length > 0) {
        appendMessage(visitor.id, {
          id: generateId('m'),
          author: 'seller',
          text:
            `Got it — I've pencilled in ${resolved.length} line${resolved.length === 1 ? '' : 's'} at ${formatSample2Price(subtotalMinor)}. ` +
            `I'll confirm shipping and a final total in a moment. Want me to lock it in?`,
          at: Date.now(),
        });
        window.setTimeout(() => {
          appendMessage(visitor.id, {
            id: generateId('m'),
            author: 'system',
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
          text: "Thanks — I've flagged this for the sample seller. In the real app this would route to the live scaffolders desk.",
          at: Date.now(),
        });
      }
    }, 650);
  }

  function handleClearAfterOrder() {
    if (!visitor) return;
    clear();
    appendMessage(visitor.id, {
      id: generateId('m'),
      author: 'system',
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
      text: buildIntroMessageText(v, ctx),
      at: Date.now(),
    });
    incrementUnread(v.id);

    // Canned seller welcome a moment later.
    window.setTimeout(() => {
      appendMessage(v.id, {
        id: generateId('m'),
        author: 'seller',
        text: 'Thank you for contacting us, our team will be in contact soon. Please download the chat interface to your home screen so you can easily tap to reply.',
        at: Date.now(),
        cta: 'install',
      });
    }, 700);
  }

  return (
    <Sample2BackgroundLayer scrim="strong">
      <div className="relative mx-auto flex w-full max-w-sm flex-1 flex-col gap-2 px-4 pb-3 pt-3">
        {/* ─── Visitor header ────────────────────────────────────── */}
        <header className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <Link
              href="/link-page/sample-2"
              prefetch={false}
              aria-label="Back"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-black/60 text-white/85 ring-1 ring-inset ring-white/15 hover:bg-black/75"
            >
              <span className="h-4 w-4">
                <Sample2Icon k="arrowLeft" />
              </span>
            </Link>
            <div className="min-w-0">
              <div className="text-[9.5px] font-semibold uppercase tracking-wider text-orange-300/90">
                Signed in as
              </div>
              <h1 className="truncate text-[15.5px] font-semibold leading-tight text-white">
                {visitor?.name ?? '—'}
              </h1>
              <div className="mt-0.5 flex items-center gap-1 text-[11px] text-white/65">
                <span className="h-3 w-3 text-white/55">
                  <Sample2Icon k="globe" />
                </span>
                <span className="truncate">{visitor?.country ?? '—'}</span>
              </div>
            </div>
          </div>
          <Sample2CartBadge />
        </header>

        {/* ─── Seller card ─────────────────────────────────────────── */}
        <section className="flex items-center gap-3 rounded-2xl bg-black/60 p-3 ring-1 ring-inset ring-orange-400/40">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-orange-500/15 text-orange-300 ring-1 ring-inset ring-orange-400/50">
            <span className="h-6 w-6">
              <Sample2Icon k="crown" />
            </span>
          </span>
          <div className="min-w-0 flex-1">
            <div className="truncate text-[13px] font-semibold text-white">
              Scaffolders · Sample Desk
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

        {/* ─── Message feed ────────────────────────────────────────── */}
        <div
          ref={feedRef}
          className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto rounded-2xl bg-black/45 p-3 ring-1 ring-inset ring-white/10"
        >
          {messages.map((m) => {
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
            const mine = m.author === 'customer';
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
                  {m.cta === 'install' && (
                    <div className="mt-2 flex flex-col gap-1.5">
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
                        <p className="rounded-xl bg-black/50 px-2.5 py-1.5 text-[10px] leading-snug text-white/75 ring-1 ring-inset ring-white/10">
                          On iPhone: tap the Share icon, then choose{' '}
                          <strong className="text-white">
                            Add to Home Screen
                          </strong>
                          .
                        </p>
                      )}
                    </div>
                  )}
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
          })}

          {sellerTyping && (
            <div className="flex justify-start">
              <div className="inline-flex items-center gap-1 rounded-2xl bg-black/65 px-3 py-2 ring-1 ring-inset ring-white/10">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-orange-300" />
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-orange-300 [animation-delay:150ms]" />
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-orange-300 [animation-delay:300ms]" />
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

        {/* ─── Composer ────────────────────────────────────────────── */}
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
            disabled={!visitor}
            rows={draft.includes('\n') ? Math.min(6, draft.split('\n').length) : 1}
            placeholder={
              visitor ? 'Message the sample seller…' : 'Say hello first…'
            }
            className="w-full resize-none bg-transparent px-2 py-2 text-[12px] text-white placeholder:text-white/40 focus:outline-none disabled:opacity-60"
          />
          <div className="flex items-center justify-between gap-2 border-t border-white/10 px-1 pt-2">
            <div className="text-[9.5px] text-white/40">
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
