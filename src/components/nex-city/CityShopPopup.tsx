'use client';

/**
 * CityShopPopup — NEX City aerial map shop preview (sealed 2027-01-02).
 *
 * Rendered when a visitor taps one of the orange home-hero-style badges
 * on `/nex-city/map`. Contract:
 *   • Shows only data already resolved into the marker. NEVER invents
 *     shopfront, name, rating, distance, or directions.
 *   • Star rating is omitted honestly when the merchant has no rating on
 *     record (doctrine §5/§6/§11 — mirrors `CityMerchantCard`).
 *   • "km away" appears only when the visitor has shared their location
 *     AND the merchant has real-world coordinates — computed via the
 *     haversine formula against `lat` / `lng` on the marker.
 *   • "Directions" opens the real-world Google Maps street directions
 *     for the merchant's verified coordinates — the single place real
 *     geography re-enters this custom city map. Omitted when the
 *     merchant has no verified real coordinates.
 *   • "Enter shop" uses the foot glyph (matching the street-walk
 *     InteractiveStreet affordance) and points at `entranceHref`, which
 *     the marker builder already resolved to the canonical entrance.
 *
 * Presentation is an orange-accented bottom sheet so the visitor keeps
 * the city canvas visible above the popup — lets them tap a different
 * badge without dismissing.
 */
import { useEffect, useMemo, useState } from 'react';
import type { CityMapMarker } from './verified-markers';
import type { ThemedZone } from '@/lib/nex-city/themed-zones';
import { onThemeProducts } from '@/lib/nex-city/themed-integrity';

export interface CityShopPopupProps {
  marker: CityMapMarker;
  /** Visitor's current real-world position when they've shared it.
   *  Null means location isn't available — the km line stays hidden. */
  userPos: { lat: number; lng: number } | null;
  onClose: () => void;
  /** Optional star rating + review count. Omitted honestly when the
   *  parent has no rating data — the UI does not fabricate. */
  rating?: number | null;
  reviewCount?: number | null;
  /** v4 2027-01-02 — when set, the visitor opened this popup through a
   *  themed-street browse. Option A enforcement kicks in: the product
   *  grid filters to on-theme listings only, and a small editorial
   *  ribbon explains the context ("Listed on › Cake Street"). */
  activeZone?: ThemedZone | null;
}

/** Earth mean radius, km. */
const R_KM = 6371;

function haversineKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const la = toRad(a.lat);
  const lb = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.sin(dLng / 2) ** 2 * Math.cos(la) * Math.cos(lb);
  return 2 * R_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

function formatKm(km: number): string {
  if (km < 1) return `${Math.round(km * 1000)} m`;
  if (km < 10) return `${km.toFixed(1)} km`;
  return `${Math.round(km)} km`;
}

/**
 * Format a lowest-price pill. Returns null when we don't have enough to
 * render honestly — an unpriced merchant shows no "from" pill rather
 * than "from 0".
 *
 * The locale heuristic is purposely light: Intl.NumberFormat handles
 * currency symbol + separator for us; we only need the raw major-unit
 * value. Supports minor-unit currencies (GBP, EUR, USD) by dividing by
 * 100; zero-minor currencies (JPY, IDR in some configurations) are
 * handled by Intl itself once the code is passed in.
 */
function formatPriceFrom(
  minor: number | undefined,
  currency: string | undefined,
): string | null {
  if (minor == null || !Number.isFinite(minor) || minor <= 0) return null;
  const code = (currency ?? 'GBP').toUpperCase();
  try {
    const formatter = new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency: code,
      maximumFractionDigits: 0,
    });
    // Divide by 100 for standard two-minor-digit currencies. Intl's own
    // `minimumFractionDigits` for zero-minor currencies will quietly
    // ignore the fractional part we pass — safe on both.
    return `from ${formatter.format(minor / 100)}`;
  } catch {
    // Fallback when the code is unrecognised.
    return `from ${(minor / 100).toFixed(0)} ${code}`;
  }
}

export default function CityShopPopup({
  marker,
  userPos,
  onClose,
  rating = null,
  reviewCount = null,
  activeZone = null,
}: CityShopPopupProps) {
  const [aboutOpen, setAboutOpen] = useState(false);

  // Option A filter — when the visitor entered through a themed-street
  // browse, we surface only on-theme products. Off-theme products stay
  // accessible on the merchant's own shop page; they just don't appear
  // under this street's lens.
  const displayProducts = useMemo(() => {
    if (!activeZone || !marker.topProducts) return marker.topProducts ?? [];
    const onTheme = onThemeProducts(marker, activeZone);
    return onTheme.length > 0 ? onTheme : marker.topProducts;
  }, [activeZone, marker]);
  const isZoneContextFiltered =
    activeZone != null &&
    !!marker.topProducts &&
    displayProducts.length < marker.topProducts.length;

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const distanceCopy =
    userPos && marker.lat != null && marker.lng != null
      ? formatKm(
          haversineKm(userPos, { lat: marker.lat, lng: marker.lng }),
        )
      : null;

  // "from {price}" — lowest published retail price on the merchant's
  // catalogue. Null when the merchant has no priced product; the pill
  // simply doesn't render. Designed to reduce bounce: visitors see the
  // entry-level price before deciding to enter the shop.
  const priceFromCopy = formatPriceFrom(
    marker.priceFromMinor,
    marker.priceFromCurrency,
  );

  const hasRealCoords = marker.lat != null && marker.lng != null;
  const directionsUrl = hasRealCoords
    ? `https://www.google.com/maps/dir/?api=1&destination=${marker.lat},${marker.lng}`
    : null;

  const openStatus = marker.openStatus ?? 'unknown';
  const openChip =
    openStatus === 'open'
      ? { label: 'Open now', tone: 'bg-emerald-500/25 text-emerald-100 ring-emerald-300/40' }
      : openStatus === 'closed'
        ? { label: 'Closed', tone: 'bg-rose-500/25 text-rose-100 ring-rose-300/40' }
        : { label: 'Hours unknown', tone: 'bg-white/10 text-white/75 ring-white/20' };

  return (
    <div
      className="pointer-events-auto absolute inset-x-0 bottom-0 z-40 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      aria-live="polite"
      role="dialog"
      aria-modal="false"
      aria-label={`${marker.name ?? 'Shop'} preview`}
    >
      <div className="mx-auto max-w-[28rem] overflow-hidden rounded-3xl bg-gradient-to-b from-[#1a0f0a]/95 to-[#0a0a0f]/95 text-white shadow-[0_20px_60px_rgba(0,0,0,0.6)] ring-1 ring-orange-400/30 backdrop-blur-xl">
        {/* Shopfront image — NEVER fabricated. Renders a deterministic
            gradient when the marker has no shopFrontUrl. */}
        <div className="relative h-36 w-full overflow-hidden bg-gradient-to-br from-orange-500/30 via-orange-400/10 to-transparent">
          {marker.shopFrontUrl ? (
            <img
              src={marker.shopFrontUrl}
              alt=""
              className="h-full w-full object-cover"
              loading="lazy"
            />
          ) : (
            <div
              aria-hidden="true"
              className="absolute inset-0"
              style={{
                backgroundImage:
                  'radial-gradient(120% 120% at 30% 20%, rgba(255,154,60,0.45) 0%, rgba(255,90,0,0.25) 40%, rgba(17,17,17,0.6) 80%)',
              }}
            />
          )}
          {/* Top strip: category + close. */}
          <div className="absolute inset-x-2 top-2 flex items-start justify-between">
            {marker.categoryLabel ? (
              <span className="rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-white/80 ring-1 ring-white/15">
                {marker.categoryLabel}
              </span>
            ) : <span />}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close shop preview"
              className="grid h-8 w-8 place-items-center rounded-full bg-black/70 text-white/85 ring-1 ring-white/15 hover:bg-black/90"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-4 w-4"
              >
                <path d="M6 6l12 12" />
                <path d="M18 6L6 18" />
              </svg>
            </button>
          </div>
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/85 to-transparent" />
        </div>

        {/* Name + chips. */}
        <div className="px-4 pt-3">
          <div className="flex items-start gap-2">
            <h2 className="min-w-0 flex-1 text-[17px] font-semibold leading-tight text-white drop-shadow">
              {marker.name ?? 'Unnamed shop'}
            </h2>
            {distanceCopy ? (
              <span className="shrink-0 rounded-full bg-orange-500/25 px-2 py-0.5 text-[11px] font-semibold text-orange-100 ring-1 ring-orange-300/40">
                {distanceCopy}
              </span>
            ) : null}
          </div>

          {/* Star rating row — rendered only when the parent passed real
              numbers. Mirrors the CityMerchantCard honesty rule. */}
          {rating != null && reviewCount != null ? (
            <div className="mt-1 flex items-center gap-1 text-[12px] text-white/85">
              <StarRow value={rating} />
              <span>
                {rating.toFixed(1)}{' '}
                <span className="text-white/60">({reviewCount})</span>
              </span>
            </div>
          ) : null}

          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {priceFromCopy ? (
              <span className="rounded-full bg-amber-400/20 px-2 py-0.5 text-[10px] font-semibold text-amber-100 ring-1 ring-amber-300/30">
                {priceFromCopy}
              </span>
            ) : null}
            <span
              className={
                'rounded-full px-2 py-0.5 text-[10px] font-medium ring-1 ' +
                openChip.tone
              }
            >
              {openChip.label}
            </span>
            {(marker.channels ?? []).map((c) => (
              <span
                key={c}
                className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-medium text-white/80 ring-1 ring-white/15"
              >
                {channelLabel(c)}
              </span>
            ))}
          </div>
        </div>

        {/* About slider — expandable tagline. Only renders when the
            merchant has a tagline; no fabricated copy. */}
        {marker.tagline ? (
          <div className="px-4 pt-3">
            <button
              type="button"
              onClick={() => setAboutOpen((v) => !v)}
              aria-expanded={aboutOpen}
              aria-controls="city-shop-about"
              className="flex w-full items-center justify-between rounded-xl bg-white/5 px-3 py-2 text-left text-[12px] font-semibold text-white/85 ring-1 ring-white/10 hover:bg-white/10"
            >
              <span>About this shop</span>
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                className={
                  'h-4 w-4 transition-transform ' +
                  (aboutOpen ? 'rotate-180' : '')
                }
                aria-hidden="true"
              >
                <path d="M6 9l6 6 6-6" />
              </svg>
            </button>
            <div
              id="city-shop-about"
              className={
                'overflow-hidden text-[12px] leading-snug text-white/80 transition-[max-height] duration-300 ' +
                (aboutOpen ? 'max-h-40' : 'max-h-0')
              }
            >
              <p className="px-3 pt-2">{marker.tagline}</p>
            </div>
          </div>
        ) : null}

        {/* Themed-street context ribbon — shown only when the popup
            opened through a zone browse. Uses the italic serif "›"
            prefix so visitors see the street is NEX's discovery name,
            not a real street rename. */}
        {activeZone ? (
          <div className="mx-4 mt-3 flex items-center justify-between gap-2 rounded-xl bg-orange-500/10 px-3 py-1.5 text-[10px] ring-1 ring-orange-300/30">
            <span className="text-orange-100/85">
              Listed on{' '}
              <em
                style={{ fontFamily: 'Georgia, \'Times New Roman\', serif' }}
                className="not-italic font-semibold text-orange-200"
              >
                › {activeZone.name}
              </em>
            </span>
            {isZoneContextFiltered ? (
              <span className="shrink-0 text-[9px] text-orange-100/60">
                on-theme only
              </span>
            ) : null}
          </div>
        ) : null}

        {/* Product preview — up to 3 thumbs, honest when absent. */}
        {displayProducts.length > 0 ? (
          <ul className="grid grid-cols-3 gap-2 px-4 pt-3" aria-label="Featured products">
            {displayProducts.slice(0, 3).map((p) => (
              <li
                key={p.id}
                className="overflow-hidden rounded-xl bg-white/5 ring-1 ring-white/10"
              >
                <div className="aspect-square w-full bg-black/50">
                  {p.imageUrl ? (
                    <img
                      src={p.imageUrl}
                      alt=""
                      className="h-full w-full object-cover"
                      loading="lazy"
                    />
                  ) : (
                    <div
                      aria-hidden="true"
                      className="h-full w-full"
                      style={{
                        backgroundImage:
                          'radial-gradient(70% 70% at 50% 40%, rgba(255,154,60,0.35) 0%, rgba(17,17,17,0.85) 80%)',
                      }}
                    />
                  )}
                </div>
                <div className="p-1.5">
                  <p className="truncate text-[10px] font-medium text-white/90">
                    {p.name}
                  </p>
                  <p className="truncate text-[9px] text-white/60">
                    {p.priceCopy}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        ) : null}

        {/* CTA row — Enter Shop (foot) + Directions (external Google Maps). */}
        <div className="flex items-stretch gap-2 p-3">
          <a
            href={marker.entranceHref ?? `/nex-city/shop/${marker.businessId}`}
            className="group relative flex flex-1 items-center justify-center gap-2 overflow-hidden rounded-2xl px-4 py-2.5 text-[13px] font-semibold text-white shadow-[0_10px_24px_rgba(255,120,30,0.45)] ring-1 ring-orange-200/40 transition hover:brightness-110"
            style={{
              backgroundImage:
                'linear-gradient(135deg, #ff9a3c 0%, #ff5a00 100%)',
            }}
            aria-label={`Enter ${marker.name ?? 'shop'}`}
          >
            <FootIcon />
            Enter shop
          </a>
          {directionsUrl ? (
            <a
              href={directionsUrl}
              target="_blank"
              rel="noreferrer noopener"
              className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-white/10 px-3 py-2.5 text-[12px] font-semibold text-white/90 ring-1 ring-white/15 transition hover:bg-white/15"
              aria-label="Open Google Maps directions"
            >
              <CompassIcon />
              Directions
            </a>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function channelLabel(c: 'retail' | 'wholesale' | 'source'): string {
  if (c === 'retail') return 'Retail';
  if (c === 'wholesale') return 'Wholesale';
  return 'Drop-shipping';
}

function StarRow({ value }: { value: number }) {
  // Five stars, filled proportionally to the value (clamped 0..5).
  const clamped = Math.max(0, Math.min(5, value));
  return (
    <span aria-hidden="true" className="inline-flex items-center gap-[1px]">
      {[0, 1, 2, 3, 4].map((i) => {
        const fill = Math.max(0, Math.min(1, clamped - i));
        return (
          <svg
            key={i}
            viewBox="0 0 20 20"
            className="h-3.5 w-3.5"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id={`star-${i}`}>
                <stop offset={`${fill * 100}%`} stopColor="#fbbf24" />
                <stop offset={`${fill * 100}%`} stopColor="rgba(255,255,255,0.25)" />
              </linearGradient>
            </defs>
            <path
              d="M10 1.5l2.6 5.5 6 .9-4.3 4.3 1 6-5.3-2.9-5.3 2.9 1-6L1.4 7.9l6-.9z"
              fill={`url(#star-${i})`}
              stroke="#fbbf24"
              strokeWidth="0.6"
            />
          </svg>
        );
      })}
    </span>
  );
}

function FootIcon() {
  // The same foot glyph the InteractiveStreet ENTER SHOP button uses.
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className="h-4 w-4"
      aria-hidden="true"
    >
      <path d="M8 3c1.6 0 2.8 1.2 2.8 3.2s-1.2 3.6-2.8 3.6S5.2 8.2 5.2 6.2 6.4 3 8 3zm7 2.2c1.1 0 2 .9 2 2.2s-.9 2.4-2 2.4-2-1.1-2-2.4.9-2.2 2-2.2zm4 4.4c.9 0 1.6.8 1.6 1.8s-.7 2-1.6 2-1.6-1-1.6-2 .7-1.8 1.6-1.8zM3.5 11.4c.9 0 1.6.8 1.6 1.8s-.7 2-1.6 2S1.9 14.2 1.9 13.2s.7-1.8 1.6-1.8zM9.4 11c3.3 0 6 1.9 6 5.2 0 2.5-1.6 4.3-4.2 4.3-1.6 0-2.8-.6-3.7-1.5-.9-.9-1.6-1.5-2.8-1.5-1.3 0-2.3-1-2.3-2.3 0-2.6 3.5-4.2 7-4.2z" />
    </svg>
  );
}

function CompassIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M15.5 8.5l-2 5.5-5.5 2 2-5.5z" />
    </svg>
  );
}
