'use client';

/**
 * NEX City — "Explore Nearby" launcher button.
 *
 * Sealed 2027-01-02 (owner directive: "when user selects Explore
 * Nearby small location container will pop up and user will need to
 * select set my location button to activate the sellers in seller
 * location. Explore Nearby is up to 25km with nearest sellers
 * showing first").
 *
 * Flow:
 *   1. Button renders as the primary orange pill under the hero.
 *   2. Tapping opens a small card anchored above the button:
 *        ┌────────────────────────────────────────────┐
 *        │  Explore up to 25 km from where you are.   │
 *        │  NEX never invents your location — tap the │
 *        │  button to share it with the browser.      │
 *        │                [ Set my location ]         │
 *        └────────────────────────────────────────────┘
 *   3. "Set my location" requests `navigator.geolocation`. On success
 *      we route to `/nex-city/explore?nearby=1&lat=…&lng=…`. The
 *      Explore page then renders sellers within 25 km of that
 *      coordinate, sorted nearest first.
 *   4. Permission denied or unavailable → the card stays open with an
 *      honest error line + a "Browse districts" fallback link. We
 *      never fabricate a coordinate (§5 doctrine).
 *
 * Outside-click and Escape close the card. The shared
 * `useUserLocation` cache is reused so if another surface already got
 * permission this session we route immediately instead of reprompting.
 */

import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useUserLocation } from './useUserLocation';
import { useCitySearchScanner } from './useCitySearchScanner';

type LocalStatus = 'idle' | 'asking' | 'denied' | 'unavailable' | 'timeout';

export default function ExploreNearbyLauncher() {
  const router = useRouter();
  const { location, request } = useUserLocation();
  const scanning = useCitySearchScanner();
  const [open, setOpen] = useState(false);
  const [localStatus, setLocalStatus] = useState<LocalStatus>('idle');
  const rootRef = useRef<HTMLDivElement | null>(null);

  // When a city-wide product scan starts (visitor hit the orange
  // search button on the home command bar), shut our consent popover
  // so the radar animation has clean real estate to render over the
  // Explore Nearby button.
  useEffect(() => {
    if (scanning && open) setOpen(false);
  }, [scanning, open]);

  // Route onwards the moment the shared hook resolves a coordinate.
  // This handles both (a) the happy path after we just called
  // `request()` and (b) the "already granted this session" case.
  useEffect(() => {
    if (
      localStatus === 'asking' &&
      location.status === 'granted' &&
      location.lat != null &&
      location.lon != null
    ) {
      const qs = new URLSearchParams({
        nearby: '1',
        lat: String(location.lat),
        lng: String(location.lon),
      });
      router.push(`/nex-city/explore?${qs.toString()}`);
    }
    if (localStatus === 'asking') {
      if (location.status === 'denied') setLocalStatus('denied');
      if (location.status === 'unavailable') setLocalStatus('unavailable');
      if (location.status === 'timeout') setLocalStatus('timeout');
    }
  }, [location, localStatus, router]);

  // Outside click + Escape close the popover.
  useEffect(() => {
    if (!open) return;
    function onDown(e: MouseEvent) {
      if (!rootRef.current) return;
      if (!rootRef.current.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const onSetLocation = useCallback(() => {
    setLocalStatus('asking');
    request();
  }, [request]);

  const asking =
    localStatus === 'asking' && location.status === 'requesting';

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="dialog"
        className="group mx-auto flex w-full max-w-[18rem] items-center justify-center gap-2 rounded-full bg-gradient-to-r from-orange-500 to-orange-400 px-5 py-3 text-sm font-semibold text-white shadow-xl ring-1 ring-white/20 transition hover:brightness-110"
      >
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
          <path d="M9 18l-6 3V6l6-3m0 15 6 3m-6-3V3m6 18 6-3V3l-6 3m0 15V6" />
        </svg>
        <span>Explore Nearby</span>
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="h-4 w-4 transition group-hover:translate-x-0.5"
          aria-hidden="true"
        >
          <path d="M5 12h14M13 5l7 7-7 7" />
        </svg>
      </button>
      {/* Scanner overlay — shown for ~3 s after the visitor submits a
          product search from the NEX City home command bar. Rendered
          BEFORE the consent popover so the popover (if open) paints
          over the radar; the effect above also auto-closes the
          popover when a scan starts so the two don't fight for the
          visitor's attention. pointer-events-none so the scanner is
          purely decorative — the underlying button is already
          disabled by submitting state in the command bar, but if a
          second mount ever appears the overlay must not block taps. */}
      {scanning && (
        <div
          role="status"
          aria-live="polite"
          aria-label="Scanning NEX City"
          className="pointer-events-none absolute left-1/2 top-1/2 z-50 -translate-x-1/2 -translate-y-1/2"
        >
          {/* Overlay sized to fully cover the Explore Nearby pill and
              spill beyond it — 208 px square sits comfortably over the
              ~288×44 button and shows the animation is aimed at it. */}
          <div className="relative h-52 w-52">
            {/* Outer ping ring — dark orange, slow (~2.8s). */}
            <span
              className="absolute inset-0 rounded-full bg-orange-700/45 ring-2 ring-orange-600/60"
              style={{
                animation: 'ping 2.8s cubic-bezier(0,0,0.2,1) infinite',
              }}
            />
            {/* Middle ping ring — phased delay so the two waves leave
                the centre on different beats. */}
            <span
              className="absolute inset-6 rounded-full bg-orange-700/55 ring-2 ring-orange-500/60"
              style={{
                animation: 'ping 2.8s cubic-bezier(0,0,0.2,1) infinite',
                animationDelay: '900ms',
              }}
            />
            {/* Core dark-orange disc. */}
            <span className="absolute inset-14 rounded-full bg-gradient-to-br from-orange-700 to-orange-600 shadow-[0_0_48px_rgba(194,65,12,0.85)] ring-2 ring-orange-300/40" />
            {/* Rotating radar sweep — slow steady rotation (~3s). */}
            <span className="absolute inset-14 overflow-hidden rounded-full">
              <span
                className="absolute inset-0"
                style={{
                  animation: 'spin 3s linear infinite',
                  background:
                    'conic-gradient(from 0deg, transparent 0deg, rgba(255,220,180,0.75) 70deg, transparent 110deg)',
                }}
              />
            </span>
            {/* Crosshair dot at centre. */}
            <span className="absolute inset-0 grid place-items-center">
              <span className="h-2.5 w-2.5 rounded-full bg-white shadow-[0_0_10px_rgba(255,255,255,0.95)]" />
            </span>
            <span className="sr-only">Scanning NEX City…</span>
          </div>
        </div>
      )}

      {open && !scanning && (
        <div
          role="dialog"
          aria-label="Explore nearby — share your location"
          className="absolute bottom-full left-1/2 z-40 mb-2 w-[18rem] -translate-x-1/2 rounded-2xl bg-black/90 p-3 text-white shadow-2xl ring-1 ring-inset ring-orange-400/50 backdrop-blur-md"
        >
          <div className="flex items-start gap-2">
            <span
              aria-hidden="true"
              className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-orange-500/20 text-orange-300 ring-1 ring-inset ring-orange-400/40"
            >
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
                <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                <circle cx="12" cy="10" r="3" />
              </svg>
            </span>
            <div className="min-w-0">
              <p className="text-[12.5px] font-semibold leading-tight">
                Share your location
              </p>
              <p className="mt-0.5 text-[11px] leading-snug text-white/70">
                Shows approved sellers within 25 km of you, nearest
                first. NEX never invents a coordinate.
              </p>
            </div>
          </div>
          <div className="mt-3 flex flex-col gap-2">
            <button
              type="button"
              onClick={onSetLocation}
              disabled={asking}
              className="w-full rounded-full bg-gradient-to-r from-orange-500 to-orange-400 px-4 py-2 text-[12.5px] font-semibold text-white shadow-[0_6px_18px_rgba(255,120,30,0.35)] ring-1 ring-white/20 transition hover:brightness-110 disabled:cursor-progress disabled:opacity-70"
            >
              {asking ? 'Locating…' : 'Set my location'}
            </button>
            {(localStatus === 'denied' ||
              localStatus === 'unavailable' ||
              localStatus === 'timeout') && (
              <div className="rounded-xl bg-rose-500/15 p-2 text-[11px] leading-snug text-rose-200 ring-1 ring-inset ring-rose-400/40">
                {localStatus === 'denied'
                  ? 'Location permission denied in your browser. On iPhone/iPad check Settings → Privacy & Security → Location Services → Safari; on Android check the site permission from the browser address-bar lock icon. Then tap Set my location again — NEX won’t fake a location.'
                  : localStatus === 'timeout'
                  ? 'Your device didn’t return a location in time. Try again, or move somewhere with a clearer sky or stronger Wi-Fi signal.'
                  : 'This browser doesn’t support geolocation, so Nearby can’t show distances.'}{' '}
                <Link
                  href="/nex-city/districts"
                  className="font-semibold text-rose-100 underline hover:text-white"
                  onClick={() => setOpen(false)}
                >
                  Browse districts instead
                </Link>
                .
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
