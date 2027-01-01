/**
 * /nex-city/street/[slug]
 *
 * Phase 6 destination — the Interactive Street Prototype. Renders the
 * city chrome for the street environment and, inside it, the "walk the
 * street" affordance backed by real approved placements. See
 * `InteractiveStreetView` for the doctrine contract.
 */
import InteractiveStreetView from '@/components/nex-city/InteractiveStreetView';

export const dynamic = 'force-dynamic';

export default async function CityStreetPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <InteractiveStreetView slug={slug} expectedCategory="city_street" />;
}
