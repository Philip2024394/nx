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

type LocalStatus = 'idle' | 'asking' | 'denied' | 'unavailable';

export default function ExploreNearbyLauncher() {
  const router = useRouter();
  const { location, request } = useUserLocation();
  const [open, setOpen] = useState(false);
  const [localStatus, setLocalStatus] = useState<LocalStatus>('idle');
  const rootRef = useRef<HTMLDivElement | null>(null);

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
      {open && (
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
              localStatus === 'unavailable') && (
              <div className="rounded-xl bg-rose-500/15 p-2 text-[11px] leading-snug text-rose-200 ring-1 ring-inset ring-rose-400/40">
                {localStatus === 'denied'
                  ? 'Location permission denied in your browser. NEX won’t fake a location, so Nearby is off until you allow it.'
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
