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
  | 'unavailable'
  | 'timeout';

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

async function start() {
  // Retry policy: allow a fresh attempt from any terminal failure
  // state. Previously we bailed whenever cached.status !== 'idle',
  // which locked the session after denial — an iPhone/iPad user who
  // denied, fixed Settings → Privacy & Security → Location Services,
  // and returned to the tab would see nothing happen on re-tap until
  // a full page reload.
  if (cached.status === 'requesting' || cached.status === 'granted') return;

  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    cached = { status: 'unavailable', lat: null, lon: null };
    emit();
    return;
  }

  // Flip to 'requesting' BEFORE the async permissions check. On a
  // retry after denial, the previous terminal state ('denied',
  // 'timeout', 'unavailable') would otherwise linger in the cache
  // while the permissions promise settled, causing the launcher's
  // effect to snap the local status back to the stale terminal
  // label before the real result arrived. Emitting 'requesting'
  // first guarantees a clean transition through the intermediate
  // state for every observer.
  cached = { status: 'requesting', lat: null, lon: null };
  emit();

  // Permissions API pre-check. Not universally supported (Safari
  // added it in 16), so absence is treated as "proceed and ask".
  // When available, a persistent 'denied' state lets us surface the
  // honest error immediately instead of firing getCurrentPosition
  // only to receive a silent PERMISSION_DENIED.
  try {
    if (navigator.permissions?.query) {
      const perm = await navigator.permissions.query({
        name: 'geolocation' as PermissionName,
      });
      if (perm.state === 'denied') {
        cached = { status: 'denied', lat: null, lon: null };
        emit();
        return;
      }
    }
  } catch {
    // Non-fatal — proceed to getCurrentPosition which has its own
    // error handling.
  }

  navigator.geolocation.getCurrentPosition(
    (pos) => {
      cached = {
        status: 'granted',
        lat: pos.coords.latitude,
        lon: pos.coords.longitude,
      };
      emit();
    },
    (err) => {
      // PositionError codes: 1 = PERMISSION_DENIED,
      // 2 = POSITION_UNAVAILABLE, 3 = TIMEOUT. Previously all three
      // collapsed into 'denied' — which mis-labelled slow-GPS timeouts
      // as permission denials. Split the states so the UI can explain
      // each failure honestly.
      if (err.code === 3) {
        cached = { status: 'timeout', lat: null, lon: null };
      } else if (err.code === 2) {
        cached = { status: 'unavailable', lat: null, lon: null };
      } else {
        cached = { status: 'denied', lat: null, lon: null };
      }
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
