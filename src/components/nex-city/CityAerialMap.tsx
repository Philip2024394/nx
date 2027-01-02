'use client';

/**
 * CityAerialMap — NEX City dark aerial discovery map (sealed 2027-01-02).
 *
 * Design principle (owner-sealed):
 *   The map IS the city. The user sees the actual neighbourhood,
 *   streets and landmarks first — recognisable geography, named
 *   streets at reasonable zoom, no illustrated backdrop. Shop badges
 *   sit quietly on top, identifying businesses without hiding the
 *   city underneath.
 *
 * Backdrop:
 *   CartoDB "Dark Matter" raster tiles (OpenStreetMap-derived). Dark
 *   theme with legible light-on-dark street labels, neighbourhood
 *   labels at city zoom, and landmark glyphs — exactly the "dark map
 *   with detailed features" brief. Tiles are plain HTTPS rasters,
 *   allowed under the app CSP (`img-src 'self' data: blob: https:`).
 *   Attribution is required by the provider and painted bottom-right.
 *
 * Badges:
 *   Small (14 px) orange dots with a thin white ring and a soft glow,
 *   clustered at low zoom so dense areas never swamp the geography.
 *   The selected badge slightly grows; otherwise badges are quiet.
 *   Coordinates come from the merchant's HQ-verified `realLat / realLng`
 *   — NEVER invented. A placement without verified coordinates does not
 *   appear on this map; the `toCityMapMarkers` builder can still feed
 *   it to list surfaces.
 *
 * Popup:
 *   Delegates to `CityShopPopup` — shopfront + name + (optional) star
 *   rating + about-slider + (optional) km away + foot-glyph "Enter shop"
 *   + "Directions" that opens real Google Maps driving directions using
 *   the merchant's verified lat/lng. The only place real-world geography
 *   is handed to an external service.
 *
 * Refresh:
 *   Marker set is owned by `getNexCityMapSnapshot` on the server, which
 *   HQ controls via the daily cron at `/api/nex-city/map/refresh`.
 *   This component does NOT revalidate on its own — the snapshot is
 *   authoritative for the day.
 */
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { CityMapMarker, MarkerChannel } from './verified-markers';
import type { ThemedZone } from '@/lib/nex-city/themed-zones';
import {
  countOnThemeProducts,
  zoneMembers,
} from '@/lib/nex-city/themed-integrity';
import { loadLeaflet, type LeafletLib } from '@/lib/link-page/leaflet-loader';
import CityShopPopup from './CityShopPopup';
// Self-hosted CSS — CSP-safe. `style-src 'self' 'unsafe-inline'` permits
// Next's bundled CSS chunks. The runtime `<link href="unpkg…">` injection
// of older loaders is gone.
import 'leaflet/dist/leaflet.css';
// leaflet.markercluster v2.0.0 merged its base + default styles into one
// file; the legacy MarkerCluster.css no longer exists in v2.
import 'leaflet.markercluster/dist/MarkerCluster.Default.css';

/** CartoDB Dark Matter — free OSM-derived dark raster basemap with
 *  detailed street labels, neighbourhood labels and landmark glyphs.
 *  Subdomain sharding `{s} = a|b|c|d` to parallelise downloads.
 *  `{r}` is Leaflet's DPR suffix — `@2x` for retina, empty otherwise. */
const DARK_TILE_URL =
  'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png';
const DARK_TILE_SUBDOMAINS: readonly string[] = ['a', 'b', 'c', 'd'];
const DARK_TILE_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> · &copy; <a href="https://carto.com/attributions" target="_blank" rel="noreferrer">CARTO</a>';

/** Default world view when we have neither markers nor a user
 *  location. Deliberately generic so it reads as "no data yet" rather
 *  than "we think your shop is here". */
const FALLBACK_CENTRE: [number, number] = [20, 0];
const FALLBACK_ZOOM = 2;

/** Zoom level at which the clusters break up into individual pins. */
const CLUSTER_DISABLE_ZOOM = 16;

type ChannelFilter = 'all' | MarkerChannel;
const CHANNEL_FILTERS: ReadonlyArray<{ id: ChannelFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'retail', label: 'Retail' },
  { id: 'wholesale', label: 'Wholesale' },
  { id: 'source', label: 'Dropship' },
];

type LocState = 'idle' | 'requesting' | 'granted' | 'denied' | 'unavailable';

export interface CityAerialMapProps {
  markers: CityMapMarker[];
  /** NEX editorial themed streets + districts built from the marker
   *  set by `buildThemedZones`. Empty array when no category has a
   *  qualifying concentration — themed labels are earned, not invented.
   *  Default `[]` so the component degrades gracefully when the caller
   *  hasn't wired the zones through yet. */
  themedZones?: readonly ThemedZone[];
  /** ISO timestamp of the last snapshot refresh — painted small at
   *  the bottom edge so HQ and inquisitive visitors can see how fresh
   *  the map is. Never spoofed. */
  snapshotGeneratedAt?: string;
}

/** Map-ready marker — both coordinates guaranteed non-null. Narrowing
 *  this once at the top of the render keeps every downstream callback
 *  free of `number | null` arithmetic. */
interface PinMarker extends CityMapMarker {
  lat: number;
  lng: number;
}

/** One entry in the search dropdown. Ranked: zone > shop > category. */
type SearchResult =
  | { kind: 'zone'; id: string; label: string; sublabel?: string; zone: ThemedZone }
  | { kind: 'shop'; id: string; label: string; sublabel?: string; shop: PinMarker }
  | { kind: 'category'; id: string; label: string; sublabel?: string };

/** HTML-escape for values that are interpolated into a `divIcon` HTML
 *  string. Without this a merchant name containing `&` or `<` would
 *  break the label or open an XSS surface. */
function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function toPinMarkers(markers: CityMapMarker[]): PinMarker[] {
  const out: PinMarker[] = [];
  for (const m of markers) {
    if (m.lat != null && m.lng != null) {
      out.push({ ...m, lat: m.lat, lng: m.lng });
    }
  }
  return out;
}

/** Earth mean radius, km. Shared with `CityShopPopup`'s own haversine. */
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

/** The one Leaflet namespace variable we hand to render — narrowed here
 *  so we don't repeat the `NonNullable<Awaited<…>>` dance every time. */
type L = LeafletLib;

export default function CityAerialMap({
  markers,
  themedZones = [],
  snapshotGeneratedAt,
}: CityAerialMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<ReturnType<L['map']> | null>(null);
  const clusterRef = useRef<ReturnType<L['markerClusterGroup']> | null>(null);
  const markersRef = useRef<Map<string, ReturnType<L['marker']>>>(new Map());
  // Themed zones live on their own layer group so we can clear + rebuild
  // cleanly when the snapshot refreshes without touching the badge layer.
  const zoneLayerRef = useRef<ReturnType<L['layerGroup']> | null>(null);
  const userLayerRef = useRef<{
    dot: ReturnType<L['circleMarker']>;
    ring: ReturnType<L['circle']>;
  } | null>(null);

  const [loadFailed, setLoadFailed] = useState(false);
  const [channel, setChannel] = useState<ChannelFilter>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [userPos, setUserPos] = useState<
    { lat: number; lng: number; accuracyM?: number } | null
  >(null);
  const [locState, setLocState] = useState<LocState>('idle');
  // In-map search. Matches themed zone names, merchant names, and
  // category labels. Empty → no search chrome, no filtering.
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  // Active themed zone — set when the visitor taps a zone label or a
  // themed-street search result. Drives the zone-browse panel + passes
  // into CityShopPopup for Option A product filtering.
  const [activeZoneId, setActiveZoneId] = useState<string | null>(null);

  /* ─────────────────────── Markers & filtering ─────────────────────── */

  const pins = useMemo(() => toPinMarkers(markers), [markers]);
  const visiblePins = useMemo(() => {
    if (channel === 'all') return pins;
    return pins.filter((p) => (p.channels ?? []).includes(channel));
  }, [pins, channel]);
  const selected = useMemo(
    () => visiblePins.find((p) => p.placementId === selectedId) ?? null,
    [visiblePins, selectedId],
  );
  const activeZone = useMemo(
    () => themedZones.find((z) => z.id === activeZoneId) ?? null,
    [themedZones, activeZoneId],
  );

  /*
   * Per-channel zone member count (owner-requested 2027-01-02, verification
   * fix #3 — "Recalculate counts and rankings for retail, wholesale and
   * source independently"). For each themed zone, count how many of its
   * HQ-verified placements survive the currently-active channel filter.
   * A zone with zero channel-visible members keeps its geographic NEX
   * identity — the label still paints, clickable, but visually subdued
   * so the visitor can see "Fashion Street exists here, but no
   * wholesale-capable merchants are currently available on it". The
   * map/panel/marker/popup cannot disagree because every surface derives
   * from this single `visiblePins` -> zone membership projection.
   */
  const zoneChannelMemberCount = useMemo(() => {
    const visibleIds = new Set(visiblePins.map((p) => p.placementId));
    const counts = new Map<string, number>();
    for (const z of themedZones) {
      let n = 0;
      for (const pid of z.memberPlacementIds) {
        if (visibleIds.has(pid)) n++;
      }
      counts.set(z.id, n);
    }
    return counts;
  }, [themedZones, visiblePins]);

  /*
   * Selection reconciliation. When the channel filter changes, a shop
   * that was `selectedId` may no longer be in `visiblePins`. The popup
   * would unmount anyway (derivation of `selected` returns null), but
   * we clear `selectedId` too so a flip back doesn't re-open a popup
   * the visitor already moved past. Same idea for `activeZoneId` —
   * we keep it across channel flips so the street identity stays
   * honest (a zero-member channel is a valid state for that street),
   * but we clear it if the zone itself stops existing in the snapshot.
   */
  useEffect(() => {
    if (!selectedId) return;
    const stillVisible = visiblePins.some((p) => p.placementId === selectedId);
    if (!stillVisible) setSelectedId(null);
  }, [visiblePins, selectedId]);
  useEffect(() => {
    if (!activeZoneId) return;
    const stillExists = themedZones.some((z) => z.id === activeZoneId);
    if (!stillExists) setActiveZoneId(null);
  }, [themedZones, activeZoneId]);

  /* ─────────────────────── Map init (once) ─────────────────────────── */

  useEffect(() => {
    let cancelled = false;
    let markerClusterModule: unknown = null;

    (async () => {
      if (!containerRef.current) return;
      const L = await loadLeaflet();
      if (!L) {
        setLoadFailed(true);
        return;
      }
      // Marker cluster plugin — side-effect import augments L at runtime.
      try {
        markerClusterModule = await import('leaflet.markercluster');
      } catch {
        // Not fatal — we fall back to un-clustered markers.
        markerClusterModule = null;
      }
      if (cancelled) return;

      // Fit initial view to the marker bbox when we have real pins;
      // otherwise use the neutral world-view fallback.
      const map = L.map(containerRef.current, {
        center: FALLBACK_CENTRE,
        zoom: FALLBACK_ZOOM,
        zoomControl: false, // we paint our own minimal + / – chrome
        attributionControl: true,
        // Let the map breathe — no map-pinning feel when you pan to the
        // world's edge, the visitor gets the ocean.
        worldCopyJump: true,
      });
      mapRef.current = map;

      L.tileLayer(DARK_TILE_URL, {
        attribution: DARK_TILE_ATTRIBUTION,
        subdomains: [...DARK_TILE_SUBDOMAINS],
        maxZoom: 19,
        // Retina tiles when the browser reports a DPR > 1. CartoDB
        // hosts the `@2x` variant under `{r}`. Keeps street names crisp
        // on modern phones.
        detectRetina: true,
      }).addTo(map);

      // Cluster group — uses the plugin if it loaded. The plugin
      // augments `L` but TypeScript doesn't see that without a
      // declaration, so we narrow via any-through-unknown just for the
      // call site.
      const clusterGroup = markerClusterModule
        ? (L as unknown as {
            markerClusterGroup: (opts: Record<string, unknown>) => ReturnType<L['markerClusterGroup']>;
          }).markerClusterGroup({
            disableClusteringAtZoom: CLUSTER_DISABLE_ZOOM,
            maxClusterRadius: 44,
            showCoverageOnHover: false,
            spiderfyOnMaxZoom: true,
            chunkedLoading: true,
          })
        : (L.layerGroup() as unknown as ReturnType<L['markerClusterGroup']>);
      // Zones sit UNDER the badges so taps always hit merchants first.
      const zoneLayer = L.layerGroup();
      zoneLayerRef.current = zoneLayer;
      map.addLayer(zoneLayer);
      clusterRef.current = clusterGroup;
      map.addLayer(clusterGroup);
    })();

    return () => {
      cancelled = true;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
      clusterRef.current = null;
      zoneLayerRef.current = null;
      markersRef.current.clear();
      userLayerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ─────────────────────── Marker sync ─────────────────────────────── */

  useEffect(() => {
    const map = mapRef.current;
    const cluster = clusterRef.current;
    if (!map || !cluster) return;
    let cancelled = false;

    (async () => {
      const L = await loadLeaflet();
      if (!L || cancelled) return;

      // Clear existing markers. Keeping the cluster group is cheaper than
      // recreating it, especially when only the filter changed.
      cluster.clearLayers();
      markersRef.current.clear();

      for (const p of visiblePins) {
        const m = L.marker([p.lat, p.lng], {
          icon: buildBadgeIcon(L, p.placementId === selectedId, p.openStatus),
          title: p.name ?? 'Shop',
          riseOnHover: true,
          alt: p.name ?? 'Shop',
        });
        m.on('click', () => setSelectedId(p.placementId));
        cluster.addLayer(m);
        markersRef.current.set(p.placementId, m);
      }

      // Auto-fit to marker bbox on first paint with pins. We detect
      // "first paint" by checking the current zoom against the fallback.
      if (visiblePins.length > 0 && map.getZoom() === FALLBACK_ZOOM) {
        const bounds = L.latLngBounds(
          visiblePins.map((p) => [p.lat, p.lng] as [number, number]),
        );
        map.fitBounds(bounds, { padding: [48, 48], maxZoom: 14 });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [visiblePins, selectedId]);

  /* ─────────────────────── Themed zones layer ──────────────────────── */

  useEffect(() => {
    const map = mapRef.current;
    const layer = zoneLayerRef.current;
    if (!map || !layer) return;
    let cancelled = false;

    (async () => {
      const L = await loadLeaflet();
      if (!L || cancelled) return;

      layer.clearLayers();

      for (const zone of themedZones) {
        // Channel-adjusted member count — 0 means the street exists on
        // the map but the current channel has no matching merchants on
        // it. We KEEP the geographic NEX street identity (owner
        // directive 2027-01-02) but subdue the paint so the visitor
        // can see the street while knowing it's currently empty for
        // their filter.
        const visibleN = zoneChannelMemberCount.get(zone.id) ?? 0;
        const subdued = visibleN === 0;

        // Geometry — subtle orange stroke, no fill (or a soft fill on
        // districts so the neighbourhood reads as a shape). Label is a
        // non-interactive tooltip pinned to the centroid so taps still
        // reach the underlying badges.
        if (zone.geometry.kind === 'line') {
          L.polyline(
            [zone.geometry.start, zone.geometry.end] as [number, number][],
            {
              color: '#ff9a3c',
              weight: subdued ? 2 : 3,
              opacity: subdued ? 0.22 : 0.6,
              dashArray: '6 4',
              interactive: false,
            },
          ).addTo(layer);
        } else {
          L.polygon(zone.geometry.points as [number, number][], {
            color: '#ff9a3c',
            weight: subdued ? 1 : 1.5,
            opacity: subdued ? 0.2 : 0.5,
            fillColor: '#ff9a3c',
            fillOpacity: subdued ? 0.02 : 0.06,
            interactive: false,
          }).addTo(layer);
        }

        // Label — CSP-safe divIcon with a chevron prefix so visitors
        // can see the name is NEX editorial, not a real street rename.
        // Interactive: tapping a label opens the zone browse panel
        // (Option A) so the visitor can see every on-theme shop in
        // one place without entering any of them. Subdued style when
        // the current channel empties the street — still clickable so
        // the visitor can open the panel and read the honest empty
        // state explaining the filter context.
        const labelIcon = L.divIcon({
          html: `
            <span style="
              display:inline-block;
              padding:3px 10px;
              border-radius:9999px;
              background:${subdued ? 'rgba(17,17,20,0.5)' : 'rgba(17,17,20,0.78)'};
              color:${subdued ? 'rgba(255,196,146,0.5)' : 'rgba(255,196,146,0.95)'};
              font-family:Georgia,'Times New Roman',serif;
              font-style:italic;
              font-size:11px;
              font-weight:600;
              letter-spacing:0.02em;
              white-space:nowrap;
              box-shadow:0 2px 6px rgba(0,0,0,${subdued ? 0.3 : 0.5});
              outline:1px solid rgba(255,154,60,${subdued ? 0.18 : 0.35});
              cursor:pointer;
            ">› ${escapeHtml(zone.name)}</span>
          `.trim(),
          className: 'nex-city-zone-label',
          iconSize: undefined, // browser auto-sizes from content
          iconAnchor: [0, 0],
        });
        const labelMarker = L.marker([zone.centroid.lat, zone.centroid.lng], {
          icon: labelIcon,
          interactive: true,
          keyboard: true,
          zIndexOffset: -500, // behind badges
          title: `Browse ${zone.name}`,
          alt: `Browse ${zone.name}`,
        });
        labelMarker.on('click', () => {
          setActiveZoneId(zone.id);
          setSelectedId(null);
        });
        labelMarker.addTo(layer);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [themedZones, zoneChannelMemberCount]);

  /* ─────────────────────── User location layer ─────────────────────── */

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    let cancelled = false;

    (async () => {
      const L = await loadLeaflet();
      if (!L || cancelled) return;

      // Remove existing layer before repainting. Cheap because the
      // layer is just two overlays.
      if (userLayerRef.current) {
        userLayerRef.current.dot.remove();
        userLayerRef.current.ring.remove();
        userLayerRef.current = null;
      }
      if (!userPos) return;

      const ring = L.circle([userPos.lat, userPos.lng], {
        radius: Math.max(40, userPos.accuracyM ?? 80),
        color: '#3b82f6',
        weight: 1,
        fillColor: '#3b82f6',
        fillOpacity: 0.12,
        interactive: false,
      }).addTo(map);
      const dot = L.circleMarker([userPos.lat, userPos.lng], {
        radius: 6,
        color: '#ffffff',
        weight: 2,
        fillColor: '#3b82f6',
        fillOpacity: 1,
        interactive: false,
      }).addTo(map);
      userLayerRef.current = { dot, ring };
    })();

    return () => {
      cancelled = true;
    };
  }, [userPos]);

  /* ─────────────────────── Controls ────────────────────────────────── */

  const requestLocation = useCallback(() => {
    if (
      typeof navigator === 'undefined' ||
      !('geolocation' in navigator)
    ) {
      setLocState('unavailable');
      return;
    }
    setLocState('requesting');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserPos({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracyM: pos.coords.accuracy,
        });
        setLocState('granted');
        const map = mapRef.current;
        if (map) {
          map.setView(
            [pos.coords.latitude, pos.coords.longitude],
            Math.max(map.getZoom(), 13),
          );
        }
      },
      () => {
        setLocState('denied');
      },
      { enableHighAccuracy: false, maximumAge: 60_000, timeout: 8_000 },
    );
  }, []);

  const zoomBy = useCallback((delta: number) => {
    const map = mapRef.current;
    if (!map) return;
    map.setZoom(map.getZoom() + delta);
  }, []);

  const fitAll = useCallback(async () => {
    const map = mapRef.current;
    if (!map) return;
    const L = await loadLeaflet();
    if (!L) return;
    if (visiblePins.length === 0) {
      map.setView(FALLBACK_CENTRE, FALLBACK_ZOOM);
      return;
    }
    const bounds = L.latLngBounds(
      visiblePins.map((p) => [p.lat, p.lng] as [number, number]),
    );
    map.fitBounds(bounds, { padding: [48, 48], maxZoom: 14 });
  }, [visiblePins]);

  /* ─────────────────────── Search matcher ──────────────────────────── */

  // Results are ranked: themed zone name > merchant name > category
  // label. Max 6 results so the list never swamps the map.
  const searchResults = useMemo<SearchResult[]>(() => {
    const q = searchQuery.trim().toLowerCase();
    if (q.length < 1) return [];
    const out: SearchResult[] = [];

    // 1. Themed zone name matches (strongest — the concept the owner
    //    wants: type "handbags" and land on Handbag Row).
    for (const z of themedZones) {
      if (z.name.toLowerCase().includes(q)) {
        out.push({
          kind: 'zone',
          id: z.id,
          label: z.name,
          sublabel: `${z.memberCount} shop${z.memberCount === 1 ? '' : 's'}`,
          zone: z,
        });
      }
    }

    // 2. Merchant name matches.
    for (const p of visiblePins) {
      if (p.name && p.name.toLowerCase().includes(q)) {
        out.push({
          kind: 'shop',
          id: p.placementId,
          label: p.name,
          sublabel: p.categoryLabel ?? undefined,
          shop: p,
        });
      }
    }

    // 3. Category label matches.
    const seenCats = new Set<string>();
    for (const p of visiblePins) {
      if (!p.categoryLabel) continue;
      if (!p.categoryLabel.toLowerCase().includes(q)) continue;
      if (seenCats.has(p.categoryLabel)) continue;
      seenCats.add(p.categoryLabel);
      out.push({
        kind: 'category',
        id: p.categoryLabel,
        label: p.categoryLabel,
        sublabel: 'Category',
      });
    }

    return out.slice(0, 6);
  }, [searchQuery, themedZones, visiblePins]);

  const jumpToZone = useCallback(async (zone: ThemedZone) => {
    const map = mapRef.current;
    if (!map) return;
    const L = await loadLeaflet();
    if (!L) return;
    const points: [number, number][] =
      zone.geometry.kind === 'line'
        ? [zone.geometry.start as [number, number], zone.geometry.end as [number, number]]
        : zone.geometry.points.map((p) => p as [number, number]);
    map.fitBounds(L.latLngBounds(points), { padding: [64, 64], maxZoom: 17 });
  }, []);

  const jumpToShop = useCallback(async (shop: PinMarker) => {
    const map = mapRef.current;
    if (!map) return;
    map.setView([shop.lat, shop.lng], Math.max(map.getZoom(), 17));
    setSelectedId(shop.placementId);
  }, []);

  /* ─────────────────────── Distance hint ───────────────────────────── */

  const nearestLabel = useMemo(() => {
    if (!userPos || visiblePins.length === 0) return null;
    let best = Infinity;
    for (const p of visiblePins) {
      const d = haversineKm(userPos, { lat: p.lat, lng: p.lng });
      if (d < best) best = d;
    }
    if (best < 1) return `Nearest shop · ${Math.round(best * 1000)} m`;
    if (best < 10) return `Nearest shop · ${best.toFixed(1)} km`;
    return `Nearest shop · ${Math.round(best)} km`;
  }, [userPos, visiblePins]);

  /* ─────────────────────── Render ──────────────────────────────────── */

  if (loadFailed) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-black p-6 text-center text-sm text-white/80">
        <div>
          <p className="font-semibold text-white">Map couldn&apos;t load</p>
          <p className="mt-1 text-white/70">
            Please retry — the discovery map will return when the tile
            layer is reachable.
          </p>
        </div>
      </div>
    );
  }

  const freshnessCopy = snapshotGeneratedAt
    ? `Map updated ${formatRelative(snapshotGeneratedAt)}`
    : null;

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#08080c] text-white">
      {/* The map fills the whole surface. Chrome is edge-pinned so
          nothing hides the city underneath. */}
      <div
        ref={containerRef}
        className="absolute inset-0"
        aria-label="NEX City dark aerial map"
        role="application"
      />

      {/* Channel pills — top-left, compact, ≤ 160 px total. */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-[400] flex items-start justify-between gap-2 p-2">
        <div className="pointer-events-auto flex items-center gap-0.5 rounded-full bg-black/60 p-0.5 text-[10px] font-semibold ring-1 ring-white/10 backdrop-blur-md">
          {CHANNEL_FILTERS.map((f) => {
            const active = channel === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setChannel(f.id)}
                aria-pressed={active}
                className={
                  'rounded-full px-2.5 py-1 transition ' +
                  (active
                    ? 'bg-gradient-to-r from-orange-500 to-orange-400 text-white shadow ring-1 ring-orange-200/40'
                    : 'text-white/75 hover:bg-white/10')
                }
              >
                {f.label}
              </button>
            );
          })}
        </div>

        {/* Search bar — centre, takes available space between the
            channel pills and the zoom stack. Matches themed-zone names
            ("Cake Street"), merchant names, and categories ("handbags").
            Goal: visitors find what they want without entering shops
            they'll reject. */}
        <div className="pointer-events-auto relative flex-1 max-w-[20rem]">
          <div className="flex items-center gap-1.5 rounded-full bg-black/60 px-3 py-1.5 text-[11px] ring-1 ring-white/10 backdrop-blur-md">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" className="h-3.5 w-3.5 text-white/60"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => {
                // Delay so clicks on results register before the panel
                // hides. 150 ms is long enough for mouse/touch, short
                // enough to feel snappy.
                setTimeout(() => setSearchFocused(false), 150);
              }}
              placeholder="Search street, category, shop…"
              aria-label="Search the city"
              className="min-w-0 flex-1 bg-transparent text-white placeholder:text-white/40 focus:outline-none"
            />
            {searchQuery ? (
              <button
                type="button"
                onMouseDown={(e) => { e.preventDefault(); setSearchQuery(''); }}
                aria-label="Clear search"
                className="text-white/50 hover:text-white/85"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" className="h-3.5 w-3.5"><path d="M6 6l12 12M18 6L6 18" /></svg>
              </button>
            ) : null}
          </div>
          {searchFocused && searchResults.length > 0 ? (
            <ul
              className="absolute inset-x-0 top-[calc(100%+4px)] z-[450] max-h-72 overflow-y-auto rounded-2xl bg-black/85 text-[12px] text-white/90 ring-1 ring-white/10 backdrop-blur-md"
              role="listbox"
            >
              {searchResults.map((r) => (
                <li key={`${r.kind}-${r.id}`}>
                  <button
                    type="button"
                    onMouseDown={(e) => { e.preventDefault(); }}
                    onClick={() => {
                      setSearchFocused(false);
                      setSearchQuery('');
                      if (r.kind === 'zone') {
                        // Jump the map AND open the zone browse panel —
                        // that's the zero-bounce path the owner asked
                        // for: type "handbags", see Handbag Row + the
                        // full shop list in one action.
                        setActiveZoneId(r.zone.id);
                        setSelectedId(null);
                        void jumpToZone(r.zone);
                      } else if (r.kind === 'shop') {
                        setActiveZoneId(null);
                        void jumpToShop(r.shop);
                      } else {
                        setSearchQuery(r.label);
                      }
                    }}
                    className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left hover:bg-white/10"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className={
                          'grid h-5 w-5 place-items-center rounded-full text-[10px] ' +
                          (r.kind === 'zone'
                            ? 'bg-orange-500/30 text-orange-100 ring-1 ring-orange-300/40'
                            : r.kind === 'shop'
                              ? 'bg-amber-400/20 text-amber-100 ring-1 ring-amber-300/30'
                              : 'bg-white/10 text-white/70 ring-1 ring-white/15')
                        }
                        aria-hidden="true"
                      >
                        {r.kind === 'zone' ? '›' : r.kind === 'shop' ? '•' : '#'}
                      </span>
                      <span className="min-w-0 truncate">{r.label}</span>
                    </span>
                    {r.sublabel ? (
                      <span className="shrink-0 text-[10px] text-white/55">
                        {r.sublabel}
                      </span>
                    ) : null}
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        {/* Zoom + location — top-right, vertical stack, compact. */}
        <div className="pointer-events-auto flex flex-col gap-1 rounded-2xl bg-black/60 p-1 ring-1 ring-white/10 backdrop-blur-md">
          <button
            type="button"
            onClick={() => zoomBy(1)}
            className="grid h-7 w-7 place-items-center rounded-xl text-white/85 hover:bg-white/10"
            aria-label="Zoom in"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" className="h-3.5 w-3.5"><path d="M12 5v14M5 12h14" /></svg>
          </button>
          <button
            type="button"
            onClick={() => zoomBy(-1)}
            className="grid h-7 w-7 place-items-center rounded-xl text-white/85 hover:bg-white/10"
            aria-label="Zoom out"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" className="h-3.5 w-3.5"><path d="M5 12h14" /></svg>
          </button>
          <button
            type="button"
            onClick={fitAll}
            className="grid h-7 w-7 place-items-center rounded-xl text-white/85 hover:bg-white/10"
            aria-label="Fit all shops"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" className="h-3.5 w-3.5"><path d="M3 9V3h6M21 15v6h-6M3 15v6h6M21 9V3h-6" /></svg>
          </button>
          <button
            type="button"
            onClick={requestLocation}
            disabled={locState === 'requesting' || locState === 'unavailable'}
            aria-label={locState === 'granted' ? 'Location shared' : 'Show me on the map'}
            className={
              'grid h-7 w-7 place-items-center rounded-xl disabled:opacity-40 ' +
              (locState === 'granted'
                ? 'bg-blue-500/20 text-blue-200 ring-1 ring-blue-300/40'
                : 'text-white/85 hover:bg-white/10')
            }
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" className="h-3.5 w-3.5"><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3" /></svg>
          </button>
        </div>
      </div>

      {/* Bottom ribbon — nearest hint + freshness stamp. Deliberately
          thin; the visitor should read the city, not the chrome. */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[400] flex items-end justify-between gap-2 p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        <div className="flex flex-col gap-1">
          {nearestLabel ? (
            <span className="pointer-events-auto rounded-full bg-black/60 px-2.5 py-1 text-[10px] font-semibold text-white/85 ring-1 ring-white/10 backdrop-blur-md">
              {nearestLabel}
            </span>
          ) : null}
          {freshnessCopy ? (
            <span className="pointer-events-auto rounded-full bg-black/40 px-2.5 py-0.5 text-[9px] font-medium text-white/60 ring-1 ring-white/10 backdrop-blur">
              {freshnessCopy}
            </span>
          ) : null}
        </div>
        <span className="pointer-events-auto rounded-full bg-black/50 px-2 py-0.5 text-[9px] text-white/60 ring-1 ring-white/10 backdrop-blur">
          {visiblePins.length} shop{visiblePins.length === 1 ? '' : 's'}
        </span>
      </div>

      {/* Empty-state — honest when no merchant has a verified coordinate
          for the current channel. The map stays underneath. */}
      {visiblePins.length === 0 ? (
        <div className="pointer-events-none absolute inset-0 z-[300] flex items-center justify-center">
          <div className="pointer-events-auto mx-4 max-w-sm rounded-2xl bg-black/70 px-4 py-3 text-center text-sm text-white/85 ring-1 ring-white/15 backdrop-blur">
            <p className="font-semibold">No shops on the map yet</p>
            <p className="mt-1 text-xs text-white/70">
              HQ is verifying real merchant locations. They appear here
              when a placement is approved.
            </p>
          </div>
        </div>
      ) : null}

      {/* Zone browse panel — shows every on-theme shop when the
          visitor tapped a themed-street label. Opens beneath any open
          popup so the visitor can scan the street without re-hunting
          for badges. Option A enforcement: each member card shows its
          on-theme product count so the visitor knows who's worth
          entering before they tap through. */}
      {activeZone && !selected ? (
        <CityZonePanel
          zone={activeZone}
          members={zoneMembers(visiblePins, activeZone)}
          channel={channel}
          totalVerifiedMemberCount={activeZone.memberCount}
          userPos={userPos}
          onSelectShop={(placementId) => {
            setSelectedId(placementId);
          }}
          onClose={() => setActiveZoneId(null)}
        />
      ) : null}

      {/* Popup — delegated to CityShopPopup so the shopfront / star /
          about-slider / km / Enter foot / Google Maps directions stay
          the single source of truth. `activeZone` flows through so the
          product preview filters to on-theme listings when opened via
          a themed-street browse. */}
      {selected ? (
        <CityShopPopup
          marker={selected}
          userPos={userPos}
          activeZone={activeZone}
          onClose={() => setSelectedId(null)}
        />
      ) : null}
    </div>
  );
}

/* ───────────────────── Zone browse panel ───────────────────── */

/**
 * List of member shops for a themed zone. Ordered by on-theme product
 * count (desc) then by merchant name — so a scaffolding specialist on
 * Scaffolders Street outranks a DIY-adjacent merchant.
 */
function CityZonePanel({
  zone,
  members,
  channel,
  totalVerifiedMemberCount,
  userPos,
  onSelectShop,
  onClose,
}: {
  zone: ThemedZone;
  members: CityMapMarker[];
  /** Currently-active channel pill. `members` is already filtered by
   *  this channel upstream; the value is passed in so the panel can
   *  distinguish "no HQ-verified shops at all" from "shops exist but
   *  none serve this channel" when rendering the empty state. */
  channel: ChannelFilter;
  /** Count of HQ-verified shops on this street regardless of channel —
   *  so the empty state can honestly say "this street has N shops,
   *  none currently offer wholesale". Comes from the snapshot, not
   *  computed client-side. */
  totalVerifiedMemberCount: number;
  userPos: { lat: number; lng: number } | null;
  onSelectShop: (placementId: string) => void;
  onClose: () => void;
}) {
  const ranked = useMemo(() => {
    return [...members]
      .map((m) => ({
        marker: m,
        onThemeCount: countOnThemeProducts(m, zone),
        distanceKm:
          userPos && m.lat != null && m.lng != null
            ? haversineKm(userPos, { lat: m.lat, lng: m.lng })
            : null,
      }))
      .sort((a, b) => {
        if (b.onThemeCount !== a.onThemeCount) {
          return b.onThemeCount - a.onThemeCount;
        }
        return (a.marker.name ?? '').localeCompare(b.marker.name ?? '');
      });
  }, [members, userPos, zone]);

  return (
    <div
      className="pointer-events-auto absolute inset-x-0 bottom-0 z-40 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      role="dialog"
      aria-modal="false"
      aria-label={`Shops on ${zone.name}`}
    >
      <div className="mx-auto max-w-[30rem] overflow-hidden rounded-3xl bg-gradient-to-b from-[#1a0f0a]/95 to-[#0a0a0f]/95 text-white shadow-[0_20px_60px_rgba(0,0,0,0.6)] ring-1 ring-orange-400/30 backdrop-blur-xl">
        <div className="flex items-center justify-between gap-2 px-4 pt-3">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-orange-200/80">
              NEX Editorial · {zone.shape === 'street' ? 'Themed street' : 'Themed district'}
            </p>
            <h2
              className="truncate text-[17px] font-semibold leading-tight text-white drop-shadow"
              style={{ fontFamily: 'Georgia, \'Times New Roman\', serif', fontStyle: 'italic' }}
            >
              › {zone.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close street panel"
            className="grid h-8 w-8 place-items-center rounded-full bg-black/70 text-white/85 ring-1 ring-white/15 hover:bg-black/90"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" className="h-4 w-4"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </div>
        <p className="px-4 pt-1 text-[11px] text-white/60">
          {ranked.length} shop{ranked.length === 1 ? '' : 's'}
          {channel !== 'all'
            ? ` · ${CHANNEL_FILTERS.find((f) => f.id === channel)?.label ?? channel} only`
            : ''}
          {' · On-theme listings across full catalogue'}
        </p>
        <ul className="max-h-[42vh] overflow-y-auto px-3 py-3" aria-label={`Shops on ${zone.name}`}>
          {ranked.map(({ marker, onThemeCount, distanceKm }) => (
            <li key={marker.placementId}>
              <button
                type="button"
                onClick={() => onSelectShop(marker.placementId)}
                className="mb-1.5 flex w-full items-center gap-3 rounded-2xl bg-white/5 px-3 py-2 text-left ring-1 ring-white/10 hover:bg-white/10"
              >
                <span className="h-11 w-11 shrink-0 overflow-hidden rounded-xl bg-black/50">
                  {marker.shopFrontUrl ? (
                    <img src={marker.shopFrontUrl} alt="" className="h-full w-full object-cover" loading="lazy" />
                  ) : (
                    <span
                      aria-hidden="true"
                      className="block h-full w-full"
                      style={{
                        backgroundImage:
                          'radial-gradient(70% 70% at 50% 40%, rgba(255,154,60,0.35) 0%, rgba(17,17,17,0.85) 80%)',
                      }}
                    />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-semibold text-white">
                    {marker.name ?? 'Unnamed shop'}
                  </span>
                  <span className="block truncate text-[11px] text-white/60">
                    {onThemeCount > 0
                      ? `${onThemeCount} on-theme listing${onThemeCount === 1 ? '' : 's'}`
                      : 'No on-theme listings yet'}
                    {distanceKm != null ? ` · ${formatKmShort(distanceKm)}` : ''}
                  </span>
                </span>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" className="h-4 w-4 text-white/55"><path d="M9 6l6 6-6 6" /></svg>
              </button>
            </li>
          ))}
          {ranked.length === 0 ? (
            <li className="px-3 py-6 text-center text-[12px] text-white/70">
              {totalVerifiedMemberCount > 0 && channel !== 'all' ? (
                <>
                  <p className="font-semibold text-white/85">
                    No {CHANNEL_FILTERS.find((f) => f.id === channel)?.label ?? channel} shops on this street
                  </p>
                  <p className="mt-1 text-[11px] text-white/60">
                    › {zone.name} has {totalVerifiedMemberCount} HQ-verified shop{totalVerifiedMemberCount === 1 ? '' : 's'},
                    but none currently offer {CHANNEL_FILTERS.find((f) => f.id === channel)?.label?.toLowerCase() ?? channel}.
                    Switch the channel filter to see them.
                  </p>
                </>
              ) : (
                <p>No HQ-verified shops on this street yet.</p>
              )}
            </li>
          ) : null}
        </ul>
      </div>
    </div>
  );
}

function formatKmShort(km: number): string {
  if (km < 1) return `${Math.round(km * 1000)} m`;
  if (km < 10) return `${km.toFixed(1)} km`;
  return `${Math.round(km)} km`;
}

/* ───────────────────── Badge icon (tiny orange dot) ───────────────────── */

function buildBadgeIcon(
  L: L,
  selected: boolean,
  openStatus: CityMapMarker['openStatus'],
): ReturnType<L['divIcon']> {
  const size = selected ? 22 : 16;
  const half = size / 2;
  const statusDot =
    openStatus === 'open'
      ? '#34d399'
      : openStatus === 'closed'
        ? '#f87171'
        : 'rgba(255,255,255,0.45)';
  // Inline SVG — lets us tint stroke + glow without a separate CSS
  // file. Intentionally minimal: a 14 px orange circle with a white
  // ring and a soft glow, plus an optional 4 px status dot. No label
  // inside the badge — the map's own street/landmark labels do that
  // work. Matches the "small badges that sit quietly on top" brief.
  const html = `
    <span style="position:relative;display:block;width:${size}px;height:${size}px;">
      <span style="position:absolute;inset:-6px;border-radius:9999px;background:radial-gradient(closest-side, rgba(255,154,60,0.55), rgba(255,154,60,0));"></span>
      <span style="
        position:absolute;inset:0;border-radius:9999px;
        background:linear-gradient(135deg,#ff9a3c 0%,#ff5a00 100%);
        box-shadow:0 2px 6px rgba(0,0,0,0.55);
        outline:1.5px solid rgba(255,255,255,0.85);
        outline-offset:0;
      "></span>
      <span style="
        position:absolute;right:-2px;top:-2px;width:6px;height:6px;border-radius:9999px;
        background:${statusDot};
        box-shadow:0 0 0 1px rgba(0,0,0,0.6);
      "></span>
    </span>
  `.trim();
  return L.divIcon({
    html,
    className: 'nex-city-badge',
    iconSize: [size, size],
    iconAnchor: [half, half],
  });
}

/* ───────────────────── Freshness copy ───────────────────── */

function formatRelative(iso: string): string {
  const then = new Date(iso).getTime();
  if (!Number.isFinite(then)) return 'recently';
  const now = Date.now();
  const diffMs = Math.max(0, now - then);
  const mins = Math.round(diffMs / 60_000);
  if (mins < 2) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 36) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  return `${days} d ago`;
}
