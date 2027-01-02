'use client';

/**
 * DistanceLabel — honest "km away" badge for a NEX City search result.
 *
 * Renders three states:
 *   • coords present + geolocation granted → "X km away"
 *   • coords present + geolocation idle/denied/unavailable → "Share
 *     location" pill that triggers the one-shot prompt on click
 *   • coords absent (unverified placement) → "Location unverified"
 *     — NEVER a fake distance, per §5 doctrine.
 */

import { haversineKm, formatKm } from '@/lib/nex-city/distance';
import { useUserLocation } from './useUserLocation';

export interface DistanceLabelProps {
  /** Placement's realLatitude — null when unverified. */
  lat: number | null;
  /** Placement's realLongitude — null when unverified. */
  lon: number | null;
}

export default function DistanceLabel({ lat, lon }: DistanceLabelProps) {
  const { location, request } = useUserLocation();

  if (lat == null || lon == null) {
    return (
      <span className="text-[10px] font-medium text-white/55">
        Location unverified
      </span>
    );
  }

  if (location.status === 'granted' && location.lat != null && location.lon != null) {
    const km = haversineKm(
      { lat: location.lat, lon: location.lon },
      { lat, lon },
    );
    return (
      <span className="text-[10px] font-semibold text-orange-300">
        {formatKm(km)} away
      </span>
    );
  }

  if (location.status === 'requesting') {
    return (
      <span className="text-[10px] font-medium text-white/55">
        Locating…
      </span>
    );
  }

  if (location.status === 'denied' || location.status === 'unavailable') {
    return (
      <span className="text-[10px] font-medium text-white/55">
        Distance unavailable
      </span>
    );
  }

  // status === 'idle'
  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        request();
      }}
      className="rounded-full bg-orange-500/20 px-2 py-0.5 text-[10px] font-semibold text-orange-200 ring-1 ring-inset ring-orange-400/40 hover:bg-orange-500/30"
    >
      Share location
    </button>
  );
}
