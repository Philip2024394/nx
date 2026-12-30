/**
 * Sample 2 — product carousel for the Link Page home.
 *
 * Shows two product cards per page so each card fits cleanly inside
 * the phone-frame content column (max-w-sm). Auto-advances through
 * every pair; the first user interaction with an arrow button pauses
 * the rotation and hands control to the arrows.
 */
'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Sample2Icon } from './Icons';
import {
  SAMPLE_2_PRODUCTS,
  formatSample2Price,
  panelBackground,
  type Sample2Product,
} from './catalogue';

const AUTO_ADVANCE_MS = 3500;
const PAIR_SIZE = 2;

function chunkPairs(products: ReadonlyArray<Sample2Product>): Sample2Product[][] {
  const pages: Sample2Product[][] = [];
  for (let i = 0; i < products.length; i += PAIR_SIZE) {
    pages.push(products.slice(i, i + PAIR_SIZE));
  }
  return pages;
}

export function Sample2ProductsCarousel() {
  const pages = chunkPairs(SAMPLE_2_PRODUCTS);
  const pageCount = pages.length;
  const [page, setPage] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused || pageCount <= 1) return;
    const id = window.setInterval(() => {
      setPage((p) => (p + 1) % pageCount);
    }, AUTO_ADVANCE_MS);
    return () => window.clearInterval(id);
  }, [paused, pageCount]);

  function prev() {
    setPaused(true);
    setPage((p) => (p - 1 + pageCount) % pageCount);
  }
  function next() {
    setPaused(true);
    setPage((p) => (p + 1) % pageCount);
  }

  const visible = pages[page] ?? [];

  return (
    <div className="relative">
      <ul className="grid grid-cols-2 gap-2">
        {visible.map((p, i) => {
          const featuredCard = i === 0;
          return (
            <li
              key={p.slug}
              className={
                'relative flex flex-col gap-2 rounded-2xl bg-black/55 p-2 ring-1 ring-inset backdrop-blur-sm ' +
                (featuredCard
                  ? 'ring-orange-400/60 shadow-[0_8px_30px_rgba(255,120,30,0.25)]'
                  : 'ring-white/10')
              }
            >
              <Link
                href={`/link-page/sample-2/products/${p.slug}`}
                prefetch={false}
                className="relative flex aspect-square items-center justify-center overflow-hidden rounded-xl"
                style={{ backgroundImage: panelBackground(p.gradient) }}
              >
                <span className="absolute inset-0 bg-[radial-gradient(60%_50%_at_50%_80%,rgba(255,110,20,0.10),transparent_70%)]" />
                <span className="relative px-2 text-center text-[10px] font-medium uppercase tracking-wide text-white/55">
                  {p.name}
                </span>
              </Link>
              <div className="flex-1 px-0.5">
                <div className="truncate text-[12px] font-semibold text-white">
                  {p.name}
                </div>
                <div className="truncate text-[10px] text-white/60">{p.tagline}</div>
                <div className="mt-0.5 text-[11.5px] font-semibold text-orange-300">
                  {formatSample2Price(p.priceMinor)}
                </div>
              </div>
              <Link
                href={`/link-page/sample-2/products/${p.slug}`}
                prefetch={false}
                className="inline-flex items-center justify-center gap-1 rounded-full px-2 py-1 text-[10.5px] font-semibold text-white ring-1 ring-inset ring-orange-300/40"
                style={{
                  backgroundImage: 'linear-gradient(90deg, #ff8a2a 0%, #ff5a00 100%)',
                }}
              >
                View Details
                <span className="h-2.5 w-2.5">
                  <Sample2Icon k="arrowRight" />
                </span>
              </Link>
            </li>
          );
        })}
      </ul>

      <button
        type="button"
        onClick={prev}
        aria-label="Previous products"
        className="absolute -left-2 top-[42%] flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full bg-black/75 text-white/85 ring-1 ring-inset ring-white/15 hover:bg-black/90"
      >
        <span className="h-3.5 w-3.5">
          <Sample2Icon k="chevronLeft" />
        </span>
      </button>
      <button
        type="button"
        onClick={next}
        aria-label="Next products"
        className="absolute -right-2 top-[42%] flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full bg-black/75 text-white/85 ring-1 ring-inset ring-white/15 hover:bg-black/90"
      >
        <span className="h-3.5 w-3.5">
          <Sample2Icon k="chevronRight" />
        </span>
      </button>

      {/* Pagination dots — one per pair */}
      <div className="mt-3 flex items-center justify-center gap-1.5">
        {pages.map((_, i) => (
          <span
            key={i}
            className={
              'rounded-full transition-all ' +
              (i === page
                ? 'h-1 w-5 bg-gradient-to-r from-[#ff9a3c] to-[#ff5a00]'
                : 'h-1 w-1 bg-white/35')
            }
            aria-hidden
          />
        ))}
      </div>
    </div>
  );
}
