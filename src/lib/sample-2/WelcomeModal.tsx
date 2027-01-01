/**
 * Sample 2 — first-visit welcome modal.
 *
 * Blocks the chat UI until the visitor provides a name, country and
 * contact number. Also captures an opening message and a *container cart*
 * — a single unified list of items that will be attached to the intro.
 *
 * The container cart is seeded from `cartAttachment.lines` (when the user
 * arrived from the real cart) and can be added to from the horizontal
 * product carousel. The cart icon in the modal header shows the current
 * line count and opens a popup for per-item review + qty controls.
 *
 * Returning visitors never see this modal (the visitor identity
 * persists in localStorage).
 */
'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Sample2BackgroundLayer } from './BackgroundLayer';
import { Sample2Icon } from './Icons';

export interface Sample2WelcomeProduct {
  slug: string;
  name: string;
  priceMinor: number;
}

export interface Sample2WelcomeCartLine {
  slug: string;
  name: string;
  qty: number;
  lineMinor: number;
}

export interface Sample2WelcomeCartAttachment {
  lines: readonly Sample2WelcomeCartLine[];
  subtotalMinor: number;
}

export interface Sample2WelcomeCartItem {
  slug: string;
  qty: number;
}

export interface Sample2WelcomeSubmit {
  name: string;
  country: string;
  contact: string;
  message: string;
  containerCart: Sample2WelcomeCartItem[];
}

interface Sample2WelcomeModalProps {
  open: boolean;
  mode: 'chat' | 'cart';
  productOptions: readonly Sample2WelcomeProduct[];
  cartAttachment?: Sample2WelcomeCartAttachment;
  formatPrice: (minor: number) => string;
  onSubmit: (data: Sample2WelcomeSubmit) => void;
  onClose?: () => void;
}

export function Sample2WelcomeModal({
  open,
  mode,
  productOptions,
  cartAttachment,
  formatPrice,
  onSubmit,
  onClose,
}: Sample2WelcomeModalProps) {
  const [name, setName] = useState('');
  const [country, setCountry] = useState('');
  const [contact, setContact] = useState('');
  const [message, setMessage] = useState('');
  const [containerCart, setContainerCart] = useState<Sample2WelcomeCartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const firstFieldRef = useRef<HTMLInputElement | null>(null);
  const seededRef = useRef(false);

  // Seed the container cart from the attachment exactly once per modal open.
  useEffect(() => {
    if (!open) return;
    if (seededRef.current) return;
    if (cartAttachment && cartAttachment.lines.length > 0) {
      setContainerCart(
        cartAttachment.lines.map((l) => ({ slug: l.slug, qty: l.qty })),
      );
    }
    seededRef.current = true;
  }, [open, cartAttachment]);

  // Focus the first field when the modal opens.
  useEffect(() => {
    if (open) {
      const t = window.setTimeout(() => firstFieldRef.current?.focus(), 30);
      return () => window.clearTimeout(t);
    }
    return undefined;
  }, [open]);

  const productMap = useMemo(() => {
    const m = new Map<string, Sample2WelcomeProduct>();
    for (const p of productOptions) m.set(p.slug, p);
    return m;
  }, [productOptions]);

  const resolvedCart = useMemo(
    () =>
      containerCart
        .map((ci) => {
          const p = productMap.get(ci.slug);
          return p
            ? { slug: ci.slug, name: p.name, qty: ci.qty, unitMinor: p.priceMinor }
            : null;
        })
        .filter((x): x is NonNullable<typeof x> => x !== null),
    [containerCart, productMap],
  );

  const totalQty = resolvedCart.reduce((n, l) => n + l.qty, 0);
  const subtotalMinor = resolvedCart.reduce(
    (n, l) => n + l.unitMinor * l.qty,
    0,
  );

  if (!open) return null;

  const nameOk = name.trim().length >= 2;
  const countryOk = country.trim().length >= 2;
  const digitsOnly = contact.replace(/[^0-9]/g, '');
  const contactOk = digitsOnly.length >= 6;
  const canSubmit = nameOk && countryOk && contactOk;

  function addToCart(slug: string) {
    setContainerCart((prev) => {
      const idx = prev.findIndex((ci) => ci.slug === slug);
      if (idx === -1) return [...prev, { slug, qty: 1 }];
      const next = prev.slice();
      const existing = next[idx]!;
      next[idx] = { slug: existing.slug, qty: existing.qty + 1 };
      return next;
    });
  }

  function setQty(slug: string, qty: number) {
    setContainerCart((prev) => {
      if (qty <= 0) return prev.filter((ci) => ci.slug !== slug);
      return prev.map((ci) => (ci.slug === slug ? { ...ci, qty } : ci));
    });
  }

  function removeFromCart(slug: string) {
    setContainerCart((prev) => prev.filter((ci) => ci.slug !== slug));
  }

  function submit() {
    setAttempted(true);
    if (!canSubmit) return;
    onSubmit({
      name: name.trim(),
      country: country.trim(),
      contact: contact.trim(),
      message: message.trim(),
      containerCart,
    });
  }

  const title =
    mode === 'cart' ? 'Finish your sample order' : 'X - Rated Boss';
  const blurb =
    mode === 'cart'
      ? 'Add your details — your bag is attached below. The seller will confirm shipping and the final total in chat.'
      : 'A quick intro so the seller knows who to reply to. Your details stay on this device.';
  const messageLabel =
    mode === 'cart' ? 'Note to the seller (optional)' : 'Your first message (optional)';
  const messagePlaceholder =
    mode === 'cart'
      ? 'Delivery notes, timing, anything the seller should know…'
      : 'What are you looking for? Any sizing or budget notes?';
  const submitLabel = mode === 'cart' ? 'Send to seller' : "Let's chat";

  return (
    <div
      className="fixed inset-0 z-[60] overflow-hidden sm:absolute"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sample-2-welcome-title"
    >
      {/* Phone-width wrapper: on desktop the chassis renders inside an
          iPhone frame, so we constrain to max-w-sm and centre. On
          mobile this collapses to full width. Fills full parent
          height — no outer card, no scrim padding.
          Sealed 2026-12-31: on desktop (sm+) the modal uses `absolute`
          so it anchors to the chassis's phone-inner wrapper, not the
          browser viewport — previously `fixed inset-0` escaped the
          phone bezel and painted over the desktop skyline. On mobile
          the chassis has no chrome and `fixed` still fills the screen,
          which is correct.
          Theme unified 2026-12-31: the flat `bg-[#12131a]` wrapper was
          replaced with Sample2BackgroundLayer so this modal shares the
          Stormy Scaffolding backdrop used by sibling sample-2 pages
          (cart, chat, products). Scrim set to "strong" to keep form
          contrast readable over the sky image. */}
      <Sample2BackgroundLayer scrim="strong">
      <div className="relative mx-auto flex h-full w-full max-w-sm flex-col">
        {/* ─── Header (static) ───────────────────────────────────── *
            Transparent header — owner directive 2026-12-31: the orange/
            black gradient shade was overpowering the Stormy Scaffolding
            backdrop. The header now sits directly on the shared
            Sample2BackgroundLayer scrim. */}
        <div className="relative shrink-0 px-5 pb-4 pt-5 sm:pt-7">
          {/* Top-right action cluster: cart pill + close */}
          <div className="absolute right-3 top-3 flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCartOpen((v) => !v)}
              aria-label={`Open attached bag (${totalQty} ${totalQty === 1 ? 'item' : 'items'})`}
              aria-expanded={cartOpen}
              className="relative flex h-8 items-center gap-1.5 rounded-full bg-black/55 pl-2.5 pr-3 text-[10.5px] font-semibold text-white/85 ring-1 ring-inset ring-orange-300/40 hover:bg-black/75 hover:text-white"
            >
              <span className="h-3.5 w-3.5">
                <Sample2Icon k="cart" />
              </span>
              <span>Bag</span>
              <span
                className={
                  'ml-0.5 inline-flex min-w-[18px] items-center justify-center rounded-full px-1.5 text-[9.5px] font-bold tabular-nums ' +
                  (totalQty > 0
                    ? 'bg-orange-500 text-white shadow-[0_0_8px_rgba(255,120,30,0.6)]'
                    : 'bg-white/10 text-white/60')
                }
              >
                {totalQty}
              </span>
            </button>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-black/55 text-white/80 ring-1 ring-inset ring-white/15 hover:bg-black/75 hover:text-white"
              >
                <span className="h-3.5 w-3.5">
                  <Sample2Icon k="close" />
                </span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 pr-28">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-orange-500/20 text-orange-300 ring-1 ring-inset ring-orange-400/50">
              <span className="h-4 w-4">
                <Sample2Icon k={mode === 'cart' ? 'cart' : 'chat'} />
              </span>
            </span>
            <div className="text-[10.5px] font-semibold uppercase tracking-wider text-orange-300/90">
              {mode === 'cart' ? 'Checkout via chat' : 'Welcome'}
            </div>
          </div>
          <h2
            id="sample-2-welcome-title"
            className={
              'mt-2 text-[17px] font-semibold leading-tight ' +
              // "X - Rated Boss" renders in the sample-2 brand orange.
              // Cart-mode title ("Finish your sample order") stays white
              // so the CTA framing still reads as neutral copy.
              (mode === 'chat'
                ? 'bg-gradient-to-r from-[#ffb45a] via-[#ff7a1a] to-[#ff5a00] bg-clip-text italic text-transparent'
                : 'text-white')
            }
          >
            {title}
          </h2>
          <p className="mt-1 text-[11.5px] leading-snug text-white/70">
            {blurb}
          </p>
        </div>

        {/* ─── Scrollable body (scrollbar hidden) ────────────────── *
            `justify-center` pulls the form toward the vertical centre of
            the dialog when content is shorter than the available
            height — owner directive 2026-12-31: "move down the fields
            center position". Long content still scrolls because the
            inner column grows naturally. */}
        <div className="flex min-h-0 flex-1 flex-col justify-center gap-3 overflow-y-auto px-5 pb-5 pt-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <Field
            label="Your name"
            value={name}
            setValue={setName}
            placeholder="Alex Carter"
            inputRef={firstFieldRef}
            error={attempted && !nameOk ? 'Please enter at least 2 characters.' : undefined}
            autoComplete="name"
          />
          <Field
            label="Country"
            value={country}
            setValue={setCountry}
            placeholder="United Kingdom"
            error={attempted && !countryOk ? 'Please enter a country.' : undefined}
            autoComplete="country-name"
          />
          <Field
            label="Contact number"
            value={contact}
            setValue={setContact}
            placeholder="+44 7700 900 123"
            type="tel"
            inputMode="tel"
            error={attempted && !contactOk ? 'Please enter at least 6 digits.' : undefined}
            autoComplete="tel"
          />

          {/* ─── Message ───────────────────────────────────────── */}
          <label className="flex flex-col gap-1">
            <span className="text-[10.5px] font-semibold uppercase tracking-wider text-white/60">
              {messageLabel}
            </span>
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder={messagePlaceholder}
              rows={3}
              className="resize-none rounded-xl bg-black/50 px-3 py-2 text-[12.5px] leading-snug text-white placeholder:text-white/30 ring-1 ring-inset ring-white/15 focus:outline-none focus:ring-orange-400/60"
            />
          </label>

          {/* ─── Product carousel ───────────────────────────────── */}
          <InterestCarousel
            options={productOptions}
            containerCart={containerCart}
            onAdd={addToCart}
            formatPrice={formatPrice}
          />

          <button
            type="button"
            onClick={submit}
            className="mt-1 inline-flex items-center justify-center gap-1.5 rounded-full px-4 py-2.5 text-[12.5px] font-semibold text-white shadow-[0_8px_22px_rgba(255,120,30,0.45)] ring-1 ring-inset ring-orange-300/40 transition-transform active:scale-[0.98]"
            style={{
              backgroundImage:
                'linear-gradient(90deg, #ff8a2a 0%, #ff5a00 100%)',
            }}
          >
            {submitLabel}
            <span className="h-3.5 w-3.5">
              <Sample2Icon k="arrowRight" />
            </span>
          </button>

          <p className="text-center text-[9.5px] text-white/40">
            Sample mode — your details stay on this browser.
          </p>
        </div>

        {/* ─── Cart popup (overlays the dialog) ───────────────────── */}
        {cartOpen && (
          <CartPopup
            lines={resolvedCart}
            subtotalMinor={subtotalMinor}
            formatPrice={formatPrice}
            onClose={() => setCartOpen(false)}
            onSetQty={setQty}
            onRemove={removeFromCart}
          />
        )}
      </div>
      </Sample2BackgroundLayer>
    </div>
  );
}

/* ─── Sub-components ─────────────────────────────────────────── */

function Field({
  label,
  value,
  setValue,
  placeholder,
  error,
  type = 'text',
  inputMode,
  autoComplete,
  inputRef,
}: {
  label: string;
  value: string;
  setValue: (v: string) => void;
  placeholder?: string;
  error?: string;
  type?: string;
  inputMode?: 'text' | 'tel' | 'email' | 'numeric' | 'search' | 'url' | 'none';
  autoComplete?: string;
  inputRef?: React.RefObject<HTMLInputElement | null>;
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-[10.5px] font-semibold uppercase tracking-wider text-white/60">
        {label}
      </span>
      <input
        ref={inputRef}
        type={type}
        inputMode={inputMode}
        autoComplete={autoComplete}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={placeholder}
        className={
          'rounded-xl bg-black/50 px-3 py-2 text-[13px] text-white placeholder:text-white/30 ring-1 ring-inset transition-shadow focus:outline-none ' +
          (error
            ? 'ring-rose-400/60 focus:ring-rose-400/80'
            : 'ring-white/15 focus:ring-orange-400/60')
        }
      />
      {error && (
        <span className="text-[10.5px] text-rose-300">{error}</span>
      )}
    </label>
  );
}

function InterestCarousel({
  options,
  containerCart,
  onAdd,
  formatPrice,
}: {
  options: readonly Sample2WelcomeProduct[];
  containerCart: Sample2WelcomeCartItem[];
  onAdd: (slug: string) => void;
  formatPrice: (minor: number) => string;
}) {
  const scrollerRef = useRef<HTMLDivElement | null>(null);

  function scrollBy(dx: number) {
    const el = scrollerRef.current;
    if (!el) return;
    el.scrollBy({ left: dx, behavior: 'smooth' });
  }

  function qtyFor(slug: string): number {
    const found = containerCart.find((ci) => ci.slug === slug);
    return found ? found.qty : 0;
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between">
        <span className="text-[10.5px] font-semibold uppercase tracking-wider text-white/60">
          Products of interest
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => scrollBy(-180)}
            aria-label="Scroll left"
            className="flex h-6 w-6 items-center justify-center rounded-full bg-black/55 text-white/70 ring-1 ring-inset ring-white/15 hover:bg-black/75 hover:text-white"
          >
            <span className="h-3 w-3">
              <Sample2Icon k="chevronLeft" />
            </span>
          </button>
          <button
            type="button"
            onClick={() => scrollBy(180)}
            aria-label="Scroll right"
            className="flex h-6 w-6 items-center justify-center rounded-full bg-black/55 text-white/70 ring-1 ring-inset ring-white/15 hover:bg-black/75 hover:text-white"
          >
            <span className="h-3 w-3">
              <Sample2Icon k="chevronRight" />
            </span>
          </button>
        </div>
      </div>
      <div
        ref={scrollerRef}
        className="-mx-5 flex snap-x snap-mandatory gap-2 overflow-x-auto scroll-smooth px-5 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {options.map((p) => {
          const qty = qtyFor(p.slug);
          const inCart = qty > 0;
          return (
            <div
              key={p.slug}
              className={
                'flex w-[140px] shrink-0 snap-start flex-col justify-between gap-2 rounded-xl p-2.5 ring-1 ring-inset transition-colors ' +
                (inCart
                  ? 'bg-orange-500/10 ring-orange-300/50'
                  : 'bg-black/50 ring-white/10 hover:ring-white/20')
              }
            >
              <div className="flex flex-col gap-0.5">
                <div className="line-clamp-2 min-h-[28px] text-[11px] font-semibold leading-tight text-white">
                  {p.name}
                </div>
                <div className="text-[10.5px] font-semibold text-orange-300">
                  {formatPrice(p.priceMinor)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onAdd(p.slug)}
                className={
                  'inline-flex w-full items-center justify-center gap-1 rounded-full px-2 py-1 text-[10.5px] font-semibold ring-1 ring-inset transition-colors ' +
                  (inCart
                    ? 'bg-orange-500/25 text-white ring-orange-300/60 hover:bg-orange-500/35'
                    : 'bg-black/55 text-white/85 ring-white/15 hover:text-white hover:ring-orange-300/40')
                }
              >
                <span className="h-2.5 w-2.5">
                  <Sample2Icon k="plus" />
                </span>
                {inCart ? `In bag · ${qty}` : 'Add'}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function CartPopup({
  lines,
  subtotalMinor,
  formatPrice,
  onClose,
  onSetQty,
  onRemove,
}: {
  lines: readonly {
    slug: string;
    name: string;
    qty: number;
    unitMinor: number;
  }[];
  subtotalMinor: number;
  formatPrice: (minor: number) => string;
  onClose: () => void;
  onSetQty: (slug: string, qty: number) => void;
  onRemove: (slug: string) => void;
}) {
  return (
    <div
      className="absolute inset-0 z-10 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Attached bag"
    >
      <div className="flex max-h-full w-full flex-col overflow-hidden rounded-2xl bg-[#1a1b22] ring-1 ring-inset ring-orange-300/30">
        <div className="flex items-center justify-between gap-2 border-b border-white/10 px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-orange-500/20 text-orange-300 ring-1 ring-inset ring-orange-400/40">
              <span className="h-3.5 w-3.5">
                <Sample2Icon k="cart" />
              </span>
            </span>
            <div className="text-[13px] font-semibold text-white">
              Attached bag
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-7 w-7 items-center justify-center rounded-full bg-black/55 text-white/80 ring-1 ring-inset ring-white/15 hover:text-white"
          >
            <span className="h-3 w-3">
              <Sample2Icon k="close" />
            </span>
          </button>
        </div>

        <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-4 py-3">
          {lines.length === 0 ? (
            <div className="rounded-xl bg-black/40 p-4 text-center text-[11.5px] text-white/60 ring-1 ring-inset ring-white/10">
              Nothing attached yet. Tap a product from the carousel to add
              it to your message.
            </div>
          ) : (
            lines.map((l) => (
              <div
                key={l.slug}
                className="flex items-center gap-2 rounded-xl bg-black/50 p-2 ring-1 ring-inset ring-white/10"
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[12px] font-semibold text-white">
                    {l.name}
                  </div>
                  <div className="text-[10.5px] text-white/60">
                    {formatPrice(l.unitMinor)} · line{' '}
                    <span className="text-orange-300">
                      {formatPrice(l.unitMinor * l.qty)}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onSetQty(l.slug, l.qty - 1)}
                    aria-label="Decrease quantity"
                    className="flex h-7 w-7 items-center justify-center rounded-full bg-black/55 text-white/80 ring-1 ring-inset ring-white/15 hover:text-white"
                  >
                    <span className="h-2.5 w-2.5">
                      <Sample2Icon k="minus" />
                    </span>
                  </button>
                  <span className="min-w-[20px] text-center text-[12px] font-semibold tabular-nums text-white">
                    {l.qty}
                  </span>
                  <button
                    type="button"
                    onClick={() => onSetQty(l.slug, l.qty + 1)}
                    aria-label="Increase quantity"
                    className="flex h-7 w-7 items-center justify-center rounded-full bg-black/55 text-white/80 ring-1 ring-inset ring-white/15 hover:text-white"
                  >
                    <span className="h-2.5 w-2.5">
                      <Sample2Icon k="plus" />
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemove(l.slug)}
                    aria-label="Remove"
                    className="ml-0.5 flex h-7 w-7 items-center justify-center rounded-full bg-black/55 text-white/60 ring-1 ring-inset ring-white/15 hover:text-rose-300"
                  >
                    <span className="h-2.5 w-2.5">
                      <Sample2Icon k="trash" />
                    </span>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-white/10 px-4 py-3">
          <div className="text-[11px] text-white/60">Subtotal</div>
          <div className="text-[13.5px] font-semibold text-orange-300">
            {formatPrice(subtotalMinor)}
          </div>
        </div>
        <div className="border-t border-white/10 px-4 py-3">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-full px-4 py-2 text-[12px] font-semibold text-white shadow-[0_6px_18px_rgba(255,120,30,0.35)] ring-1 ring-inset ring-orange-300/40"
            style={{
              backgroundImage:
                'linear-gradient(90deg, #ff8a2a 0%, #ff5a00 100%)',
            }}
          >
            Done
            <span className="h-3 w-3">
              <Sample2Icon k="check" />
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
