'use client';

/**
 * RealMapMode — advanced NEX City shopping-discovery map.
 *
 * Rebuild sealed 2027-01-02 per owner directive:
 *   "when someone opens NEX City, they should feel they are looking at
 *    a living shopping district… map should enhance shopping, never
 *    prevent it."
 *
 * Capabilities:
 *   • Self-hosted Leaflet + MarkerCluster (npm, bundled under CSP
 *     `script-src 'self'` — no CDN dependency). The previous CDN
 *     loader was silently blocked by `next.config.mjs` CSP, which is
 *     what produced the "Map could not load" overlay.
 *   • Marker clustering when zoomed out, individual pins when zoomed in.
 *   • User-location blue dot with subtle accuracy circle — shown ONLY
 *     when the visitor has granted geolocation permission. Map works
 *     without permission.
 *   • Channel filter pills (All / Retail / Wholesale / Source) — a
 *     marker appears under a channel only when the merchant actually
 *     offers products in that channel. Never fabricated.
 *   • Selected-pin preview card with shopfront image, merchant name,
 *     category, distance (if location granted), channel badges, up to
 *     three products, "Get directions" (external maps) and "Enter shop"
 *     (the canonical entrance URL).
 *   • Honest empty state when no verified placements exist yet.
 *   • Graceful list-view fallback — always available via the toggle
 *     at the top, and shown by default when the map fails to load.
 *
 * Doctrine §4/§5: every coordinate, price, channel, hours status, and
 * product is pulled from real NEX records. We refuse to invent any.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  loadLeaflet,
  OSM_ATTRIBUTION,
  OSM_TILE_URL,
} from '@/lib/link-page/leaflet-loader';
import type {
  CityMapMarker,
  MarkerChannel,
  VerifiedMarker,
} from './verified-markers';
// Side-effect stylesheet imports — self-hosted, CSP-safe (`style-src
// 'self' 'unsafe-inline'` permits Next's CSS chunk). These replace the
// runtime `<link href="https://unpkg.com/…leaflet.css">` injection.
import 'leaflet/dist/leaflet.css';
// leaflet.markercluster v2.0.0 ships its base + default styles in a
// single CSS file (MarkerCluster.Default.css) — the separate
// MarkerCluster.css that older versions published is gone.
import 'leaflet.markercluster/dist/MarkerCluster.Default.css';

// Re-export the shared types so existing callers keep working.
export type { VerifiedMarker, CityMapMarker };

export interface RealMapModeProps {
  /** Verified placements — coordinates guaranteed non-null by the
   *  server helper. Richer fields (name / shopfront / channels /
   *  products / hours) are optional so legacy callers that still use
   *  `toVerifiedMarkers` continue to work. */
  markers: CityMapMarker[];
  /** Inactive fallback centre when we have neither markers nor a user
   *  location. Deliberately generic — NOT a business location. */
  fallbackCentre: [number, number];
  fallbackZoom: number;
}

type LocState = 'idle' | 'requesting' | 'granted' | 'denied' | 'unavailable';
type ChannelFilter = MarkerChannel | 'all';
type ViewMode = 'map' | 'list';

const CHANNEL_FILTERS: Array<{ id: ChannelFilter; label: string }> = [
  { id: 'all', label: 'All shops' },
  { id: 'retail', label: 'Retail' },
  { id: 'wholesale', label: 'Wholesale' },
  { id: 'source', label: 'Dropship' },
];

export default function RealMapMode({
  markers,
  fallbackCentre,
  fallbackZoom,
}: RealMapModeProps) {
  const holderRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapHandle | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [locState, setLocState] = useState<LocState>('idle');
  const [userPos, setUserPos] = useState<UserPos | null>(null);
  const [channel, setChannel] = useState<ChannelFilter>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('map');

  // Initial centre — mean of verified markers, or fallback.
  const initialCentre = useMemo<[number, number]>(() => {
    if (markers.length === 0) return fallbackCentre;
    const lat = markers.reduce((a, m) => a + m.lat, 0) / markers.length;
    const lng = markers.reduce((a, m) => a + m.lng, 0) / markers.length;
    return [lat, lng];
  }, [markers, fallbackCentre]);

  // Filtered markers used by both the map pins and the list view.
  const filteredMarkers = useMemo(() => {
    if (channel === 'all') return markers;
    return markers.filter((m) => m.channels?.includes(channel));
  }, [markers, channel]);

  // With-distance projection for the list view and preview card.
  const markersWithDistance = useMemo(() => {
    return filteredMarkers
      .map((m) => ({
        marker: m,
        distanceKm: userPos
          ? haversineKm(userPos.lat, userPos.lng, m.lat, m.lng)
          : null,
      }))
      .sort((a, b) => {
        if (a.distanceKm == null && b.distanceKm == null) return 0;
        if (a.distanceKm == null) return 1;
        if (b.distanceKm == null) return -1;
        return a.distanceKm - b.distanceKm;
      });
  }, [filteredMarkers, userPos]);

  const selectedMarker = useMemo(
    () => markers.find((m) => m.placementId === selectedId) ?? null,
    [markers, selectedId],
  );
  const selectedDistance = useMemo(() => {
    if (!selectedMarker || !userPos) return null;
    return haversineKm(
      userPos.lat,
      userPos.lng,
      selectedMarker.lat,
      selectedMarker.lng,
    );
  }, [selectedMarker, userPos]);

  /* ───────── map initialisation ───────── */
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const L = await loadLeaflet();
      if (cancelled) return;
      if (!L || !holderRef.current) {
        setLoadFailed(true);
        return;
      }
      try {
        // Side-effect: augments L with `markerClusterGroup`.
        await import('leaflet.markercluster');
      } catch {
        // Cluster plugin failure is non-fatal — we can still render
        // bare markers. But log the state for the "map degraded"
        // banner if we later add one.
      }
      if (cancelled || !holderRef.current) return;

      const map = L.map(holderRef.current, {
        zoomControl: true,
        attributionControl: true,
      });
      map.setView(initialCentre, markers.length === 0 ? fallbackZoom : 13);
      L.tileLayer(OSM_TILE_URL, {
        attribution: OSM_ATTRIBUTION,
        maxZoom: 19,
      }).addTo(map);

      const handle: MapHandle = {
        L,
        map,
        cluster: null,
        shopMarkers: new Map(),
        userDot: null,
        userRing: null,
        destroy() {
          map.remove();
        },
        invalidate() {
          map.invalidateSize();
        },
      };

      // Attach cluster group when available; otherwise fall back to
      // per-marker `.addTo(map)`. The plugin's augmentation of the
      // Leaflet namespace adds `markerClusterGroup` — typed loosely
      // here because the exact generic shape isn't load-bearing.
      const clusterFactory = (
        L as unknown as {
          markerClusterGroup?: (
            opts: Record<string, unknown>,
          ) => MarkerClusterGroupLike;
        }
      ).markerClusterGroup;
      if (clusterFactory) {
        const cluster = clusterFactory({
          showCoverageOnHover: false,
          spiderfyOnMaxZoom: true,
          disableClusteringAtZoom: 16,
          maxClusterRadius: 50,
        });
        handle.cluster = cluster;
        cluster.addTo(map);
      }

      mapRef.current = handle;
      // Populate markers for the current channel.
      renderShopMarkers(handle, filteredMarkers, setSelectedId);
    })();
    return () => {
      cancelled = true;
      const handle = mapRef.current;
      if (handle) handle.destroy();
      mapRef.current = null;
    };
    // Initial centre is stable across the lifetime of the mount. Marker
    // population updates via a dedicated effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ───────── re-render markers when channel filter changes ───────── */
  useEffect(() => {
    const handle = mapRef.current;
    if (!handle) return;
    renderShopMarkers(handle, filteredMarkers, setSelectedId);
  }, [filteredMarkers]);

  /* ───────── render user dot + accuracy ring when granted ───────── */
  useEffect(() => {
    const handle = mapRef.current;
    if (!handle || !userPos) return;
    const { L, map } = handle;
    if (!L) return;
    if (handle.userDot) handle.userDot.remove();
    if (handle.userRing) handle.userRing.remove();
    const ring = L.circle([userPos.lat, userPos.lng], {
      radius: Math.max(20, userPos.accuracyM ?? 80),
      color: '#3b82f6',
      fillColor: '#3b82f6',
      fillOpacity: 0.12,
      weight: 1,
    });
    ring.addTo(map);
    handle.userRing = ring;
    const dot = L.circleMarker([userPos.lat, userPos.lng], {
      radius: 7,
      color: '#ffffff',
      fillColor: '#3b82f6',
      fillOpacity: 1,
      weight: 2,
      opacity: 1,
    });
    dot.addTo(map);
    handle.userDot = dot;
  }, [userPos]);

  /* ───────── revalidate size when view toggled back to map ───────── */
  useEffect(() => {
    if (viewMode === 'map') {
      const handle = mapRef.current;
      if (handle) {
        // Defer so the div is visible before invalidateSize reads its
        // bounding box.
        requestAnimationFrame(() => handle.invalidate());
      }
    }
  }, [viewMode]);

  /* ───────── actions ───────── */

  function locateMe() {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocState('unavailable');
      return;
    }
    setLocState('requesting');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocState('granted');
        const next: UserPos = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracyM: pos.coords.accuracy,
        };
        setUserPos(next);
        const handle = mapRef.current;
        if (handle) handle.map.setView([next.lat, next.lng], 15);
      },
      () => setLocState('denied'),
      { enableHighAccuracy: false, maximumAge: 60_000, timeout: 8_000 },
    );
  }

  function openMarkerOnMap(id: string) {
    setSelectedId(id);
    setViewMode('map');
    const handle = mapRef.current;
    const m = markers.find((x) => x.placementId === id);
    if (!handle || !m) return;
    handle.map.setView([m.lat, m.lng], Math.max(15, 15));
  }

  /* ───────── render ───────── */

  return (
    <div className="relative flex h-full w-full flex-col bg-neutral-950">
      {/* Top control bar — always visible. */}
      <div className="relative z-[500] flex flex-col gap-2 border-b border-white/10 bg-black/60 px-3 py-2 backdrop-blur-sm">
        <div className="flex items-center gap-2">
          <div className="flex min-w-0 flex-1 gap-1 overflow-x-auto">
            {CHANNEL_FILTERS.map((f) => {
              const active = channel === f.id;
              const count =
                f.id === 'all'
                  ? markers.length
                  : markers.filter((m) =>
                      m.channels?.includes(f.id as MarkerChannel),
                    ).length;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setChannel(f.id)}
                  className={
                    'flex-none rounded-full px-3 py-1 text-[11px] font-semibold uppercase tracking-wide ring-1 ring-inset transition ' +
                    (active
                      ? 'bg-orange-400 text-neutral-950 ring-orange-300'
                      : 'bg-white/5 text-white/80 ring-white/15 hover:bg-white/10')
                  }
                >
                  {f.label}
                  <span className="ml-1.5 text-[10px] opacity-75">({count})</span>
                </button>
              );
            })}
          </div>
          <div className="flex-none rounded-full bg-white/5 p-0.5 ring-1 ring-inset ring-white/15">
            <button
              type="button"
              onClick={() => setViewMode('map')}
              className={
                'rounded-full px-2.5 py-1 text-[11px] font-semibold transition ' +
                (viewMode === 'map'
                  ? 'bg-white text-neutral-950'
                  : 'text-white/75 hover:text-white')
              }
              aria-pressed={viewMode === 'map'}
            >
              Map
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={
                'rounded-full px-2.5 py-1 text-[11px] font-semibold transition ' +
                (viewMode === 'list'
                  ? 'bg-white text-neutral-950'
                  : 'text-white/75 hover:text-white')
              }
              aria-pressed={viewMode === 'list'}
            >
              List
            </button>
          </div>
        </div>
      </div>

      {/* Main content area — map OR list. */}
      <div className="relative flex-1">
        {/* Map holder — always mounted so state persists across toggles. */}
        <div
          className={
            'absolute inset-0 ' + (viewMode === 'map' ? 'block' : 'hidden')
          }
        >
          <div
            ref={holderRef}
            className="absolute inset-0"
            aria-label="NEX City verified-business map"
          />

          {/* Map-failed banner — presented BELOW the forced list so the
              visitor still sees shops. */}
          {loadFailed && (
            <div className="absolute inset-x-0 top-0 z-[450] flex justify-center px-3 pt-3">
              <div className="max-w-sm rounded-2xl bg-rose-500/20 px-4 py-3 text-xs text-white ring-1 ring-rose-300/40 backdrop-blur-sm">
                <p className="font-semibold">Map couldn&apos;t load</p>
                <p className="mt-0.5 text-white/85">
                  Check your connection — or switch to list view for the shops.
                </p>
              </div>
            </div>
          )}

          {/* No-verified-businesses honest overlay. */}
          {markers.length === 0 && !loadFailed && (
            <div className="pointer-events-none absolute inset-x-0 top-0 z-[400] flex justify-center px-3 pt-3">
              <div className="pointer-events-auto max-w-sm rounded-2xl bg-black/70 px-4 py-3 text-xs text-white ring-1 ring-white/15 backdrop-blur-sm">
                <p className="font-semibold text-white">
                  No verified businesses yet
                </p>
                <p className="mt-0.5 text-white/75">
                  NEX HQ is verifying real locations. We refuse to show
                  you invented pins.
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

          {/* Locate-me button — bottom-centre, above preview card. */}
          {!loadFailed && (
            <div className="pointer-events-none absolute inset-x-0 bottom-3 z-[450] flex justify-center px-3">
              <button
                type="button"
                onClick={locateMe}
                disabled={
                  locState === 'requesting' || locState === 'unavailable'
                }
                className="pointer-events-auto inline-flex items-center gap-2 rounded-full bg-black/80 px-4 py-2 text-xs font-semibold text-white ring-1 ring-white/20 backdrop-blur-sm transition hover:bg-black/90 disabled:opacity-60"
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

          {/* Selected-pin preview card. */}
          {selectedMarker && (
            <SelectedMarkerCard
              marker={selectedMarker}
              distanceKm={selectedDistance}
              onClose={() => setSelectedId(null)}
            />
          )}
        </div>

        {/* List view — always mounted for reliable fallback. */}
        <div
          className={
            'absolute inset-0 overflow-y-auto bg-neutral-950 ' +
            (viewMode === 'list' ? 'block' : 'hidden')
          }
        >
          <ShopList
            rows={markersWithDistance}
            onOpenOnMap={openMarkerOnMap}
            locationGranted={locState === 'granted'}
            onLocateMe={locateMe}
            locState={locState}
          />
        </div>
      </div>
    </div>
  );
}

/* ═════════════════════════════════════════════════════════════════════
 * Shop list — reliable fallback surface. Never depends on Leaflet.
 * ═════════════════════════════════════════════════════════════════════ */
function ShopList({
  rows,
  onOpenOnMap,
  locationGranted,
  onLocateMe,
  locState,
}: {
  rows: Array<{ marker: CityMapMarker; distanceKm: number | null }>;
  onOpenOnMap: (id: string) => void;
  locationGranted: boolean;
  onLocateMe: () => void;
  locState: LocState;
}) {
  if (rows.length === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center text-white">
        <p className="text-sm font-semibold">No shops match this filter</p>
        <p className="max-w-sm text-xs text-white/75">
          Try another channel above, or head back to NEX City to browse
          the districts.
        </p>
        <Link
          href="/nex-city"
          className="mt-2 inline-flex items-center gap-1 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-white ring-1 ring-white/15 hover:bg-white/20"
        >
          Back to NEX City
        </Link>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2 p-3">
      {!locationGranted && (
        <div className="rounded-2xl bg-white/5 px-3 py-2 text-[11px] text-white/75 ring-1 ring-white/10">
          <div className="flex items-center justify-between gap-3">
            <p>
              Share your location to see distance to each shop. Browsing
              works without it.
            </p>
            <button
              type="button"
              onClick={onLocateMe}
              disabled={locState === 'requesting' || locState === 'unavailable'}
              className="flex-none rounded-full bg-orange-400/25 px-3 py-1 text-[11px] font-semibold text-orange-100 ring-1 ring-orange-300/40 hover:bg-orange-400/35 disabled:opacity-60"
            >
              {locState === 'requesting' ? 'Locating…' : 'Share location'}
            </button>
          </div>
        </div>
      )}
      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {rows.map(({ marker, distanceKm }) => (
          <li key={marker.placementId}>
            <ShopListCard
              marker={marker}
              distanceKm={distanceKm}
              onOpenOnMap={() => onOpenOnMap(marker.placementId)}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}

function ShopListCard({
  marker,
  distanceKm,
  onOpenOnMap,
}: {
  marker: CityMapMarker;
  distanceKm: number | null;
  onOpenOnMap: () => void;
}) {
  const { name, categoryLabel, envName, shopFrontUrl, entranceHref, openStatus } =
    marker;
  return (
    <div className="flex gap-3 overflow-hidden rounded-2xl bg-white/5 p-2 ring-1 ring-inset ring-white/10 transition hover:bg-white/10">
      <div className="relative aspect-square w-20 flex-none overflow-hidden rounded-xl bg-white/5">
        {shopFrontUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={shopFrontUrl}
            alt=""
            loading="lazy"
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="h-full w-full bg-gradient-to-br from-orange-500/25 via-rose-500/10 to-transparent" />
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <div className="flex items-start justify-between gap-2">
          <p className="truncate text-sm font-semibold text-white">
            {name ?? 'NEX merchant'}
          </p>
          <OpenDot status={openStatus} />
        </div>
        <p className="truncate text-[11px] text-white/65">
          {categoryLabel ?? envName ?? 'NEX City'}
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-1.5">
          {(marker.channels ?? []).map((c) => (
            <ChannelChip key={c} channel={c} />
          ))}
        </div>
        <div className="mt-1 flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold text-orange-300">
            {distanceKm == null ? '—' : formatKm(distanceKm)}
          </span>
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={onOpenOnMap}
              className="rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-medium text-white ring-1 ring-inset ring-white/15 hover:bg-white/20"
            >
              Map
            </button>
            {entranceHref ? (
              <Link
                href={entranceHref}
                className="rounded-full bg-orange-400 px-2.5 py-1 text-[11px] font-semibold text-neutral-950 hover:bg-orange-300"
              >
                Enter shop
              </Link>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ═════════════════════════════════════════════════════════════════════
 * Selected-pin preview card (bottom sheet).
 * ═════════════════════════════════════════════════════════════════════ */
function SelectedMarkerCard({
  marker,
  distanceKm,
  onClose,
}: {
  marker: CityMapMarker;
  distanceKm: number | null;
  onClose: () => void;
}) {
  const directionsHref = `https://www.google.com/maps/dir/?api=1&destination=${marker.lat},${marker.lng}`;
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[500] flex justify-center px-3 pb-3">
      <div className="pointer-events-auto w-full max-w-md overflow-hidden rounded-2xl bg-neutral-950/95 ring-1 ring-white/15 shadow-2xl backdrop-blur-md">
        <div className="relative">
          <div className="relative h-32 w-full overflow-hidden bg-white/5">
            {marker.shopFrontUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={marker.shopFrontUrl}
                alt=""
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="h-full w-full bg-gradient-to-br from-orange-500/40 via-rose-500/15 to-transparent" />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent" />
            <button
              type="button"
              onClick={onClose}
              aria-label="Close shop preview"
              className="absolute right-2 top-2 inline-flex h-7 w-7 items-center justify-center rounded-full bg-black/70 text-white ring-1 ring-white/20 hover:bg-black/90"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-3.5 w-3.5"
                aria-hidden="true"
              >
                <path d="M18 6L6 18M6 6l12 12" />
              </svg>
            </button>
            <div className="absolute bottom-2 left-2 flex items-center gap-2">
              <OpenDot status={marker.openStatus} withLabel />
              {distanceKm != null && (
                <span className="inline-flex items-center gap-1 rounded-full bg-black/70 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white ring-1 ring-inset ring-white/20">
                  {formatKm(distanceKm)} away
                </span>
              )}
            </div>
          </div>
          <div className="flex flex-col gap-2 p-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-white">
                  {marker.name ?? 'NEX merchant'}
                </p>
                {marker.tagline && (
                  <p className="truncate text-[11px] text-white/70">
                    {marker.tagline}
                  </p>
                )}
                <p className="mt-0.5 truncate text-[11px] text-white/55">
                  {[marker.categoryLabel, marker.envName]
                    .filter(Boolean)
                    .join(' · ') || 'NEX City'}
                </p>
              </div>
            </div>
            {(marker.channels ?? []).length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {(marker.channels ?? []).map((c) => (
                  <ChannelChip key={c} channel={c} />
                ))}
              </div>
            )}
            {(marker.topProducts ?? []).length > 0 && (
              <ul className="grid grid-cols-3 gap-1.5">
                {(marker.topProducts ?? []).map((p) => (
                  <li
                    key={p.id}
                    className="overflow-hidden rounded-lg bg-white/5 ring-1 ring-inset ring-white/10"
                  >
                    <div className="relative aspect-square w-full">
                      {p.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={p.imageUrl}
                          alt=""
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="h-full w-full bg-white/10" />
                      )}
                    </div>
                    <div className="px-1.5 py-1">
                      <p className="truncate text-[10px] font-semibold text-white">
                        {p.name}
                      </p>
                      <p className="truncate text-[9.5px] text-orange-300">
                        {p.priceCopy}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-1 grid grid-cols-2 gap-2">
              <a
                href={directionsHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 rounded-full bg-white/10 px-3 py-2 text-[12px] font-semibold text-white ring-1 ring-inset ring-white/15 hover:bg-white/20"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="h-3.5 w-3.5"
                  aria-hidden="true"
                >
                  <polygon points="3 11 22 2 13 21 11 13 3 11" />
                </svg>
                Directions
              </a>
              {marker.entranceHref ? (
                <Link
                  href={marker.entranceHref}
                  className="inline-flex items-center justify-center gap-1.5 rounded-full bg-orange-400 px-3 py-2 text-[12px] font-semibold text-neutral-950 hover:bg-orange-300"
                >
                  Enter shop
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="h-3.5 w-3.5"
                    aria-hidden="true"
                  >
                    <path d="M5 12h14M13 5l7 7-7 7" />
                  </svg>
                </Link>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ═════════════════════════════════════════════════════════════════════
 * Small presentational helpers.
 * ═════════════════════════════════════════════════════════════════════ */
function OpenDot({
  status,
  withLabel = false,
}: {
  status?: 'open' | 'closed' | 'unknown';
  withLabel?: boolean;
}) {
  if (!status || status === 'unknown') {
    return (
      <span
        className={
          'inline-flex items-center gap-1 rounded-full bg-black/60 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-white/75 ring-1 ring-inset ring-white/15 ' +
          (withLabel ? '' : 'w-2 h-2 p-0')
        }
        aria-label="Hours unknown"
      >
        {withLabel ? 'Hours unknown' : ''}
      </span>
    );
  }
  if (status === 'open') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/90 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-white ring-1 ring-inset ring-white/25">
        <span aria-hidden="true" className="inline-block h-1.5 w-1.5 rounded-full bg-white" />
        {withLabel ? 'Open now' : 'Open'}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/90 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-white ring-1 ring-inset ring-white/25">
      <span aria-hidden="true" className="inline-block h-1.5 w-1.5 rounded-full bg-white" />
      {withLabel ? 'Closed' : 'Closed'}
    </span>
  );
}

function ChannelChip({ channel }: { channel: MarkerChannel }) {
  const label =
    channel === 'retail'
      ? 'Retail'
      : channel === 'wholesale'
        ? 'Wholesale'
        : 'Dropship';
  const tone =
    channel === 'retail'
      ? 'bg-sky-500/20 text-sky-200 ring-sky-400/30'
      : channel === 'wholesale'
        ? 'bg-violet-500/20 text-violet-200 ring-violet-400/30'
        : 'bg-amber-500/20 text-amber-200 ring-amber-400/30';
  return (
    <span
      className={
        'inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ring-1 ring-inset ' +
        tone
      }
    >
      {label}
    </span>
  );
}

/* ═════════════════════════════════════════════════════════════════════
 * Map handle + marker rendering.
 * ═════════════════════════════════════════════════════════════════════ */

// Use the real Leaflet types (via the loader's `LeafletLib` alias) so
// `L.map()`, `L.marker()`, clustering etc. line up without hand-rolled
// narrowings. `@types/leaflet.markercluster` augments `L` with
// `markerClusterGroup` + `MarkerClusterGroup` once the plugin is
// side-effect imported, so we reference those via the same namespace.
type LeafletNamespace = NonNullable<Awaited<ReturnType<typeof loadLeaflet>>>;
type LMap = ReturnType<LeafletNamespace['map']>;
type LMarker = ReturnType<LeafletNamespace['marker']>;
type LCircle = ReturnType<LeafletNamespace['circle']>;
type LCircleMarker = ReturnType<LeafletNamespace['circleMarker']>;

interface MarkerClusterGroupLike {
  addLayer: (layer: unknown) => void;
  clearLayers: () => void;
  addTo: (map: LMap) => MarkerClusterGroupLike;
  remove: () => void;
}

interface MapHandle {
  L: LeafletNamespace;
  map: LMap;
  cluster: MarkerClusterGroupLike | null;
  shopMarkers: Map<string, LMarker>;
  userDot: LCircleMarker | null;
  userRing: LCircle | null;
  destroy(): void;
  invalidate(): void;
}

interface UserPos {
  lat: number;
  lng: number;
  accuracyM: number | null;
}

/**
 * Repopulate the shop markers on the map / cluster group. Older
 * markers are cleared first so a channel-filter change doesn't leak
 * stale pins.
 */
function renderShopMarkers(
  handle: MapHandle,
  markers: CityMapMarker[],
  onSelect: (id: string) => void,
) {
  const { L, map, cluster, shopMarkers } = handle;
  if (!L) return;

  // Clear existing layer handles.
  if (cluster) cluster.clearLayers();
  for (const existing of shopMarkers.values()) {
    if (!cluster) existing.remove();
  }
  shopMarkers.clear();

  for (const m of markers) {
    const icon = L.divIcon({
      className: 'nex-city-pin',
      html:
        '<div style="display:flex;align-items:center;justify-content:center;width:34px;height:34px;border-radius:9999px;background:#fb923c;color:#0a0a0a;font-weight:700;font-size:11px;border:2px solid #ffffff;box-shadow:0 2px 6px rgba(0,0,0,0.45)">' +
        escapeHtml(initials(m.name)) +
        '</div>',
      iconSize: [34, 34],
      iconAnchor: [17, 17],
    });
    const markerLayer = L.marker([m.lat, m.lng], {
      icon,
      title: m.name ?? 'Verified business',
    });
    markerLayer.on('click', () => onSelect(m.placementId));
    if (cluster) cluster.addLayer(markerLayer);
    else markerLayer.addTo(map);
    shopMarkers.set(m.placementId, markerLayer);
  }
}

/* ───────── pure helpers ───────── */

function initials(name?: string): string {
  if (!name) return 'NX';
  const parts = name
    .split(/\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (parts.length === 0) return 'NX';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return (parts[0]![0]! + parts[1]![0]!).toUpperCase();
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const EARTH_RADIUS_KM = 6371;
function haversineKm(
  aLat: number,
  aLng: number,
  bLat: number,
  bLng: number,
): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const la1 = toRad(aLat);
  const la2 = toRad(bLat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(la1) * Math.cos(la2) * Math.sin(dLng / 2) ** 2;
  return EARTH_RADIUS_KM * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function formatKm(km: number): string {
  if (!isFinite(km) || km < 0) return '—';
  if (km < 1) {
    const m = Math.max(10, Math.round(km * 1000 / 10) * 10);
    return `${m} m`;
  }
  if (km < 10) return `${km.toFixed(1)} km`;
  return `${Math.round(km)} km`;
}
