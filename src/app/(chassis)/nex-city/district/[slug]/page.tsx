/**
 * /nex-city/district/[slug]
 *
 * Dual-mode:
 *   (1) If the slug matches a Phase-7 district in the sealed registry
 *       `CITY_DISTRICTS`, render the new `<DistrictView>` — one or more
 *       8-storefront grids, one per virtual street.
 *   (2) Otherwise, fall back to the legacy `<CityEnvironmentView>` so
 *       existing slugs (e.g. 'beauty-barber' seed env) keep working
 *       while HQ curates registry-driven districts behind them.
 */
import CityEnvironmentView from '@/components/nex-city/CityEnvironmentView';
import DistrictView from '@/components/nex-city/DistrictView';
import { getDistrictBySlug } from '@/lib/nex-city/districts';

export const dynamic = 'force-dynamic';

export default async function CityDistrictPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const district = getDistrictBySlug(slug);
  if (district) return <DistrictView district={district} />;
  return <CityEnvironmentView slug={slug} />;
}
