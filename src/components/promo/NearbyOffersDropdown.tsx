'use client';
/**
 * NearbyOffersDropdown — shared Nearby Offers slider.
 *
 * Mounted beneath the main header of the Chat, Live and Creator
 * surfaces (owner authorisation 2027-01-02, decisions A–E).
 *
 * Geo (owner decision A, sealed 2027-01-02):
 *   Real device geolocation via the shared useUserLocation hook in
 *   `@/components/nex-city/useUserLocation`. When the user hasn't
 *   answered the prompt we show a gentle "Allow location" affordance.
 *   When denied or unavailable, we show the copy decided on by the
 *   owner: "Enable location to discover offers near you". The raw
 *   coordinates are NEVER forwarded to businesses — the only value
 *   that leaves the server with the offer is a derived `distanceKm`.
 *   The outgoing enquiry draft (see OfferDetail + buildOfferEnquiryDraft)
 *   does not include coordinates either.
 *
 * Categories (owner decision B):
 *   The nearby carousel is scoped to food & drink. The server-side
 *   whitelist is in `@/lib/promo/food-and-drink`; the client requests
 *   it by passing `categories=food-and-drink` on /api/promotions.
 *
 * Availability (owner decision C):
 *   Enforced server-side (promo-active, within dates, published,
 *   available for purchase, stock not exhausted). NOT
 *   currently-open — owner ruled out a live open/closed hours gate.
 *
 * Creator vs demo feed (owner decision D):
 *   The Offer-detail send path always targets the real business
 *   identified by the OfferEntry's shopUserId. There is no path from
 *   this component to the demo creator feed. The Creator page hosts
 *   this dropdown as an independent top-of-page surface.
 *
 * Two-stage interaction (owner decision E):
 *   Card tap opens OfferDetail (stage 1). OfferDetail shows a
 *   reviewable draft; only an explicit tap of "Send enquiry" posts
 *   to /api/messages (stage 2).
 *
 * Non-interference (owner condition):
 *   No coupling to sponsorship, creator-hire, or the product catalogue
 *   beyond reading /api/promotions. No new chat engine — the send
 *   reuses the canonical /api/messages endpoint.
 */
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { formatPrice } from '@/lib/plans';
import OfferDetail from '@/components/promo/OfferDetail';
import { useUserLocation } from '@/components/nex-city/useUserLocation';
import { formatKm } from '@/lib/nex-city/distance';
import type { PromoListEntry } from '@/app/api/promotions/route';

type Offer = PromoListEntry;

interface Props {
  /** User's ISO 3166-1 alpha-2 country, displayed in the inline filter. */
  defaultCountry?: string | null;
}

export default function NearbyOffersDropdown({ defaultCountry }: Props) {
  const [open, setOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [country, setCountry] = useState<string>(defaultCountry ?? 'any');
  const [productKind, setProductKind] = useState<string>('');
  const [category, setCategory] = useState<string>('');
  const [city, setCity] = useState<string>('');
  const [offers, setOffers] = useState<Offer[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedOffer, setSelectedOffer] = useState<Offer | null>(null);

  // One-shot flag so we don't refetch on every expand. We DO refetch
  // when the coords transition from null→granted; see the deps below.
  const lastFetchKey = useRef<string | null>(null);

  // Shared geolocation hook. Idle → user hasn't been prompted yet.
  // We trigger the prompt only when the user opens the panel: the
  // chevron should not force a permission prompt as a side effect
  // of loading the page.
  const { location, request: requestLocation } = useUserLocation();

  // When the panel opens for the first time, nudge the geolocation
  // prompt. The hook caches across components so this is a one-time
  // cost per session.
  useEffect(() => {
    if (!open) return;
    if (location.status === 'idle') {
      requestLocation();
    }
  }, [open, location.status, requestLocation]);

  // Fetch offers when open AND we have coords. Memoised on a key so
  // a transient re-render doesn't duplicate the request; a genuine
  // coord change triggers a single fresh fetch.
  useEffect(() => {
    if (!open) return;
    if (location.status !== 'granted') return;
    if (location.lat === null || location.lon === null) return;

    // Round to ~100m so we don't refetch on sub-metre jitter, and so
    // the memo key stays stable while the user pans around on-screen.
    const latKey = location.lat.toFixed(3);
    const lngKey = location.lon.toFixed(3);
    const fetchKey = `${latKey},${lngKey}`;
    if (lastFetchKey.current === fetchKey) return;
    lastFetchKey.current = fetchKey;

    const qs = new URLSearchParams({
      lat: String(location.lat),
      lng: String(location.lon),
      categories: 'food-and-drink',
    });

    (async () => {
      setLoadError(null);
      try {
        const r = await fetch(`/api/promotions?${qs.toString()}`, {
          credentials: 'include',
        });
        if (!r.ok) throw new Error(`promotions_${r.status}`);
        const data = (await r.json()) as { offers: Offer[] };
        setOffers(data.offers ?? []);
      } catch {
        setOffers([]);
        setLoadError('Offers are unavailable right now.');
      }
    })();
  }, [open, location.status, location.lat, location.lon]);

  const panelId = 'nearby-offers-dropdown-panel';

  // Client-side secondary filter: if the user types into the search
  // box we narrow the already-nearby list without another round-trip.
  const visibleOffers = offers
    ? search.trim()
      ? offers.filter((o) => {
          const q = search.trim().toLowerCase();
          return (
            o.name.toLowerCase().includes(q) ||
            o.shopName.toLowerCase().includes(q) ||
            o.category.toLowerCase().includes(q)
          );
        })
      : offers
    : null;

  return (
    <div className={open ? 'bg-white/90 backdrop-blur-sm' : ''}>
      {/* Collapsed state — chevron only. Centred, small, easy to tap. */}
      <div className="flex justify-center">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-controls={panelId}
          aria-label={open ? 'Hide nearby offers' : 'Show nearby offers'}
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

      {/* Expanded panel */}
      <div
        id={panelId}
        role="region"
        aria-label="Nearby offers"
        className={`grid transition-[grid-template-rows] duration-200 motion-reduce:duration-0 ${open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}
      >
        <div className="overflow-hidden">
          <div className="px-3 pb-3 pt-1 border-b border-ink-100">
            {/* Search row + filter button */}
            <div className="flex items-center gap-2">
              <div className="flex-1 relative">
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search nearby offers..."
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
                    placeholder="e.g. Coffee, Pizza"
                    className="rounded-lg border border-ink-100 px-2 py-1.5 text-xs"
                  />
                </label>
                <label className="text-[11px] text-ink-500 flex flex-col gap-0.5">
                  Business category
                  <input
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    placeholder="e.g. Cafe, Bakery"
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
                <h2 className="text-xs font-semibold uppercase tracking-wide text-ink-700">
                  Nearby offers
                </h2>
                <Link href="/offers" className="text-[11px] text-brand-500 hover:text-brand-600 font-semibold">
                  View all
                </Link>
              </div>

              {/* Geo-gated states */}
              {(location.status === 'idle' || location.status === 'requesting') && (
                <div className="mt-2 rounded-lg border border-ink-100 bg-white p-3 text-center">
                  <p className="text-xs text-ink-500">
                    {location.status === 'requesting'
                      ? 'Checking your location…'
                      : 'Allow location to see nearby offers.'}
                  </p>
                  {location.status === 'idle' && (
                    <button
                      type="button"
                      onClick={requestLocation}
                      className="mt-2 inline-flex items-center justify-center px-3 py-1.5 rounded-xl bg-brand-500 text-white text-xs font-semibold hover:bg-brand-600"
                    >
                      Enable location
                    </button>
                  )}
                </div>
              )}

              {(location.status === 'denied' || location.status === 'unavailable') && (
                <div className="mt-2 rounded-lg border border-ink-100 bg-white p-3 text-center">
                  {/* Owner decision A copy — sealed 2027-01-02. */}
                  <p className="text-xs text-ink-500">
                    Enable location to discover offers near you.
                  </p>
                  {location.status === 'denied' && (
                    <p className="mt-1 text-[10px] text-ink-400">
                      Check your browser site settings to grant access, then reopen.
                    </p>
                  )}
                </div>
              )}

              {/* Granted states */}
              {location.status === 'granted' && visibleOffers === null && (
                <div className="mt-2 flex gap-2 overflow-hidden">
                  {[0, 1, 2, 3, 4].map((i) => (
                    <div key={i} className="shrink-0 w-32 h-36 rounded-lg bg-ink-50 animate-pulse" />
                  ))}
                </div>
              )}

              {location.status === 'granted' && visibleOffers !== null && visibleOffers.length === 0 && (
                <p className="mt-2 text-[11px] text-ink-400 py-3 text-center">
                  {offers && offers.length > 0
                    ? 'No offers match that search.'
                    : 'No food or drink offers within 5 km right now.'}
                </p>
              )}

              {location.status === 'granted' && visibleOffers && visibleOffers.length > 0 && (
                <div
                  className="mt-2 flex gap-2 overflow-x-auto overscroll-x-contain scroll-smooth motion-reduce:scroll-auto pb-1 -mx-3 px-3"
                  role="list"
                  aria-label="Promotional products"
                >
                  {visibleOffers.map((o) => (
                    <button
                      key={o.productId}
                      type="button"
                      onClick={() => setSelectedOffer(o)}
                      role="listitem"
                      className="group shrink-0 w-32 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 rounded-lg bg-white border border-ink-100 overflow-hidden"
                      aria-label={`${o.name} at ${o.shopName}, ${o.discountPct}% off. Open offer details.`}
                    >
                      <div className="relative w-full h-24 bg-ink-100">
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
                        {typeof o.distanceKm === 'number' && (
                          <span className="absolute top-1 right-1 text-[10px] font-semibold text-ink-700 bg-white/90 rounded-full px-1.5 py-0.5 shadow-sm leading-none">
                            {formatKm(o.distanceKm)}
                          </span>
                        )}
                      </div>
                      <div className="px-1.5 pt-1 pb-1.5">
                        <div className="text-[10px] text-ink-400 uppercase tracking-wide truncate">{o.category}</div>
                        <div className="text-[11px] font-medium text-ink-700 line-clamp-1">{o.name}</div>
                        <div className="flex items-baseline gap-1 mt-0.5">
                          <span className="text-[11px] font-semibold text-ink-700">
                            {formatPrice(o.promoPriceMinor, o.currency)}
                          </span>
                          <span className="text-[10px] text-ink-400 line-through">
                            {formatPrice(o.originalPriceMinor, o.currency)}
                          </span>
                        </div>
                        <div className="text-[10px] text-ink-400 truncate">{o.shopName}</div>
                      </div>
                    </button>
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

      {/* First-click target: offer detail drawer with review-and-send
          composer. Opens when a card is tapped, closes on backdrop
          tap or Cancel. Send posts to /api/messages and routes to
          /chat/<id>. */}
      <OfferDetail
        offer={selectedOffer}
        onClose={() => setSelectedOffer(null)}
      />
    </div>
  );
}
