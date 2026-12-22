'use client';
/**
 * ChatShopDiscovery — in-chat shop discovery slider.
 *
 * Collapsed:  a slim centred chevron at the very top of the chat
 *             container. No permanent search bar, no header growth.
 *             Button is a proper <button type="button"> with
 *             `aria-expanded` and `aria-controls` so assistive tech
 *             can announce the panel state.
 *
 * Expanded:   a slide-down panel INSIDE the existing chat container
 *             (never full-screen, never a new route). Contents:
 *               1. Search row — compact input + filter button on one
 *                  horizontal row.
 *               2. Filter sheet (toggleable) — country (default to
 *                  the user's country, with "Any"), product/service,
 *                  business category, optional city.
 *               3. "Offers from NEX shops" strip — horizontal
 *                  continuously-browsable carousel of compact
 *                  product thumbnails with a small gold -N% badge
 *                  over each image and a short category caption
 *                  underneath. "View all" opens /offers.
 *
 * Empty state: the panel renders cleanly even when no offers exist
 * yet, as required by the owner directive ("it must show even if we
 * have no shops yet").
 *
 * Reduced motion: the slide-down animation is CSS-driven via a
 * single transformed container; when the user has
 * `prefers-reduced-motion: reduce` the animation collapses to a
 * near-instant opacity swap (see the className logic). The
 * horizontal carousel never auto-advances — it is user-driven
 * scroll only — so there is nothing to pause for reduced motion.
 *
 * Fetch policy: the /api/promotions call fires on FIRST expand and
 * the result is cached in component state. Subsequent expands do
 * not refetch — matching the owner directive ("No unnecessary
 * requests are made every time the panel opens"). A visible
 * "Refresh" affordance is intentionally omitted here to keep the
 * strip calm; the view-all page can fetch fresh.
 */
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';

interface Offer {
  productId: string;
  shopUserId: string;
  shopName: string;
  name: string;
  image: string;
  currency: 'GBP' | 'USD' | 'IDR' | 'EUR';
  originalPriceMinor: number;
  discountPct: number;
  promoPriceMinor: number;
  savedMinor: number;
  discountEndsAt: string | null;
  category: string;
}

interface Props {
  /** User's ISO 3166-1 alpha-2 country, used as the default filter. */
  defaultCountry?: string | null;
}

export default function ChatShopDiscovery({ defaultCountry }: Props) {
  const [open, setOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [country, setCountry] = useState<string>(defaultCountry ?? 'any');
  const [productKind, setProductKind] = useState<string>('');
  const [category, setCategory] = useState<string>('');
  const [city, setCity] = useState<string>('');
  const [offers, setOffers] = useState<Offer[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const loadedOnce = useRef(false);

  // Fetch offers lazily on first expand.
  useEffect(() => {
    if (!open || loadedOnce.current) return;
    loadedOnce.current = true;
    (async () => {
      try {
        const r = await fetch('/api/promotions', { credentials: 'include' });
        if (!r.ok) throw new Error(`promotions_${r.status}`);
        const data = (await r.json()) as { offers: Offer[] };
        setOffers(data.offers ?? []);
      } catch {
        setOffers([]);
        setLoadError('Offers are unavailable right now.');
      }
    })();
  }, [open]);

  const panelId = 'chat-shop-discovery-panel';

  return (
    // No wrapping "bar" when collapsed — owner directive: the discovery
    // arrow lives at the very top of the chat container, floating on
    // the chat wallpaper. When expanded, we DO paint a white backdrop
    // across the entire component (chevron row included) so the chat
    // wallpaper never bleeds through the gap above the search field.
    <div className={open ? 'bg-white/90 backdrop-blur-sm' : ''}>
      {/* Collapsed state — chevron only. Centred, small, easy to tap. */}
      <div className="flex justify-center">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-controls={panelId}
          aria-label={open ? 'Hide shop discovery' : 'Show shop discovery'}
          className="group inline-flex items-center justify-center w-10 h-6 rounded-b-xl bg-white/80 hover:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 transition-colors"
        >
          <svg
            width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round"
            className={`text-ink-400 group-hover:text-ink-700 transition-transform duration-200 ${open ? 'rotate-180' : ''} motion-reduce:transition-none`}
          >
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </button>
      </div>

      {/* Expanded panel — grid-rows CSS trick keeps the slide-down
          smooth without a fixed-height magic number. */}
      <div
        id={panelId}
        role="region"
        aria-label="Shop discovery"
        className={`grid transition-[grid-template-rows] duration-200 motion-reduce:duration-0 ${open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}
      >
        <div className="overflow-hidden">
          {/* No backdrop here — the root element already paints a
              single white layer across the chevron row and this
              panel. Keeping it one layer avoids stacked-opacity
              banding where the chevron row meets the search field. */}
          <div className="px-3 pb-3 pt-1 border-b border-ink-100">
            {/* Search row + filter button */}
            <div className="flex items-center gap-2">
              <div className="flex-1 relative">
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search shops and products..."
                  className="w-full rounded-xl border border-ink-100 bg-white pl-9 pr-3 py-2 text-sm outline-none focus:border-brand-500"
                />
                <svg
                  width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                  strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-400 pointer-events-none"
                >
                  <circle cx="11" cy="11" r="7" />
                  <line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
              </div>
              <button
                type="button"
                onClick={() => setFiltersOpen((v) => !v)}
                aria-expanded={filtersOpen}
                aria-label="Filters"
                className={`shrink-0 w-11 h-11 grid place-items-center rounded-xl border transition-colors ${filtersOpen ? 'border-brand-500 bg-brand-500/10 text-brand-600' : 'border-ink-100 bg-white text-ink-700 hover:border-ink-200'}`}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
                </svg>
              </button>
            </div>

            {/* Filter sheet — appears inline, does not push composer. */}
            {filtersOpen && (
              <div className="mt-2 rounded-xl border border-ink-100 bg-white p-2 grid grid-cols-2 gap-2">
                <label className="text-[11px] text-ink-500 flex flex-col gap-0.5">
                  Country
                  <select
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    className="rounded-lg border border-ink-100 px-2 py-1.5 text-xs bg-white"
                  >
                    <option value="any">Any country</option>
                    {defaultCountry && <option value={defaultCountry}>{defaultCountry}</option>}
                  </select>
                </label>
                <label className="text-[11px] text-ink-500 flex flex-col gap-0.5">
                  Product / service
                  <input
                    value={productKind}
                    onChange={(e) => setProductKind(e.target.value)}
                    placeholder="e.g. Chair, Repair"
                    className="rounded-lg border border-ink-100 px-2 py-1.5 text-xs"
                  />
                </label>
                <label className="text-[11px] text-ink-500 flex flex-col gap-0.5">
                  Business category
                  <input
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    placeholder="e.g. Furniture"
                    className="rounded-lg border border-ink-100 px-2 py-1.5 text-xs"
                  />
                </label>
                <label className="text-[11px] text-ink-500 flex flex-col gap-0.5">
                  City / area <span className="text-ink-400">(optional)</span>
                  <input
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="e.g. Manchester"
                    className="rounded-lg border border-ink-100 px-2 py-1.5 text-xs"
                  />
                </label>
              </div>
            )}

            {/* Offers carousel */}
            <div className="mt-3">
              <div className="flex items-baseline justify-between px-0.5">
                {/* h2 (not h3) — PersonalDestination's sr-only h1 is
                    the page heading, so this subsection sits at level
                    two. Being h3 skipped a level and tripped axe's
                    heading-order rule. Visual styling unchanged. */}
                <h2 className="text-xs font-semibold uppercase tracking-wide text-ink-700">
                  Offers from NEX shops
                </h2>
                <Link href="/offers" className="text-[11px] text-brand-500 hover:text-brand-600 font-semibold">
                  View all
                </Link>
              </div>

              {offers === null && (
                <div className="mt-2 flex gap-2 overflow-hidden">
                  {[0, 1, 2, 3, 4].map((i) => (
                    <div key={i} className="shrink-0 w-24 h-24 rounded-lg bg-ink-50 animate-pulse" />
                  ))}
                </div>
              )}

              {offers !== null && offers.length === 0 && (
                <p className="mt-2 text-[11px] text-ink-400 py-3 text-center">
                  No offers yet. Paid NEX shops can place discounted products here.
                </p>
              )}

              {offers && offers.length > 0 && (
                <div
                  className="mt-2 flex gap-2 overflow-x-auto overscroll-x-contain scroll-smooth motion-reduce:scroll-auto pb-1 -mx-3 px-3"
                  role="list"
                  aria-label="Promotional products"
                >
                  {offers.map((o) => (
                    <a
                      key={o.productId}
                      href={`/${encodeURIComponent(o.shopUserId)}?product=${encodeURIComponent(o.productId)}`}
                      role="listitem"
                      className="group shrink-0 w-24 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 rounded-lg"
                      aria-label={`${o.name} — ${o.discountPct}% off`}
                    >
                      <div className="relative w-24 h-24 rounded-lg overflow-hidden bg-ink-100">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={o.image}
                          alt={o.name}
                          loading="lazy"
                          className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200 motion-reduce:transition-none"
                        />
                        <span className="absolute bottom-1 left-1 text-[10px] font-bold text-ink-900 bg-[#d4a84a] rounded-full px-1.5 py-0.5 shadow-sm leading-none">
                          -{o.discountPct}%
                        </span>
                      </div>
                      <div className="mt-1 text-[10px] text-ink-500 truncate text-center">{o.category}</div>
                    </a>
                  ))}
                </div>
              )}

              {loadError && (
                <p className="mt-1 text-[10px] text-ink-400 text-center">{loadError}</p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
