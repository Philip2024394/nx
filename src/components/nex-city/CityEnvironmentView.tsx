/**
 * CityEnvironmentView — server component that looks up an environment
 * by slug, resolves its assets and approved placements, and renders
 * the shared `<CityEnvironmentFrame>` + merchant list.
 *
 * The four sub-routes (street / district / mall / neighbourhood) all
 * defer to this component. That keeps the doctrine contract (one
 * frame, one source of truth for backgrounds) centralised.
 */
import { notFound } from 'next/navigation';
import {
  getAsset,
  getEnvironmentBySlug,
  listPlacements,
} from '@/lib/nex-city/store';
import type { EnvironmentCategory } from '@/lib/nex-city/types';
import CityEnvironmentFrame from './CityEnvironmentFrame';
import CityExperienceCrossNav from './CityExperienceCrossNav';
import CityMerchantCard, { type CityMerchantView } from './CityMerchantCard';

export interface CityEnvironmentViewProps {
  slug: string;
  expectedCategory?: EnvironmentCategory;
}

export default async function CityEnvironmentView({
  slug,
  expectedCategory,
}: CityEnvironmentViewProps) {
  const env = await getEnvironmentBySlug(slug);
  if (!env) notFound();
  if (expectedCategory && env.category !== expectedCategory) {
    // Wrong sub-route for this slug — fail closed so URLs stay honest.
    notFound();
  }
  if (!env.isPublished) notFound();

  const [bg, hero, placements] = await Promise.all([
    getAsset(env.backgroundAssetId),
    getAsset(env.heroAssetId),
    listPlacements({ environmentId: env.id, approvedOnly: true }),
  ]);

  // Phase 2.a ships with zero seed placements — the list is empty until
  // HQ approves a real business in Phase 8. Render an honest empty
  // state rather than filler cards (§5/§6/§11).
  const merchants: Array<{ view: CityMerchantView; placementId: string }> = [];

  return (
    <CityEnvironmentFrame
      environment={env}
      backgroundAsset={bg}
      heroAsset={hero}
    >
      {/* Sealed 2027-01-02: Experience-B → Experience-A toggle. */}
      <div className="mb-2 flex justify-center">
        <CityExperienceCrossNav
          productGridHref={`/nex-city/search?q=${encodeURIComponent(env.name)}`}
          contextLabel={env.name}
        />
      </div>
      {merchants.length === 0 ? (
        <p className="mt-2 rounded-xl bg-black/30 p-4 text-sm text-white/80 ring-1 ring-white/10">
          No verified businesses placed here yet. NEX HQ is adding
          merchants — check back soon.
        </p>
      ) : (
        <ul className="grid grid-cols-1 gap-2">
          {placements.map((p) => {
            const m = merchants.find((x) => x.placementId === p.id);
            if (!m) return null;
            return (
              <li key={p.id}>
                <CityMerchantCard merchant={m.view} placement={p} />
              </li>
            );
          })}
        </ul>
      )}
    </CityEnvironmentFrame>
  );
}
