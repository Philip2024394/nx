/**
 * Sample 2 — Product library (all tool belts).
 *
 * Dev-only; not reachable from production surfaces. Resolves the
 * effective catalogue client-side: when the owner has any uploaded
 * products the static defaults are hidden entirely (sealed rule (c),
 * 2026-12-30); otherwise the 8 sample scaffolder belts render.
 */
'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Sample2BackgroundLayer } from '@/lib/sample-2/BackgroundLayer';
import { Sample2InteriorHeader } from '@/lib/sample-2/InteriorHeader';
import { Sample2Icon } from '@/lib/sample-2/Icons';
import {
  SAMPLE_2_PRODUCTS,
  formatSample2Price,
  panelBackground,
  stockLabel,
  stockTone,
  type Sample2Product,
} from '@/lib/sample-2/catalogue';
import {
  loadEffectiveSample2Catalogue,
  subscribeSample2ProductsChanges,
} from '@/lib/sample-2/productStorage';

const CATEGORY_LABEL: Record<'standard' | 'pro' | 'specialist', string> = {
  pro: 'Pro',
  standard: 'Standard',
  specialist: 'Specialist',
};

export default function Sample2ProductsPage() {
  const [products, setProducts] = useState<Sample2Product[]>(() => [...SAMPLE_2_PRODUCTS]);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function refresh() {
      const list = await loadEffectiveSample2Catalogue();
      if (!cancelled) {
        setProducts(list);
        setHydrated(true);
      }
    }
    void refresh();
    const unsub = subscribeSample2ProductsChanges(() => void refresh());
    return () => {
      cancelled = true;
      unsub();
    };
  }, []);

  return (
    <Sample2BackgroundLayer>
      <div className="relative mx-auto flex max-w-sm flex-col gap-5 px-5 pb-10 pt-5">
        <Sample2InteriorHeader
          eyebrow="Collection"
          title="Tool Belt Library"
          share={{
            title: 'Scaffolders Tool Belt Library — X-Rated Boss',
            description: 'The full range of pro, standard and specialist belts.',
          }}
        />

        {/* ─── Intro strip ─────────────────────────────────────────── */}
        <section className="rounded-2xl bg-black/55 p-3 ring-1 ring-inset ring-orange-400/30">
          <h2 className="text-[13px] font-semibold text-white">
            Built for the Professionals.
          </h2>
          <p className="mt-1 text-[11px] leading-snug text-white/70">
            Hand-stitched belts, forged hardware and pouches rigged for a full
            shift on the scaffold. Tap any belt to see the full spec.
          </p>
        </section>

        {!hydrated && (
          <div className="rounded-2xl bg-black/55 p-3 text-center text-[11px] text-white/50 ring-1 ring-inset ring-white/10">
            Loading catalogue…
          </div>
        )}

        {hydrated && products.length === 0 && (
          <div className="rounded-2xl bg-black/55 p-5 text-center text-[12px] text-white/60 ring-1 ring-inset ring-white/10">
            No products available.
          </div>
        )}

        {/* ─── Product grid ────────────────────────────────────────── */}
        {products.length > 0 && (
          <ul className="grid grid-cols-2 gap-3">
            {products.map((p) => (
              <li
                key={p.slug}
                className="relative flex flex-col gap-2 rounded-2xl bg-black/55 p-2 ring-1 ring-inset ring-white/10 backdrop-blur-sm"
              >
                <Link
                  href={`/link-page/sample-2/products/${p.slug}`}
                  prefetch={false}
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
                    <>
                      <span className="absolute inset-0 bg-[radial-gradient(60%_50%_at_50%_80%,rgba(255,110,20,0.10),transparent_70%)]" />
                      <span className="relative px-2 text-center text-[9px] font-medium uppercase tracking-wide text-white/55">
                        {p.name}
                      </span>
                    </>
                  )}
                  <span className="absolute left-2 top-2 inline-flex items-center rounded-full bg-black/60 px-2 py-0.5 text-[8.5px] font-semibold uppercase tracking-wider text-orange-200 ring-1 ring-inset ring-orange-300/40">
                    {CATEGORY_LABEL[p.category]}
                  </span>
                </Link>

                <div className="flex-1 px-0.5">
                  <div className="truncate text-[12px] font-semibold text-white">
                    {p.name}
                  </div>
                  <div className="truncate text-[10px] text-white/60">
                    {p.tagline}
                  </div>
                  <div className={`mt-0.5 text-[9.5px] ${stockTone(p.stock)}`}>
                    {stockLabel(p.stock)}
                  </div>
                  <div className="mt-1 text-[11px] font-semibold text-orange-300">
                    {formatSample2Price(p.priceMinor)}
                  </div>
                </div>

                <Link
                  href={`/link-page/sample-2/products/${p.slug}`}
                  prefetch={false}
                  className="inline-flex items-center justify-center gap-1 rounded-full px-2 py-1 text-[10px] font-semibold text-white ring-1 ring-inset ring-orange-300/40"
                  style={{
                    backgroundImage:
                      'linear-gradient(90deg, #ff8a2a 0%, #ff5a00 100%)',
                  }}
                >
                  View Details
                  <span className="h-2.5 w-2.5">
                    <Sample2Icon k="arrowRight" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}

        {/* ─── Help strip ──────────────────────────────────────────── */}
        <div className="flex items-center gap-3 rounded-2xl bg-black/55 p-3 ring-1 ring-inset ring-white/10">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-500/15 text-orange-300 ring-1 ring-inset ring-orange-400/50">
            <span className="h-5 w-5">
              <Sample2Icon k="chat" />
            </span>
          </span>
          <div className="min-w-0 flex-1">
            <div className="truncate text-[12px] font-semibold text-white">
              Not sure which belt?
            </div>
            <div className="truncate text-[10.5px] text-white/70">
              Chat with us — we spec every rig by hand.
            </div>
          </div>
          <Link
            href="/link-page/sample-2/chat"
            prefetch={false}
            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-black/60 px-3 py-1.5 text-[11px] font-semibold text-white ring-1 ring-inset ring-orange-300/40"
          >
            Chat
            <span className="h-3 w-3">
              <Sample2Icon k="arrowRight" />
            </span>
          </Link>
        </div>
      </div>
    </Sample2BackgroundLayer>
  );
}
