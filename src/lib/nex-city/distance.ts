/**
 * NEX City — great-circle distance.
 *
 * Used for "distance from you to this placement" strips on entrance
 * screens and the real-map results grid. We intentionally keep this
 * zero-dependency (no turf.js / geolib): the only input is two lat/lon
 * pairs and we want the bundle to stay small.
 *
 * Doctrine note: distance is ONLY computed against `realLatitude` /
 * `realLongitude` on a placement. Illustrative positions are never fed
 * in — that would turn a city-chrome coordinate into a claim about the
 * world, which §5 of the NEX City doctrine forbids.
 */

export interface LatLon {
  lat: number;
  lon: number;
}

const EARTH_RADIUS_KM = 6371;

/** Haversine great-circle distance in kilometres. */
export function haversineKm(a: LatLon, b: LatLon): number {
  if (!isFinite(a.lat) || !isFinite(a.lon) || !isFinite(b.lat) || !isFinite(b.lon)) {
    return Number.NaN;
  }
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  return EARTH_RADIUS_KM * c;
}

/**
 * Human-readable distance label. "< 1 km" for very short distances,
 * whole km otherwise. We keep rounding blunt — pretending to know the
 * distance to 10m when the merchant coordinate is hand-verified would
 * be precision theatre.
 */
export function formatKm(km: number): string {
  if (!isFinite(km) || km < 0) return '—';
  if (km < 1) return '< 1 km';
  if (km < 10) return `${km.toFixed(1)} km`;
  return `${Math.round(km)} km`;
}
