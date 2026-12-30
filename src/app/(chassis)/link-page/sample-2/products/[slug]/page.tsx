/**
 * Sample 2 — Product detail page.
 *
 * Dev-only; not reachable from production surfaces. Uses the effective
 * resolver so owner-uploaded products are shown when the owner has any;
 * otherwise falls back to the static sample scaffolder belts.
 */
'use client';

import Link from 'next/link';
import { use, useEffect, useMemo, useRef, useState } from 'react';
import { Sample2BackgroundLayer } from '@/lib/sample-2/BackgroundLayer';
import { Sample2InteriorHeader } from '@/lib/sample-2/InteriorHeader';
import { Sample2Icon } from '@/lib/sample-2/Icons';
import { Sample2AddToCartPanel } from '@/lib/sample-2/AddToCart';
import {
  formatSample2Price,
  panelBackground,
  stockLabel,
  stockTone,
  type Sample2Product,
} from '@/lib/sample-2/catalogue';
import {
  loadEffectiveSample2Catalogue,
  loadEffectiveSample2Product,
  subscribeSample2ProductsChanges,
} from '@/lib/sample-2/productStorage';

const CATEGORY_LABEL: Record<'standard' | 'pro' | 'specialist', string> = {
  pro: 'Pro Series',
  standard: 'Standard Series',
  specialist: 'Specialist Series',
};

export default function Sample2ProductDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = use(params);
  const [product, setProduct] = useState<Sample2Product | null>(null);
  const [related, setRelated] = useState<Sample2Product[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [activeImage, setActiveImage] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function refresh() {
      const p = await loadEffectiveSample2Product(slug);
      if (cancelled) return;
      setProduct(p);
      if (p) {
        setActiveImage(p.imageDataUrl ?? null);
        setPlaying(false);
        const catalogue = await loadEffectiveSample2Catalogue();
        if (!cancelled) {
          setRelated(catalogue.filter((x) => x.slug !== p.slug).slice(0, 3));
        }
      } else {
        setRelated([]);
      }
      if (!cancelled) setHydrated(true);
    }
    void refresh();
    const unsub = subscribeSample2ProductsChanges(() => void refresh());
    return () => {
      cancelled = true;
      unsub();
    };
  }, [slug]);

  const thumbs = useMemo(
    () => (product?.thumbnailDataUrls ?? []).filter(Boolean) as string[],
    [product],
  );
  const hasVideo = !!product?.videoDataUrl;
  const heroImage = activeImage ?? product?.imageDataUrl ?? null;

  if (!hydrated) {
    return (
      <Sample2BackgroundLayer>
        <div className="relative mx-auto flex max-w-sm flex-col gap-5 px-5 pb-10 pt-5">
          <Sample2InteriorHeader eyebrow="Loading" title="…" />
          <div className="rounded-2xl bg-black/55 p-5 text-center text-[12px] text-white/60 ring-1 ring-inset ring-white/10">
            Loading product…
          </div>
        </div>
      </Sample2BackgroundLayer>
    );
  }

  if (!product) {
    return (
      <Sample2BackgroundLayer>
        <div className="relative mx-auto flex max-w-sm flex-col gap-5 px-5 pb-10 pt-5">
          <Sample2InteriorHeader
            eyebrow="Not found"
            title="Product unavailable"
            backHref="/link-page/sample-2/products"
          />
          <div className="rounded-2xl bg-black/55 p-5 text-center text-[12px] text-white/70 ring-1 ring-inset ring-white/10">
            This product is no longer in the shop.
            <div className="mt-3">
              <Link
                href="/link-page/sample-2/products"
                prefetch={false}
                className="inline-flex items-center gap-1 rounded-full bg-black/55 px-3 py-1.5 text-[11px] font-semibold text-white ring-1 ring-inset ring-orange-300/40"
              >
                Browse all
              </Link>
            </div>
          </div>
        </div>
      </Sample2BackgroundLayer>
    );
  }

  return (
    <Sample2BackgroundLayer>
      <div className="relative mx-auto flex max-w-sm flex-col gap-5 px-5 pb-10 pt-5">
        <Sample2InteriorHeader
          eyebrow={CATEGORY_LABEL[product.category]}
          title={product.name}
          backHref="/link-page/sample-2/products"
          share={{
            title: `${product.name} — ${formatSample2Price(product.priceMinor)}`,
            description: product.tagline,
          }}
        />

        {/* ─── Hero panel ──────────────────────────────────────────── */}
        <section
          className="relative flex aspect-square items-center justify-center overflow-hidden rounded-3xl ring-1 ring-inset ring-orange-400/40 shadow-[0_12px_40px_rgba(255,120,30,0.25)]"
          style={heroImage || playing ? undefined : { backgroundImage: panelBackground(product.gradient) }}
        >
          {playing && product.videoDataUrl ? (
            <video
              ref={videoRef}
              src={product.videoDataUrl}
              className="h-full w-full object-cover"
              controls
              autoPlay
              playsInline
              onEnded={() => setPlaying(false)}
            />
          ) : heroImage ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={heroImage}
              alt={product.name}
              className="h-full w-full object-cover"
            />
          ) : (
            <>
              <span className="absolute inset-0 bg-[radial-gradient(60%_50%_at_50%_80%,rgba(255,110,20,0.10),transparent_70%)]" />
              <span className="relative px-6 text-center text-[11px] font-medium uppercase tracking-wide text-white/55">
                {product.name}
              </span>
            </>
          )}

          {!playing && (
            <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-black/60 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-orange-200 ring-1 ring-inset ring-orange-300/40">
              <span className="h-2.5 w-2.5">
                <Sample2Icon k="package" />
              </span>
              {CATEGORY_LABEL[product.category]}
            </span>
          )}

          {hasVideo && !playing && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setPlaying(true);
              }}
              aria-label="Play product video"
              className="absolute bottom-3 right-3 z-10 flex h-12 w-12 items-center justify-center rounded-full bg-black/70 text-white ring-1 ring-inset ring-orange-300/60 shadow-[0_6px_20px_rgba(0,0,0,0.6)] backdrop-blur-sm transition active:scale-95 hover:bg-black/85"
            >
              <svg viewBox="0 0 24 24" className="h-6 w-6 translate-x-[1px] fill-current" aria-hidden="true">
                <path d="M8 5v14l11-7z" />
              </svg>
            </button>
          )}

          {playing && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setPlaying(false);
              }}
              aria-label="Close video"
              className="absolute right-3 top-3 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-black/70 text-white ring-1 ring-inset ring-white/30 backdrop-blur-sm"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4 fill-none stroke-current" strokeWidth={2.5} strokeLinecap="round" aria-hidden="true">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          )}
        </section>

        {/* ─── Thumbnail picker ────────────────────────────────────── */}
        {(thumbs.length > 0 || product.imageDataUrl) && thumbs.length > 0 && (
          <section className="flex gap-2">
            {[product.imageDataUrl, ...thumbs].filter(Boolean).slice(0, 5).map((url, i) => {
              const isActive = !playing && heroImage === url;
              return (
                <button
                  key={`${i}-${(url as string).slice(0, 24)}`}
                  type="button"
                  onClick={() => {
                    setPlaying(false);
                    setActiveImage(url as string);
                  }}
                  className={`relative flex aspect-square flex-1 items-center justify-center overflow-hidden rounded-xl ring-1 ring-inset transition ${
                    isActive ? 'ring-orange-400/80' : 'ring-white/15 hover:ring-white/40'
                  }`}
                  aria-label={`View photo ${i + 1}`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={url as string} alt="" className="h-full w-full object-cover" />
                </button>
              );
            })}
          </section>
        )}

        {/* ─── Title + price block ─────────────────────────────────── */}
        <section>
          <h2
            className="font-serif text-[30px] font-bold italic leading-tight text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.6)]"
          >
            {product.name}
          </h2>
          <p className="mt-1 text-[13px] italic text-orange-300/90">
            {product.tagline}
          </p>
          <div className="mt-3 flex items-end justify-between">
            <div
              className="font-serif text-[28px] font-bold italic leading-none"
              style={{
                backgroundImage:
                  'linear-gradient(90deg, #ffb45a 0%, #ff7a1a 55%, #ff5a00 100%)',
                WebkitBackgroundClip: 'text',
                backgroundClip: 'text',
                color: 'transparent',
              }}
            >
              {formatSample2Price(product.priceMinor)}
            </div>
            <div
              className={`inline-flex items-center gap-1.5 rounded-full bg-black/60 px-3 py-1 text-[10.5px] ring-1 ring-inset ring-white/15 ${stockTone(product.stock)}`}
            >
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-current shadow-[0_0_6px_currentColor]" />
              {stockLabel(product.stock)}
            </div>
          </div>
        </section>

        {/* ─── Add to cart panel ───────────────────────────────────── */}
        <section className="rounded-2xl bg-black/55 p-3 ring-1 ring-inset ring-orange-400/30">
          <Sample2AddToCartPanel slug={product.slug} />
          <p className="mt-2 text-center text-[10px] text-white/55">
            Checkout completes in the sample chat — no live payment is taken.
          </p>
        </section>

        {/* ─── Description ─────────────────────────────────────────── */}
        {product.description && (
          <section>
            <h3 className="flex items-center gap-2 text-[14px] font-semibold text-white">
              <span className="inline-block h-4 w-[3px] rounded-sm bg-gradient-to-b from-[#ffb45a] to-[#ff5a00]" />
              About this product
            </h3>
            <p className="mt-2 text-[12px] leading-relaxed text-white/80">
              {product.description}
            </p>
          </section>
        )}

        {/* ─── Features ────────────────────────────────────────────── */}
        {product.features.length > 0 && (
          <section>
            <h3 className="flex items-center gap-2 text-[14px] font-semibold text-white">
              <span className="inline-block h-4 w-[3px] rounded-sm bg-gradient-to-b from-[#ffb45a] to-[#ff5a00]" />
              Build sheet
            </h3>
            <ul className="mt-2 flex flex-col gap-1.5">
              {product.features.map((f) => (
                <li
                  key={f}
                  className="flex items-start gap-2 rounded-xl bg-black/45 px-3 py-2 ring-1 ring-inset ring-white/10 text-[11.5px] text-white/85"
                >
                  <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-orange-500/20 text-orange-300 ring-1 ring-inset ring-orange-400/50">
                    <span className="h-2.5 w-2.5">
                      <Sample2Icon k="check" />
                    </span>
                  </span>
                  <span>{f}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* ─── Trust strip ─────────────────────────────────────────── */}
        <div className="flex items-center justify-between rounded-full bg-black/55 px-3 py-2 ring-1 ring-inset ring-white/10 text-[10.5px] text-white/75">
          <span className="inline-flex items-center gap-1">
            <span className="h-3 w-3 text-orange-300">
              <Sample2Icon k="shield" />
            </span>
            Lifetime repair
          </span>
          <span className="h-3 w-px bg-white/15" />
          <span className="inline-flex items-center gap-1">
            <span className="h-3 w-3 text-orange-300">
              <Sample2Icon k="bolt" />
            </span>
            Hand-forged
          </span>
          <span className="h-3 w-px bg-white/15" />
          <span className="inline-flex items-center gap-1">
            <span className="h-3 w-3 text-orange-300">
              <Sample2Icon k="globe" />
            </span>
            Ships worldwide
          </span>
        </div>

        {/* ─── Related ─────────────────────────────────────────────── */}
        {related.length > 0 && (
          <section>
            <h3 className="flex items-center gap-2 text-[14px] font-semibold text-white">
              <span className="inline-block h-4 w-[3px] rounded-sm bg-gradient-to-b from-[#ffb45a] to-[#ff5a00]" />
              Also in the shop
            </h3>
            <ul className="mt-2 grid grid-cols-3 gap-2">
              {related.map((p) => (
                <li key={p.slug}>
                  <Link
                    href={`/link-page/sample-2/products/${p.slug}`}
                    prefetch={false}
                    className="flex flex-col gap-1.5 rounded-2xl bg-black/55 p-2 ring-1 ring-inset ring-white/10 hover:ring-orange-400/40"
                  >
                    <span
                      className="relative flex aspect-square items-center justify-center overflow-hidden rounded-xl"
                      style={p.imageDataUrl ? undefined : { backgroundImage: panelBackground(p.gradient) }}
                    >
                      {p.imageDataUrl ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={p.imageDataUrl}
                          alt={p.name}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <span className="absolute inset-0 bg-[radial-gradient(60%_50%_at_50%_80%,rgba(255,110,20,0.10),transparent_70%)]" />
                      )}
                    </span>
                    <span className="truncate text-[10.5px] font-semibold text-white">
                      {p.name}
                    </span>
                    <span className="text-[9.5px] font-semibold text-orange-300">
                      {formatSample2Price(p.priceMinor)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </Sample2BackgroundLayer>
  );
}
