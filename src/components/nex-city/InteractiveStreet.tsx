'use client';

/**
 * InteractiveStreet — the Phase 6 prototype "walk the street" affordance.
 *
 * Doctrine:
 *   • We render ONLY real merchants: each stop on the street is backed by
 *     an approved `CityMerchantPlacement` + a real NEX user (the server
 *     wrapper resolved these already).
 *   • No fabricated distances, ratings, or storefront art. Storefront
 *     visuals come from the merchant's OWN logo / first-product image if
 *     present; otherwise a neutral placeholder — NEVER a random stock
 *     image.
 *   • "ENTER SHOP" routes into the canonical Phase 5 adapter at
 *     `/nex-city/shop/[businessId]`. Fall-back destination (if the city
 *     adapter ever 404'd) is the public `/{slug}` profile, preserving
 *     doctrine §2: the business identity is owned by Sample 2.
 *
 * Interaction:
 *   • Forward ▶ and ◀ Back buttons advance/retreat the cursor.
 *   • Keyboard arrows (←/→) work when the component has focus.
 *   • A small horizontal strip under the main card previews up to three
 *     adjacent shops so the user can feel the street's length.
 *
 * Accessibility:
 *   • aria-live region announces which merchant is currently in view.
 *   • ENTER SHOP is an actual <Link>, so right-click/open-in-new-tab
 *     behaves normally.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { StreetStop } from './street-stop';

export type { StreetStop } from './street-stop';
export { toStreetStop } from './street-stop';

export interface InteractiveStreetProps {
  stops: StreetStop[];
}

export default function InteractiveStreet({ stops }: InteractiveStreetProps) {
  const [cursor, setCursor] = useState(0);
  const clamped = Math.min(Math.max(cursor, 0), Math.max(stops.length - 1, 0));

  const current = stops[clamped];
  const peekWindow = useMemo(() => {
    if (stops.length === 0) return [] as Array<{ stop: StreetStop; index: number }>;
    const out: Array<{ stop: StreetStop; index: number }> = [];
    for (let i = clamped - 1; i <= clamped + 1; i += 1) {
      if (i < 0 || i >= stops.length || i === clamped) continue;
      out.push({ stop: stops[i]!, index: i });
    }
    return out;
  }, [stops, clamped]);

  const go = useCallback(
    (delta: number) => {
      setCursor((c) => {
        const next = c + delta;
        if (next < 0) return 0;
        if (next > stops.length - 1) return stops.length - 1;
        return next;
      });
    },
    [stops.length],
  );

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'ArrowLeft') go(-1);
      else if (e.key === 'ArrowRight') go(1);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go]);

  // Zero-placement empty state. Intentionally honest (doctrine §5/§6/§11).
  if (stops.length === 0 || !current) {
    return (
      <div className="mt-2 rounded-2xl bg-black/40 p-5 text-center text-sm text-white ring-1 ring-white/10">
        <p className="font-semibold text-white">
          No verified businesses on this street yet
        </p>
        <p className="mt-1 text-white/75">
          NEX HQ is placing real merchants here. When a business is
          approved, you'll be able to walk past their storefront and enter
          their shop directly.
        </p>
      </div>
    );
  }

  const position = `${clamped + 1} of ${stops.length}`;
  const enterHref = `/nex-city/shop/${current.businessId}`;
  const fallbackHref = current.slug ? `/${current.slug}` : null;

  return (
    <section
      aria-label="Interactive city street"
      className="mt-2 flex flex-col gap-3"
    >
      {/* Storefront hero card — the merchant directly in front of you. */}
      <div
        aria-live="polite"
        className="overflow-hidden rounded-2xl bg-black/45 ring-1 ring-white/15 shadow-2xl"
      >
        <div className="relative h-40 w-full bg-black/40">
          {current.storefrontThumbUrl ? (
            <img
              src={current.storefrontThumbUrl}
              alt=""
              className="h-full w-full object-cover opacity-90"
              loading="lazy"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-[10px] uppercase tracking-[0.18em] text-white/60">
              Storefront
            </div>
          )}
          <span className="absolute left-2 top-2 rounded-full bg-black/70 px-2 py-0.5 text-[10px] font-semibold text-white/85 ring-1 ring-white/15">
            {position}
          </span>
        </div>
        <div className="flex items-start gap-3 p-3">
          <div className="h-10 w-10 flex-shrink-0 overflow-hidden rounded-full bg-white/10 ring-1 ring-white/15">
            {current.logoUrl ? (
              <img
                src={current.logoUrl}
                alt=""
                className="h-full w-full object-cover"
                loading="lazy"
              />
            ) : null}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-white">
              {current.name}
            </p>
            {current.tagline ? (
              <p className="truncate text-[11px] text-white/75">
                {current.tagline}
              </p>
            ) : null}
            <p className="mt-0.5 text-[10px] text-white/60">
              {current.productCount === 0
                ? 'No products listed yet'
                : `${current.productCount} product${current.productCount === 1 ? '' : 's'} on record`}
            </p>
          </div>
        </div>
        <div className="flex gap-2 border-t border-white/10 p-2">
          <Link
            href={enterHref}
            className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-orange-400 px-3 py-2 text-xs font-semibold text-white shadow-lg ring-1 ring-orange-200/40 transition hover:brightness-110"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-3.5 w-3.5"
            >
              <path d="M3 9h18l-2 11H5z" />
              <path d="M8 9V6a4 4 0 1 1 8 0v3" />
            </svg>
            ENTER SHOP
          </Link>
          {fallbackHref ? (
            <Link
              href={fallbackHref}
              className="inline-flex items-center justify-center gap-1 rounded-xl bg-white/10 px-3 py-2 text-xs font-medium text-white ring-1 ring-white/15 hover:bg-white/15"
              title={`Visit ${current.name}'s public profile`}
            >
              Profile
            </Link>
          ) : null}
        </div>
      </div>

      {/* Navigation controls. */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => go(-1)}
          disabled={clamped === 0}
          className="inline-flex items-center gap-1 rounded-full bg-black/55 px-3 py-1.5 text-[11px] font-semibold text-white ring-1 ring-white/15 transition hover:bg-black/75 disabled:opacity-40"
          aria-label="Walk back to previous shop"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-3 w-3"
          >
            <path d="M15 18l-6-6 6-6" />
          </svg>
          Back
        </button>
        <span className="text-[10px] uppercase tracking-[0.14em] text-white/60">
          Walking the street
        </span>
        <button
          type="button"
          onClick={() => go(1)}
          disabled={clamped === stops.length - 1}
          className="inline-flex items-center gap-1 rounded-full bg-black/55 px-3 py-1.5 text-[11px] font-semibold text-white ring-1 ring-white/15 transition hover:bg-black/75 disabled:opacity-40"
          aria-label="Walk forward to next shop"
        >
          Forward
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-3 w-3"
          >
            <path d="M9 6l6 6-6 6" />
          </svg>
        </button>
      </div>

      {/* Peek strip — adjacent shops so the street feels continuous. */}
      {peekWindow.length > 0 ? (
        <ul className="flex gap-2 overflow-x-auto pb-1" aria-label="Nearby shops">
          {peekWindow.map(({ stop, index }) => (
            <li key={stop.placementId}>
              <button
                type="button"
                onClick={() => setCursor(index)}
                className="flex w-36 flex-shrink-0 flex-col overflow-hidden rounded-xl bg-black/35 text-left ring-1 ring-white/10 transition hover:bg-black/50"
                aria-label={`Go to ${stop.name}`}
              >
                <div className="h-16 w-full bg-black/40">
                  {stop.storefrontThumbUrl ? (
                    <img
                      src={stop.storefrontThumbUrl}
                      alt=""
                      className="h-full w-full object-cover opacity-90"
                      loading="lazy"
                    />
                  ) : null}
                </div>
                <div className="p-2">
                  <p className="truncate text-[11px] font-semibold text-white">
                    {stop.name}
                  </p>
                  <p className="text-[9px] uppercase tracking-[0.12em] text-white/55">
                    {index < clamped ? 'Behind you' : 'Ahead'}
                  </p>
                </div>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
