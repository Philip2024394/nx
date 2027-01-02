/**
 * NEX City — Find Local destination.
 *
 * Purpose: help visitors discover NEX shops, service providers and
 * suppliers in their vicinity on a real map. Owner-sealed 2027-01-01.
 *
 * Eligibility: a placement pins here ONLY when
 *   • `locationVerified === true`, AND
 *   • real latitude + longitude are both non-null, AND
 *   • `approvedBy` is set (HQ has reviewed).
 * See {@link toVerifiedMarkers} which enforces this on the server.
 * A shop cannot appear here by self-assertion alone — NEX HQ verifies.
 *
 * Honesty posture (§4 of the master prompt):
 *   • NEVER invents pins. No verified placements ⇒ honest overlay.
 *   • Fallback view is a neutral world-scale map, not a fake business
 *     cluster. User's real device location, when granted, supersedes it.
 *   • This destination is about PLACE, not product catalogue. Shop-level
 *     retail/wholesale/dropship filters live on the shop storefront.
 */
import {
  listEnvironments,
  listPlacements,
} from '@/lib/nex-city/store';
import DestinationHeader from '@/components/commerce/DestinationHeader';
import RealMapMode from '@/components/nex-city/RealMapMode';
import { toVerifiedMarkers } from '@/components/nex-city/verified-markers';

export const dynamic = 'force-dynamic';

// Neutral world-view fallback. NOT a business location.
const FALLBACK_CENTRE: [number, number] = [20, 0];
const FALLBACK_ZOOM = 2;

export default async function FindLocalPage() {
  const placements = await listPlacements({ approvedOnly: true });
  const envs = await listEnvironments({ publishedOnly: true });
  const slugForEnv = new Map(envs.map((e) => [e.id, e.slug]));

  const markers = toVerifiedMarkers(
    placements,
    () => undefined,
    (envId) => slugForEnv.get(envId),
  );

  return (
    <div className="relative flex h-full w-full flex-col bg-gradient-to-b from-neutral-950 via-neutral-900 to-black text-white">
      <DestinationHeader
        title="Find Local"
        subtitle="Verified NEX businesses near you"
        icon={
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
            <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
            <circle cx="12" cy="10" r="3" />
          </svg>
        }
      />

      <div className="relative flex-1">
        <RealMapMode
          markers={markers}
          fallbackCentre={FALLBACK_CENTRE}
          fallbackZoom={FALLBACK_ZOOM}
        />
      </div>
    </div>
  );
}
