/**
 * NEX Link Page — Leaflet loader (free-tier interactive pin map).
 *
 * Owner directive 2026-12-26 (follow-up): the free-tier Location editor
 * must allow the owner to adjust the pin on a map and confirm the exact
 * location visually, without introducing a paid API dependency.
 *
 * Leaflet is MIT-licensed and loaded from unpkg at runtime — no npm
 * install, no package.json / lockfile change. OSM raster tiles are free
 * under the ODbL licence provided we show the required attribution; the
 * attribution string is baked into the tile-layer config below and
 * rendered by Leaflet itself in the bottom-right corner of the map.
 *
 * Client-only. The caller must only invoke this inside a useEffect or
 * other browser context.
 */

/** Minimal typing for the Leaflet surface we use. */
interface LatLng {
  lat: number;
  lng: number;
}
interface LeafletMarker {
  setLatLng(ll: LatLng): LeafletMarker;
  getLatLng(): LatLng;
  on(ev: 'dragend', fn: () => void): LeafletMarker;
  addTo(map: LeafletMap): LeafletMarker;
  remove(): void;
}
interface LeafletMap {
  setView(center: [number, number], zoom: number): LeafletMap;
  on(ev: 'click', fn: (e: { latlng: LatLng }) => void): LeafletMap;
  remove(): void;
  invalidateSize(): void;
}
interface LeafletTileLayer {
  addTo(map: LeafletMap): LeafletTileLayer;
}

export interface LeafletLib {
  map(el: HTMLElement, opts?: Record<string, unknown>): LeafletMap;
  tileLayer(url: string, opts?: Record<string, unknown>): LeafletTileLayer;
  marker(
    ll: [number, number],
    opts?: { draggable?: boolean; title?: string },
  ): LeafletMarker;
}

let loadPromise: Promise<LeafletLib | null> | null = null;

const LEAFLET_VERSION = '1.9.4';
const LEAFLET_CSS = `https://unpkg.com/leaflet@${LEAFLET_VERSION}/dist/leaflet.css`;
const LEAFLET_JS = `https://unpkg.com/leaflet@${LEAFLET_VERSION}/dist/leaflet.js`;

export function loadLeaflet(): Promise<LeafletLib | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (loadPromise) return loadPromise;

  loadPromise = new Promise<LeafletLib | null>((resolve) => {
    // Reuse an already-loaded instance.
    const existing = (window as unknown as { L?: LeafletLib }).L;
    if (existing) {
      ensureCss();
      resolve(existing);
      return;
    }
    ensureCss();
    const script = document.createElement('script');
    script.async = true;
    script.defer = true;
    script.src = LEAFLET_JS;
    script.crossOrigin = 'anonymous';
    script.onload = () => {
      const L = (window as unknown as { L?: LeafletLib }).L;
      resolve(L ?? null);
    };
    script.onerror = () => resolve(null);
    document.head.appendChild(script);
  });

  return loadPromise;
}

function ensureCss() {
  const id = 'nx-leaflet-css';
  if (document.getElementById(id)) return;
  const link = document.createElement('link');
  link.id = id;
  link.rel = 'stylesheet';
  link.href = LEAFLET_CSS;
  link.crossOrigin = 'anonymous';
  document.head.appendChild(link);
}

/** OSM raster tile URL template + required attribution. */
export const OSM_TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
export const OSM_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
