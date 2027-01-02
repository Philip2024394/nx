/**
 * NEX City — dark aerial shopping-discovery map (`/nex-city/map`).
 *
 * Rebuilt 2027-01-02 (third pass — owner asked for a real dark aerial
 * map with detailed features, named streets and small quiet badges
 * sitting on top of that geography: "the map should be the city, not a
 * background behind a shopping interface").
 *
 * Data flow:
 *   1. `getNexCityMapSnapshot` (see `lib/nex-city/map-snapshot.ts`)
 *      returns the cached marker set built from HQ-verified placements.
 *      The cache is tagged `nex-city-map-snapshot`; `vercel.json`
 *      schedules `POST /api/nex-city/map/refresh` once a day so the
 *      snapshot rebuilds on HQ's schedule, not on every visitor load.
 *   2. `CityAerialMap` (client) mounts Leaflet against the CartoDB
 *      Dark Matter raster tiles and pins one quiet orange badge per
 *      marker at the merchant's verified lat/lng. Tapping a badge
 *      opens the bottom-sheet popup with shopfront, name, rating,
 *      about slider, km pill, Enter-shop foot glyph, and the
 *      Directions link out to real Google Maps street directions.
 *
 * `snapshotGeneratedAt` is passed through so the map can show HQ when
 * the discovery layer was last refreshed — the same timestamp every
 * visitor sees within the cache window.
 */
import { getNexCityMapSnapshot } from '@/lib/nex-city/map-snapshot';
import CityAerialMap from '@/components/nex-city/CityAerialMap';

export default async function NexCityMapPage() {
  const { markers, themedZones, generatedAt } = await getNexCityMapSnapshot();

  return (
    <div className="relative h-full w-full">
      <CityAerialMap
        markers={markers}
        themedZones={themedZones}
        snapshotGeneratedAt={generatedAt}
      />
    </div>
  );
}
