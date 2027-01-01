/**
 * Sample 2 — Owner products list.
 * Lists the owner's uploaded products with hero thumbnail (from IDB),
 * price, stock + edit shortcut. Empty state prompts the first upload.
 */
'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Sample2BackgroundLayer } from '@/lib/sample-2/BackgroundLayer';
import { Sample2Icon } from '@/lib/sample-2/Icons';
import { Sample2OwnerHeader } from '@/lib/sample-2/OwnerHeader';
import {
  clearAllSample2OwnerProducts,
  getDefaultSample2ImageStore,
  listSample2OwnerProducts,
  subscribeSample2ProductsChanges,
  type Sample2OwnerProduct,
} from '@/lib/sample-2/productStorage';
import {
  formatSample2Price,
  stockLabel,
  stockTone,
} from '@/lib/sample-2/catalogue';

export default function Sample2OwnerProductsPage() {
  const [products, setProducts] = useState<Sample2OwnerProduct[] | null>(null);
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function refresh() {
      const list = listSample2OwnerProducts();
      if (cancelled) return;
      setProducts(list);
      const store = getDefaultSample2ImageStore();
      const next: Record<string, string> = {};
      await Promise.all(
        list
          .filter((p) => p.hasImage)
          .map(async (p) => {
            const url = await store.get(p.slug);
            if (url) next[p.slug] = url;
          }),
      );
      if (!cancelled) setThumbs(next);
    }
    void refresh();
    const unsub = subscribeSample2ProductsChanges(() => void refresh());
    return () => {
      cancelled = true;
      unsub();
    };
  }, []);

  async function handleClearAll() {
    const store = getDefaultSample2ImageStore();
    await store.clear();
    clearAllSample2OwnerProducts();
    setConfirmClearAll(false);
  }

  return (
    <Sample2BackgroundLayer scrim="strong">
      <div className="relative mx-auto flex min-h-screen max-w-sm flex-col gap-3 px-5 pb-6 pt-5">
        <Sample2OwnerHeader
          eyebrow="Owner demo"
          title="Products"
          backHref="/link-page/sample-2/owner"
        />

        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] text-white/65">
            Your uploaded shop products. When at least one exists,
            customers see only your catalogue — the static scaffolder
            belts are the empty-state fallback.
          </p>
        </div>

        <Link
          href="/link-page/sample-2/owner/products/new"
          prefetch={false}
          className="inline-flex items-center justify-center gap-1.5 rounded-full px-4 py-2.5 text-[12.5px] font-semibold text-white shadow-[0_8px_22px_rgba(255,120,30,0.45)] ring-1 ring-inset ring-orange-300/40"
          style={{
            backgroundImage: 'linear-gradient(90deg, #ff8a2a 0%, #ff5a00 100%)',
          }}
        >
          <span className="h-3.5 w-3.5">
            <Sample2Icon k="plus" />
          </span>
          Add product
        </Link>

        {products === null ? (
          <div className="rounded-2xl bg-black/55 p-5 text-center text-[12px] text-white/60 ring-1 ring-inset ring-white/10">
            Loading…
          </div>
        ) : products.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-2xl bg-black/55 p-6 text-center ring-1 ring-inset ring-white/10">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-orange-500/15 text-orange-300 ring-1 ring-inset ring-orange-400/50">
              <span className="h-6 w-6">
                <Sample2Icon k="package" />
              </span>
            </span>
            <div>
              <div className="text-[13px] font-semibold text-white">
                No products yet
              </div>
              <div className="mt-1 text-[11px] text-white/65">
                Customers currently see the 8 sample scaffolder belts. Add
                a product to take over the shop.
              </div>
            </div>
          </div>
        ) : (
          <ul className="flex flex-col gap-2">
            {products.map((p) => (
              <li
                key={p.slug}
                className="flex gap-3 rounded-2xl bg-black/55 p-3 ring-1 ring-inset ring-white/10"
              >
                <Link
                  href={`/link-page/sample-2/owner/products/${p.slug}/edit`}
                  prefetch={false}
                  className="relative flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-black/50 ring-1 ring-inset ring-white/15"
                >
                  {thumbs[p.slug] ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={thumbs[p.slug]}
                      alt=""
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="h-5 w-5 text-white/35">
                      <Sample2Icon k="package" />
                    </span>
                  )}
                </Link>
                <div className="flex min-w-0 flex-1 flex-col justify-center gap-0.5">
                  <Link
                    href={`/link-page/sample-2/owner/products/${p.slug}/edit`}
                    prefetch={false}
                    className="truncate text-[12.5px] font-semibold text-white hover:text-orange-200"
                  >
                    {p.name}
                  </Link>
                  <div className="truncate text-[10.5px] text-white/55">
                    {p.tagline || <span className="text-white/35">No tagline</span>}
                  </div>
                  <div className="mt-0.5 flex items-center gap-2 text-[10px]">
                    <span className="font-semibold text-orange-300">
                      {formatSample2Price(p.priceMinor)}
                    </span>
                    <span className="h-2 w-px bg-white/15" />
                    <span className={stockTone(p.stock)}>{stockLabel(p.stock)}</span>
                  </div>
                  <Link
                    href={`/link-page/sample-2/owner/products/${p.slug}/sales-modes`}
                    prefetch={false}
                    className="mt-1 inline-flex w-fit items-center gap-1 rounded-full bg-orange-500/15 px-2 py-0.5 text-[10px] font-semibold text-orange-200 ring-1 ring-inset ring-orange-300/30 hover:bg-orange-500/25"
                  >
                    Sales modes
                  </Link>
                </div>
                <Link
                  href={`/link-page/sample-2/owner/products/${p.slug}/edit`}
                  prefetch={false}
                  aria-label={`Edit ${p.name}`}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-black/55 text-orange-300 ring-1 ring-inset ring-orange-400/40 hover:bg-black/75"
                >
                  <span className="h-3.5 w-3.5">
                    <Sample2Icon k="arrowRight" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}

        {products && products.length > 0 && (
          <section className="mt-2 rounded-2xl bg-black/55 p-3 ring-1 ring-inset ring-red-900/40">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-red-300">
              Reset shop
            </div>
            <p className="mt-1 text-[10.5px] leading-snug text-white/65">
              Deletes every uploaded product and image. Customers return
              to the static sample scaffolder belt catalogue.
            </p>
            {!confirmClearAll ? (
              <button
                type="button"
                onClick={() => setConfirmClearAll(true)}
                className="mt-2 inline-flex items-center gap-1 rounded-full bg-black/55 px-3 py-1.5 text-[10.5px] font-semibold text-red-700 ring-1 ring-inset ring-red-900/50 hover:text-red-500 hover:ring-red-700/70"
              >
                <span className="h-3 w-3">
                  <Sample2Icon k="trash" />
                </span>
                Clear all products
              </button>
            ) : (
              <div className="mt-2 flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="inline-flex items-center gap-1 rounded-full bg-red-900/40 px-3 py-1.5 text-[10.5px] font-semibold text-red-200 ring-1 ring-inset ring-red-700/60 hover:bg-red-900/60"
                >
                  Confirm clear all
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(false)}
                  className="inline-flex items-center gap-1 rounded-full bg-black/55 px-3 py-1.5 text-[10.5px] font-semibold text-white/80 ring-1 ring-inset ring-white/15 hover:text-white"
                >
                  Cancel
                </button>
              </div>
            )}
          </section>
        )}
      </div>
    </Sample2BackgroundLayer>
  );
}
