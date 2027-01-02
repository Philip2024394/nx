'use client';

/**
 * Shared client-side "where is the visitor" hook.
 *
 * Caches a single in-flight / resolved `navigator.geolocation` call at
 * module scope so every card on the search results grid reuses the one
 * permission prompt — without threading a context provider through the
 * server/client boundary.
 *
 * Doctrine tie-in (§5 honesty): the hook NEVER falls back to a fake
 * coordinate when the user denies permission or the browser doesn't
 * support geolocation. It returns `status: 'unavailable'` and the UI
 * shows an honest empty-distance affordance.
 */

import { useEffect, useState } from 'react';

export type UserLocationStatus =
  | 'idle'
  | 'requesting'
  | 'granted'
  | 'denied'
  | 'unavailable';

export interface UserLocation {
  status: UserLocationStatus;
  /** Present only when status === 'granted'. */
  lat: number | null;
  lon: number | null;
}

type Listener = (s: UserLocation) => void;

let cached: UserLocation = { status: 'idle', lat: null, lon: null };
const listeners = new Set<Listener>();

function emit() {
  for (const l of listeners) l(cached);
}

function start() {
  if (cached.status !== 'idle') return;
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    cached = { status: 'unavailable', lat: null, lon: null };
    emit();
    return;
  }
  cached = { status: 'requesting', lat: null, lon: null };
  emit();
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      cached = {
        status: 'granted',
        lat: pos.coords.latitude,
        lon: pos.coords.longitude,
      };
      emit();
    },
    () => {
      cached = { status: 'denied', lat: null, lon: null };
      emit();
    },
    { enableHighAccuracy: false, timeout: 10_000, maximumAge: 300_000 },
  );
}

/**
 * React hook that returns the cached user location + re-renders when it
 * changes. Calling `request()` triggers the one-shot geolocation prompt
 * if it hasn't been triggered already.
 */
export function useUserLocation(): {
  location: UserLocation;
  request: () => void;
} {
  const [loc, setLoc] = useState<UserLocation>(cached);
  useEffect(() => {
    const l: Listener = (s) => setLoc(s);
    listeners.add(l);
    // Sync in case something mutated `cached` between render and mount.
    setLoc(cached);
    return () => {
      listeners.delete(l);
    };
  }, []);
  return { location: loc, request: start };
}
