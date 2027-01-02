/**
 * NEX Link Page / NEX City — Leaflet loader (self-hosted).
 *
 * 2027-01-02 — migrated off the unpkg CDN. The previous CDN loader
 * failed under the app's own Content-Security-Policy (`script-src 'self'
 * 'unsafe-inline' 'unsafe-eval'` in `next.config.mjs:85`) which refuses
 * `https://unpkg.com`. The browser silently dropped the `<script>` tag,
 * `script.onerror` fired, `loadLeaflet()` resolved `null`, and the
 * RealMapMode client fell into its "Map could not load" overlay.
 *
 * Self-hosting via `await import('leaflet')` removes the CDN dependency
 * entirely — Next/webpack bundles leaflet into the client chunk and CSP
 * `script-src 'self'` permits it. The same module is reused by the Link
 * Page free-tier editor, which had the identical latent CSP failure.
 *
 * Client-only. Callers must only invoke `loadLeaflet()` inside a
 * `useEffect` or other browser context. The dynamic `import()` is
 * defensive — on the server it is never reached because of the
 * `typeof window === 'undefined'` guard.
 */

// Type-only import — zero runtime cost, gives callers the real Leaflet
// type surface instead of the old hand-rolled minimal shape. Existing
// callers that used `L.map`, `L.tileLayer`, `L.marker` are structurally
// compatible because those are part of the real namespace.
import type * as LeafletNS from 'leaflet';

/** Full Leaflet namespace, with `L.markerClusterGroup` augmented by the
 *  `@types/leaflet.markercluster` declaration when that module is
 *  side-effect imported by the caller. */
export type LeafletLib = typeof LeafletNS;

let loadPromise: Promise<LeafletLib | null> | null = null;

/**
 * Resolve the Leaflet namespace. Safe to call repeatedly — the dynamic
 * import is memoised. Returns `null` when:
 *   • called during SSR, or
 *   • the `leaflet` module failed to resolve (which in a correctly-
 *     installed build should never happen — we surface `null` so
 *     callers can still render their "Map could not load" overlay
 *     rather than throw an unhandled exception in production).
 */
export function loadLeaflet(): Promise<LeafletLib | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (loadPromise) return loadPromise;
  loadPromise = (async () => {
    try {
      const mod = await import('leaflet');
      const lib =
        (mod as unknown as { default?: LeafletLib }).default ??
        (mod as unknown as LeafletLib);
      return lib;
    } catch {
      return null;
    }
  })();
  return loadPromise;
}

/** OSM raster tile URL template + required attribution.
 *
 *  Kept on this module so every client that imports the loader also gets
 *  the attribution string they're obligated to display under ODbL. */
export const OSM_TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
export const OSM_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
