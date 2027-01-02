/**
 * InteractiveStreetView — server component.
 *
 * Resolves an environment by slug, loads its approved placements, joins
 * each placement to a real NEX user + their real products, and hands the
 * resulting "street stops" to the client prototype <InteractiveStreet>.
 *
 * Doctrine (sealed 2027-01-01):
 *   • Only approved placements with a resolvable NEX user become stops.
 *     A placement pointing at a missing user is skipped — we NEVER
 *     invent a merchant to fill the street.
 *   • The storefront thumb comes from the merchant's OWN first-product
 *     image or logo. Nothing else.
 *   • The city chrome (background, hero, scrim) is resolved and handed
 *     to `<CityEnvironmentFrame>`; the merchant's own Sample 2
 *     background is NEVER used here — §2 preserved.
 */
import { notFound } from 'next/navigation';
import { getUser, listProductsByShop } from '@/lib/data/store';
import {
  getAsset,
  getEnvironmentBySlug,
  listPlacements,
} from '@/lib/nex-city/store';
import type { EnvironmentCategory } from '@/lib/nex-city/types';
import CityEnvironmentFrame from './CityEnvironmentFrame';
import CityExperienceCrossNav from './CityExperienceCrossNav';
import InteractiveStreet, {
  toStreetStop,
  type StreetStop,
} from './InteractiveStreet';

export interface InteractiveStreetViewProps {
  slug: string;
  expectedCategory?: EnvironmentCategory;
}

export default async function InteractiveStreetView({
  slug,
  expectedCategory,
}: InteractiveStreetViewProps) {
  const env = await getEnvironmentBySlug(slug);
  if (!env) notFound();
  if (expectedCategory && env.category !== expectedCategory) notFound();
  if (!env.isPublished) notFound();

  const [bg, hero, placements] = await Promise.all([
    getAsset(env.backgroundAssetId),
    getAsset(env.heroAssetId),
    listPlacements({ environmentId: env.id, approvedOnly: true }),
  ]);

  // Join placements against real NEX users + their real products. Skip
  // any placement whose user has been deleted or whose business has been
  // taken down — the street stays honest.
  const stops: StreetStop[] = [];
  for (const p of placements) {
    const user = await getUser(p.businessId);
    if (!user) continue;
    const products = await listProductsByShop(p.businessId);
    stops.push(toStreetStop(p.id, p.businessId, user, products));
  }

  return (
    <CityEnvironmentFrame
      environment={env}
      backgroundAsset={bg}
      heroAsset={hero}
      subtitle={
        stops.length === 0
          ? `${env.name} · awaiting verified merchants`
          : `${env.name} · ${stops.length} shop${stops.length === 1 ? '' : 's'}`
      }
    >
      {/* Sealed 2027-01-02: compact Experience-B → Experience-A toggle
          so a visitor walking the street can hop into the product grid
          for the same context without losing their place. */}
      <div className="mb-2 flex justify-center">
        <CityExperienceCrossNav
          productGridHref={`/nex-city/search?q=${encodeURIComponent(env.name)}`}
          contextLabel={env.name}
        />
      </div>
      <InteractiveStreet stops={stops} />
    </CityEnvironmentFrame>
  );
}
