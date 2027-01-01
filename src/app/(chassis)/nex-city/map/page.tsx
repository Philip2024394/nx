/**
 * Real Map — Leaflet + OSM renderer for verified NEX City businesses.
 *
 * Doctrine §4/§5: pin ONLY verified placements with non-null
 * coordinates. When no such placements exist, we show an honest
 * "No verified businesses yet" overlay rather than invent pins.
 *
 * Fallback centre when we have neither markers nor a user location:
 * a deliberately neutral mid-latitude view that's obviously not a
 * business pin. The user's device location, when granted, supersedes
 * this instantly via the "Use my location" button.
 */
import {
  getEnvironment,
  listEnvironments,
  listPlacements,
} from '@/lib/nex-city/store';
import RealMapMode, {
  toVerifiedMarkers,
} from '@/components/nex-city/RealMapMode';

export const dynamic = 'force-dynamic';

// Neutral world-view fallback. NOT a business location.
const FALLBACK_CENTRE: [number, number] = [20, 0];
const FALLBACK_ZOOM = 2;

export default async function NexCityMapPage() {
  const placements = await listPlacements({ approvedOnly: true });

  // Build slug resolver — used to deep-link from a map pin into the
  // relevant environment. Zero DB hits today because the store is
  // in-memory after the first read.
  const envs = await listEnvironments({ publishedOnly: true });
  const slugForEnv = new Map(envs.map((e) => [e.id, e.slug]));

  // Name resolver is a placeholder — Phase 5 wires this to the real
  // business directory. Until then, markers fall back to "Verified
  // business" in their tooltip.
  const markers = toVerifiedMarkers(
    placements,
    () => undefined,
    (envId) => slugForEnv.get(envId),
  );
  // Keep getEnvironment import live for Phase 5 deep-linking.
  void getEnvironment;

  return (
    <div className="relative h-full w-full">
      <RealMapMode
        markers={markers}
        fallbackCentre={FALLBACK_CENTRE}
        fallbackZoom={FALLBACK_ZOOM}
      />
    </div>
  );
}
