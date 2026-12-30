/**
 * Sample 2 — Cart review page. Client component: reads cart from
 * provider, lets the shopper adjust qty or remove lines, then hands off
 * to the sample chat for "checkout".
 */
'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { Sample2BackgroundLayer } from '@/lib/sample-2/BackgroundLayer';
import { Sample2InteriorHeader } from '@/lib/sample-2/InteriorHeader';
import { Sample2Icon } from '@/lib/sample-2/Icons';
import { Sample2QtyStepper } from '@/lib/sample-2/AddToCart';
import { useSample2Cart } from '@/lib/sample-2/CartProvider';
import {
  findSample2Product,
  formatSample2Price,
  panelBackground,
} from '@/lib/sample-2/catalogue';

export default function Sample2CartPage() {
  const { lines, hydrated, setQty, remove, clear } = useSample2Cart();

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
  const totalItems = resolved.reduce((n, { line }) => n + line.qty, 0);

  return (
    <Sample2BackgroundLayer>
      <div className="relative mx-auto flex max-w-sm flex-col gap-5 px-5 pb-10 pt-5">
        <Sample2InteriorHeader
          eyebrow="Bag"
          title={totalItems > 0 ? `${totalItems} item${totalItems === 1 ? '' : 's'}` : 'Your bag'}
          showCart={false}
        />

        {!hydrated && (
          <div className="rounded-2xl bg-black/55 p-6 text-center text-[12px] text-white/60 ring-1 ring-inset ring-white/10">
            Loading your bag…
          </div>
        )}

        {hydrated && resolved.length === 0 && (
          <div className="flex flex-col items-center gap-4 rounded-2xl bg-black/55 p-8 text-center ring-1 ring-inset ring-white/10">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-orange-500/15 text-orange-300 ring-1 ring-inset ring-orange-400/50">
              <span className="h-6 w-6">
                <Sample2Icon k="cart" />
              </span>
            </span>
            <div>
              <div className="text-[14px] font-semibold text-white">
                Your bag is empty
              </div>
              <div className="mt-1 text-[11px] text-white/65">
                Browse the tool belt library to add your first piece.
              </div>
            </div>
            <Link
              href="/link-page/sample-2/products"
              prefetch={false}
              className="inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-[12px] font-semibold text-white ring-1 ring-inset ring-orange-300/40 shadow-[0_8px_22px_rgba(255,120,30,0.45)]"
              style={{
                backgroundImage:
                  'linear-gradient(90deg, #ff8a2a 0%, #ff5a00 100%)',
              }}
            >
              Shop tool belts
              <span className="h-3.5 w-3.5">
                <Sample2Icon k="arrowRight" />
              </span>
            </Link>
          </div>
        )}

        {hydrated && resolved.length > 0 && (
          <>
            {/* ─── Line items ──────────────────────────────────────── */}
            <ul className="flex flex-col gap-3">
              {resolved.map(({ line, product }) => (
                <li
                  key={product.slug}
                  className="flex gap-3 rounded-2xl bg-black/55 p-3 ring-1 ring-inset ring-white/10"
                >
                  <Link
                    href={`/link-page/sample-2/products/${product.slug}`}
                    prefetch={false}
                    className="relative flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl ring-1 ring-inset ring-white/10"
                    style={
                      product.imageDataUrl
                        ? undefined
                        : { backgroundImage: panelBackground(product.gradient) }
                    }
                  >
                    {product.imageDataUrl ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={product.imageDataUrl}
                        alt={product.name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span className="absolute inset-0 bg-[radial-gradient(60%_50%_at_50%_80%,rgba(255,110,20,0.10),transparent_70%)]" />
                    )}
                  </Link>

                  <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="truncate text-[12.5px] font-semibold text-white">
                          {product.name}
                        </div>
                        <div className="truncate text-[10px] text-white/55">
                          {product.tagline}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => remove(product.slug)}
                        aria-label={`Remove ${product.name}`}
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-black/50 text-red-700 ring-1 ring-inset ring-red-900/50 hover:text-red-500 hover:ring-red-700/70"
                      >
                        <span className="h-3 w-3">
                          <Sample2Icon k="trash" />
                        </span>
                      </button>
                    </div>

                    <div className="flex items-center justify-between">
                      <Sample2QtyStepper
                        value={line.qty}
                        onChange={(next) => setQty(product.slug, next)}
                      />
                      <div className="text-right">
                        <div className="text-[9.5px] uppercase tracking-wider text-white/45">
                          Line total
                        </div>
                        <div className="text-[12.5px] font-semibold text-orange-300">
                          {formatSample2Price(product.priceMinor * line.qty)}
                        </div>
                      </div>
                    </div>
                  </div>
                </li>
              ))}
            </ul>

            {/* ─── Totals block ────────────────────────────────────── */}
            <section className="rounded-2xl bg-black/60 p-3 ring-1 ring-inset ring-orange-400/40 shadow-[0_8px_30px_rgba(255,120,30,0.18)]">
              <dl className="flex flex-col gap-1.5 text-[12px] text-white/80">
                <div className="flex items-center justify-between">
                  <dt>Items</dt>
                  <dd className="tabular-nums">{totalItems}</dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt>Shipping</dt>
                  <dd className="text-white/55">Quoted in chat</dd>
                </div>
                <div className="my-1 h-px bg-white/10" />
                <div className="flex items-center justify-between text-[14px] font-semibold text-white">
                  <dt>Subtotal</dt>
                  <dd className="tabular-nums text-orange-300">
                    {formatSample2Price(subtotalMinor)}
                  </dd>
                </div>
              </dl>
            </section>

            {/* ─── Primary CTAs ────────────────────────────────────── */}
            <div className="flex flex-col gap-2">
              <Link
                href="/link-page/sample-2/chat?from=cart"
                prefetch={false}
                className="inline-flex items-center justify-center gap-2 rounded-full px-5 py-3 text-[13px] font-semibold text-white shadow-[0_8px_22px_rgba(255,120,30,0.45)] ring-1 ring-inset ring-orange-300/40 transition-transform active:scale-[0.98]"
                style={{
                  backgroundImage:
                    'linear-gradient(90deg, #ff8a2a 0%, #ff5a00 100%)',
                }}
              >
                <span className="h-4 w-4">
                  <Sample2Icon k="chat" />
                </span>
                Checkout via Chat
                <span className="h-3.5 w-3.5">
                  <Sample2Icon k="arrowRight" />
                </span>
              </Link>
              <div className="grid grid-cols-2 gap-2">
                <Link
                  href="/link-page/sample-2/products"
                  prefetch={false}
                  className="inline-flex items-center justify-center gap-1.5 rounded-full bg-black/55 px-3 py-2.5 text-[11.5px] font-semibold text-white ring-1 ring-inset ring-white/15 hover:bg-black/70"
                >
                  <span className="h-3 w-3">
                    <Sample2Icon k="arrowLeft" />
                  </span>
                  Keep shopping
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm('Remove all items from your bag?')) {
                      clear();
                    }
                  }}
                  className="inline-flex items-center justify-center gap-1.5 rounded-full bg-black/55 px-3 py-2.5 text-[11.5px] font-semibold text-white/80 ring-1 ring-inset ring-white/15 hover:text-red-500 hover:ring-red-700/60"
                >
                  <span className="h-3 w-3 text-red-700">
                    <Sample2Icon k="trash" />
                  </span>
                  Clear bag
                </button>
              </div>
            </div>

            <p className="text-center text-[10px] text-white/50">
              Sample mode — no card is charged. Checkout is a chat conversation
              with the sample seller.
            </p>
          </>
        )}
      </div>
    </Sample2BackgroundLayer>
  );
}
