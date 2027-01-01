'use client';

/**
 * RealMapMode — Leaflet + OSM renderer for `/nex-city/map`.
 *
 * Doctrine §4/§5: pin ONLY verified placements (locationVerified: true
 * with non-null coordinates). NEVER invent coordinates. When the user
 * declines location permission, the map still works — it just doesn't
 * re-centre on them. When there are no verified placements, the map
 * shows an honest "No verified businesses yet" overlay.
 *
 * Leaflet is loaded via the shared Link Page loader (unpkg at runtime,
 * no npm dependency). OSM tile attribution is preserved by the loader.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  loadLeaflet,
  OSM_ATTRIBUTION,
  OSM_TILE_URL,
} from '@/lib/link-page/leaflet-loader';
import type { CityMerchantPlacement } from '@/lib/nex-city/types';

export interface VerifiedMarker {
  placementId: string;
  businessId: string;
  environmentSlug: string;
  lat: number;
  lng: number;
  /** Optional business display name — shown in the marker tooltip. */
  name?: string;
}

export interface RealMapModeProps {
  /** Verified placements — coordinates guaranteed non-null by the
   *  server helper below. */
  markers: VerifiedMarker[];
  /** Inactive fallback centre when we have neither markers nor a user
   *  location. Deliberately generic — NOT a business location. */
  fallbackCentre: [number, number];
  fallbackZoom: number;
}

type LocState = 'idle' | 'requesting' | 'granted' | 'denied' | 'unavailable';

export default function RealMapMode({
  markers,
  fallbackCentre,
  fallbackZoom,
}: RealMapModeProps) {
  const holderRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<ReturnType<typeof createMapHandle> | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [locState, setLocState] = useState<LocState>('idle');

  // Initial centre — mean of verified markers, or fallback.
  const initialCentre = useMemo<[number, number]>(() => {
    if (markers.length === 0) return fallbackCentre;
    const lat =
      markers.reduce((a, m) => a + m.lat, 0) / markers.length;
    const lng =
      markers.reduce((a, m) => a + m.lng, 0) / markers.length;
    return [lat, lng];
  }, [markers, fallbackCentre]);

  useEffect(() => {
    let cancelled = false;
    loadLeaflet().then((L) => {
      if (cancelled) return;
      if (!L || !holderRef.current) {
        setLoadFailed(true);
        return;
      }
      const map = L.map(holderRef.current, {});
      map.setView(initialCentre, markers.length === 0 ? fallbackZoom : 13);
      L.tileLayer(OSM_TILE_URL, {
        attribution: OSM_ATTRIBUTION,
        maxZoom: 19,
      }).addTo(map);
      for (const m of markers) {
        L.marker([m.lat, m.lng], { title: m.name ?? 'Verified business' }).addTo(
          map,
        );
      }
      mapRef.current = createMapHandle(L, map);
    });
    return () => {
      cancelled = true;
      const handle = mapRef.current;
      if (handle) handle.destroy();
      mapRef.current = null;
    };
    // Initial centre is stable across the lifetime of the mount; markers
    // list is stable within a server render. Re-mount to refresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function locateMe() {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocState('unavailable');
      return;
    }
    setLocState('requesting');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocState('granted');
        const handle = mapRef.current;
        if (!handle) return;
        handle.panTo([pos.coords.latitude, pos.coords.longitude], 15);
      },
      () => setLocState('denied'),
      { enableHighAccuracy: false, maximumAge: 60_000, timeout: 8_000 },
    );
  }

  return (
    <div className="relative h-full w-full">
      <div
        ref={holderRef}
        className="absolute inset-0"
        aria-label="NEX City verified-business map"
      />
      {loadFailed && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/60 text-center">
          <div className="max-w-xs rounded-xl bg-white/10 p-4 text-sm text-white ring-1 ring-white/20">
            <p className="font-semibold">Map could not load</p>
            <p className="mt-1 text-white/80">
              Check your network connection and try again.
            </p>
          </div>
        </div>
      )}

      {markers.length === 0 && !loadFailed && (
        <div className="pointer-events-none absolute inset-x-0 top-0 z-[400] flex justify-center px-3 pt-3">
          <div className="pointer-events-auto max-w-sm rounded-2xl bg-black/70 px-4 py-3 text-xs text-white ring-1 ring-white/15 backdrop-blur-sm">
            <p className="font-semibold text-white">
              No verified businesses yet
            </p>
            <p className="mt-0.5 text-white/75">
              NEX HQ is verifying real locations. We refuse to show you
              invented pins.
            </p>
            <div className="mt-2 flex gap-2">
              <Link
                href="/nex-city/explore"
                className="rounded-full bg-orange-400/25 px-3 py-1 text-[11px] font-medium text-orange-100 ring-1 ring-orange-300/40 hover:bg-orange-400/35"
              >
                Explore City
              </Link>
              <Link
                href="/nex-city"
                className="rounded-full bg-white/10 px-3 py-1 text-[11px] font-medium text-white ring-1 ring-white/15 hover:bg-white/20"
              >
                Back
              </Link>
            </div>
          </div>
        </div>
      )}

      {!loadFailed && (
        <div className="pointer-events-none absolute inset-x-0 bottom-3 z-[400] flex justify-center px-3">
          <button
            type="button"
            onClick={locateMe}
            disabled={locState === 'requesting' || locState === 'unavailable'}
            className="pointer-events-auto inline-flex items-center gap-2 rounded-full bg-black/70 px-4 py-2 text-xs font-semibold text-white ring-1 ring-white/20 backdrop-blur-sm transition hover:bg-black/85 disabled:opacity-60"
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
              <circle cx="12" cy="12" r="3" />
              <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
            </svg>
            <span>
              {locState === 'granted'
                ? 'Centred on you'
                : locState === 'requesting'
                  ? 'Locating…'
                  : locState === 'denied'
                    ? 'Location not shared'
                    : locState === 'unavailable'
                      ? 'Location unavailable'
                      : 'Use my location'}
            </span>
          </button>
        </div>
      )}
    </div>
  );
}

/* Small handle wrapper so the cleanup path is tidy. */
function createMapHandle(
  _L: Awaited<ReturnType<typeof loadLeaflet>>,
  map: { setView: (c: [number, number], z: number) => unknown; remove: () => void; invalidateSize: () => void },
) {
  return {
    panTo(centre: [number, number], zoom: number) {
      map.setView(centre, zoom);
    },
    destroy() {
      map.remove();
    },
    invalidate() {
      map.invalidateSize();
    },
  };
}

/* Server helper — narrow a list of placements to map-ready markers. */
export function toVerifiedMarkers(
  placements: CityMerchantPlacement[],
  nameFor: (businessId: string) => string | undefined,
  environmentSlugFor: (environmentId: string) => string | undefined,
): VerifiedMarker[] {
  const out: VerifiedMarker[] = [];
  for (const p of placements) {
    if (!p.locationVerified) continue;
    if (p.realLatitude == null || p.realLongitude == null) continue;
    if (p.approvedBy == null) continue;
    const slug = environmentSlugFor(p.environmentId);
    if (!slug) continue;
    out.push({
      placementId: p.id,
      businessId: p.businessId,
      environmentSlug: slug,
      lat: p.realLatitude,
      lng: p.realLongitude,
      name: nameFor(p.businessId),
    });
  }
  return out;
}
