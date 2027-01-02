/**
 * NEX City — daily-refreshed map snapshot (sealed 2027-01-02).
 *
 * The `/nex-city/map` page reads its markers through this module. The
 * snapshot is wrapped in `unstable_cache` with a tag HQ can invalidate
 * on demand, so the discovery map:
 *
 *   1. Answers every visitor load from a cached marker set (no repeated
 *      placement / user / product joins on each request).
 *   2. Refreshes on a schedule HQ controls — the bundled `vercel.json`
 *      cron hits `/api/nex-city/map/refresh` once a day, which in turn
 *      calls `revalidateMapSnapshot()` below. Because the refresh runs
 *      from a cron, newly-approved merchants appear in the next daily
 *      batch rather than instantly — that is the doctrine HQ asked for
 *      ("HQ controls the schedule, runs automatically").
 *   3. Never invents. The cached list is whatever `toCityMapMarkers`
 *      returned from `listPlacements({ approvedOnly: true })` at the
 *      last refresh — every row is still an HQ-verified placement.
 *
 * `revalidate: 86400` is a belt-and-braces: even if the cron job is
 * missed (CI outage, Vercel cron misfire, self-hosted without cron),
 * the cache will drop and rebuild on the next request ≥ 24 h after the
 * previous build. So the map is never lying by more than 24 h.
 */
import 'server-only';
import { unstable_cache, revalidateTag } from 'next/cache';
import { listPlacements } from './store.ts';
import { toCityMapMarkers } from './map-markers.ts';
import { buildThemedZones, type ThemedZone } from './themed-zones.ts';
import type { CityMapMarker } from '@/components/nex-city/verified-markers';

/** Cache tag used by the refresh API to invalidate the map snapshot. */
export const NEX_CITY_MAP_SNAPSHOT_TAG = 'nex-city-map-snapshot';

/** Seconds — safety net when a scheduled refresh misfires. */
const ONE_DAY_SECONDS = 24 * 60 * 60;

/**
 * Snapshot record consumed by the map page + refresh endpoint. The
 * `generatedAt` timestamp is stamped at cache-build time so HQ can read
 * "map last refreshed X" from the same payload the visitors see.
 */
export interface NexCityMapSnapshot {
  markers: CityMapMarker[];
  /** v4 2027-01-02 — NEX editorial themed streets + districts derived
   *  from the marker set. Refreshes on the same cache tag as `markers`
   *  so HQ's daily cron refreshes both atomically. Empty array when no
   *  category has a qualifying concentration — themed names are
   *  earned, not invented. */
  themedZones: ThemedZone[];
  /** ISO 8601 UTC timestamp when the underlying markers were resolved. */
  generatedAt: string;
}

/**
 * Cached snapshot builder.
 *
 * NOTE (next/cache quirk): `unstable_cache` keys on the function
 * identity + the positional args you pass to the returned closure. We
 * take zero args, so there's exactly one cache entry per tag, which is
 * what we want — one global map for everyone.
 */
export const getNexCityMapSnapshot = unstable_cache(
  async (): Promise<NexCityMapSnapshot> => {
    const placements = await listPlacements({ approvedOnly: true });
    const markers = await toCityMapMarkers(placements);
    const themedZones = buildThemedZones(markers);
    return {
      markers,
      themedZones,
      generatedAt: new Date().toISOString(),
    };
  },
  ['nex-city-map-snapshot-v1'],
  {
    tags: [NEX_CITY_MAP_SNAPSHOT_TAG],
    revalidate: ONE_DAY_SECONDS,
  },
);

/**
 * Drop the cached snapshot. Next read (visitor or background) will
 * rebuild the marker set from the current placement store. Called by
 * `/api/nex-city/map/refresh`.
 */
export function revalidateMapSnapshot(): void {
  revalidateTag(NEX_CITY_MAP_SNAPSHOT_TAG);
}
