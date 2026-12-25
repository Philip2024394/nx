'use client';

/**
 * NEX Live — Sponsor booking return banner + DEMO PREVIEW (owner-sealed
 * 2026-12-24).
 *
 * Shown on `/live` after a sponsor completes the DEMO booking flow and
 * returns here via `router.replace`. Reads four query params written by
 * `BookingFlow.tsx` on the confirmed branch ONLY (i.e. the compound
 * confirmed gate has already fired), so the banner cannot be forged by
 * the composer page or a failed booking:
 *
 *   ?sponsorConfirmed=<campaignId>
 *   ?product=<featuredProductTitle>
 *   ?advertiser=<advertiserId>
 *   ?days=<durationDays>
 *
 * Honest-disclosure contract:
 *   - "DEMO BOOKING CONFIRMED" + "DEMO PREVIEW" labels are mandatory
 *     and copy-locked here. They MUST NOT be worded as "live", "active",
 *     "published" or any real-campaign synonym. The banner also states
 *     that no publication, payment, impressions or payout occurred.
 *   - No metric is rendered — no impressions, no viewers, no projected
 *     reach, nothing performance-adjacent. The preview is a text card
 *     carrying the product title + duration + DEMO PREVIEW pill, period.
 *   - Dismissal is session-scoped via `useState`. When the tab closes
 *     the demo session ends and the URL params are no longer carried in
 *     a fresh navigation, so dismissal is effectively permanent for
 *     that confirmation. Re-firing a new booking produces a new
 *     `sponsorConfirmed` id so the banner reappears for the new id.
 *   - No cross-feed state is written. This component renders purely
 *     from the URL + its own local dismissal state. Other viewers'
 *     feeds are untouched.
 */

import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';

export function SponsorConfirmedBanner() {
  const search = useSearchParams();
  const campaignId = search?.get('sponsorConfirmed') ?? null;
  const product = search?.get('product') ?? '';
  const daysRaw = search?.get('days') ?? '';
  const days = Number.parseInt(daysRaw, 10);

  const [dismissedId, setDismissedId] = useState<string | null>(null);

  // Reset dismissal when the campaign id changes — a brand-new
  // confirmation should re-appear even if the previous one was
  // dismissed earlier in this session.
  useEffect(() => {
    setDismissedId(null);
  }, [campaignId]);

  if (!campaignId) return null;
  if (!Number.isFinite(days) || days <= 0) return null;
  if (dismissedId === campaignId) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="sponsor-confirmed-banner"
      data-campaign-id={campaignId}
      className="pointer-events-auto absolute left-3 right-3 top-14 z-30 overflow-hidden rounded-xl bg-white/95 text-ink-900 shadow-soft"
    >
      <div className="flex items-start gap-3 p-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span
              data-testid="sponsor-confirmed-badge"
              className="rounded-full bg-ink-900 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-white"
            >
              Demo
            </span>
            <h2 className="truncate text-sm font-semibold">
              DEMO BOOKING CONFIRMED
            </h2>
          </div>
          <p
            data-testid="sponsor-confirmed-body"
            className="mt-0.5 truncate text-[11px] text-ink-700"
          >
            {product ? (
              <>
                <span data-testid="sponsor-confirmed-product">{product}</span>
                {' · '}
                <span data-testid="sponsor-confirmed-days">{days} days</span>
              </>
            ) : (
              <span data-testid="sponsor-confirmed-days">{days} days</span>
            )}
          </p>
          <p className="mt-0.5 text-[10px] leading-tight text-ink-400">
            No real publication, payment, impressions or payout.
          </p>
        </div>
        <button
          type="button"
          aria-label="Dismiss confirmation"
          data-testid="sponsor-confirmed-dismiss"
          onClick={() => setDismissedId(campaignId)}
          className="rounded-full p-1 text-ink-400 hover:bg-ink-50 hover:text-ink-900"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden>
            <path
              fill="currentColor"
              d="M6.4 4.98 12 10.59l5.59-5.6L19 6.4 13.4 12l5.6 5.59L17.59 19 12 13.4 6.41 19 5 17.59 10.59 12 5 6.41z"
            />
          </svg>
        </button>
      </div>

      {/* DEMO PREVIEW card — no fabricated metrics. Just the product
          title, duration, and the explicit DEMO PREVIEW label. Scoped
          to the current feed screen (this banner lives inside the /live
          page only) and vanishes on dismissal. */}
      {product ? (
        <div
          data-testid="sponsor-demo-preview"
          className="flex items-center gap-2 border-t border-ink-100 bg-surface-mist px-3 py-2"
        >
          <span
            aria-hidden
            className="h-6 w-8 shrink-0 rounded-md border border-ink-200 bg-white"
          />
          <div className="min-w-0 flex-1">
            <p
              data-testid="sponsor-demo-preview-title"
              className="truncate text-[11px] font-semibold text-ink-900"
            >
              {product}
            </p>
            <p className="truncate text-[9px] uppercase tracking-wide text-ink-400">
              DEMO PREVIEW · not live on any feed · no campaign active
            </p>
          </div>
        </div>
      ) : null}
    </div>
  );
}
