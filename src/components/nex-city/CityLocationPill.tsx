'use client';

/**
 * CityLocationPill — "Your Location" affordance used on the NEX City
 * home page.
 *
 * Doctrine honesty (§5/§6/§11): do NOT fabricate a district name. The
 * reference composition shows "Riverside District" as an illustration —
 * the real pill either:
 *   • reads nothing (before permission), showing "Share location",
 *   • reads raw coordinates (after permission), until Phase 4 lands
 *     real reverse geocoding.
 *
 * Reverse geocoding (OSM Nominatim) is staged for Phase 4 so we can
 * attach a rate-limit discipline + a licence-aware display. Until
 * then, invented district names would violate the doctrine.
 */
import { useState } from 'react';

type PermissionState = 'idle' | 'requesting' | 'shared' | 'denied' | 'unavailable';

export default function CityLocationPill() {
  const [state, setState] = useState<PermissionState>('idle');
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);

  function ask() {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setState('unavailable');
      return;
    }
    setState('requesting');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setState('shared');
      },
      () => {
        setState('denied');
      },
      { enableHighAccuracy: false, maximumAge: 60_000, timeout: 8_000 },
    );
  }

  const label =
    state === 'shared' && coords
      ? `${coords.lat.toFixed(3)}, ${coords.lng.toFixed(3)}`
      : state === 'requesting'
        ? 'Locating…'
        : state === 'denied'
          ? 'Location not shared'
          : state === 'unavailable'
            ? 'Location unavailable'
            : 'Share location';

  const title =
    state === 'shared'
      ? 'Your coordinates (district name coming in Phase 4)'
      : state === 'idle'
        ? 'Tap to share your location'
        : undefined;

  return (
    <button
      type="button"
      onClick={ask}
      disabled={state === 'requesting' || state === 'unavailable'}
      className="pointer-events-auto inline-flex items-center gap-2 rounded-full bg-black/55 px-3 py-1.5 text-[11px] font-medium text-white shadow-lg ring-1 ring-white/20 backdrop-blur-sm transition hover:bg-black/70 disabled:opacity-60"
      aria-label={label}
      title={title}
    >
      <span
        aria-hidden="true"
        className="inline-grid h-5 w-5 place-items-center rounded-full bg-orange-500 text-[10px]"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="h-3 w-3"
        >
          <path d="M12 2c4 0 7 3 7 7 0 5-7 13-7 13S5 14 5 9c0-4 3-7 7-7z" />
          <circle cx="12" cy="9" r="2.5" />
        </svg>
      </span>
      <span className="flex flex-col items-start leading-tight">
        <span className="text-[9px] uppercase tracking-[0.12em] text-white/70">
          Your Location
        </span>
        <span className="text-[11px] font-semibold text-white">{label}</span>
      </span>
    </button>
  );
}
