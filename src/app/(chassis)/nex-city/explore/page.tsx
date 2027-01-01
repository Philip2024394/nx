/**
 * Explore City — illustrative, immersive mode.
 *
 * Phase 3 ships a simple category-grouped tour of the published
 * environments. The Real Map mode lives at `/nex-city/map` and is
 * staged for Phase 4 (Leaflet + OSM).
 */
import Link from 'next/link';
import {
  getAsset,
  listEnvironments,
} from '@/lib/nex-city/store';
import { seedNexCity } from '@/lib/nex-city/seed';
import type {
  CityEnvironment,
  EnvironmentCategory,
} from '@/lib/nex-city/types';

export const dynamic = 'force-dynamic';

const CATEGORY_ORDER: EnvironmentCategory[] = [
  'city_street',
  'shopping_district',
  'shopping_mall',
  'neighbourhood',
  'special_district',
];

function categoryLabel(c: EnvironmentCategory): string {
  switch (c) {
    case 'city_street':
      return 'City Streets';
    case 'shopping_district':
      return 'Shopping Districts';
    case 'shopping_mall':
      return 'Shopping Malls';
    case 'neighbourhood':
      return 'Neighbourhoods';
    case 'special_district':
      return 'Special Districts';
  }
}

function routeFor(e: CityEnvironment): string {
  switch (e.category) {
    case 'city_street':
      return `/nex-city/street/${e.slug}`;
    case 'shopping_district':
    case 'special_district':
      return `/nex-city/district/${e.slug}`;
    case 'shopping_mall':
      return `/nex-city/mall/${e.slug}`;
    case 'neighbourhood':
      return `/nex-city/neighbourhood/${e.slug}`;
  }
}

export default async function ExploreCityPage() {
  let envs = await listEnvironments({ publishedOnly: true });
  if (envs.length === 0) {
    await seedNexCity();
    envs = await listEnvironments({ publishedOnly: true });
  }

  // Resolve thumbs.
  const thumbs = new Map<string, string>();
  for (const e of envs) {
    const a = await getAsset(e.heroAssetId);
    if (a?.url) thumbs.set(e.id, a.url);
  }

  const grouped: Record<EnvironmentCategory, CityEnvironment[]> = {
    city_street: [],
    shopping_district: [],
    shopping_mall: [],
    neighbourhood: [],
    special_district: [],
  };
  for (const e of envs) grouped[e.category].push(e);

  return (
    <div className="relative flex h-full w-full flex-col bg-gradient-to-b from-[#0b0b0f] via-[#14141b] to-[#090910] text-white">
      <header className="px-4 pb-2 pt-5">
        <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-orange-200/90">
          Explore City
        </p>
        <h1 className="mt-1 text-xl font-semibold">Wander NEX City</h1>
        <p className="mt-0.5 text-sm text-white/75">
          Illustrative backgrounds — not a real map. Jump to Real Map from
          the city index for verified locations.
        </p>
      </header>

      <div className="flex-1 overflow-y-auto px-4 pb-24 pt-2">
        {CATEGORY_ORDER.map((c) => {
          const list = grouped[c];
          if (list.length === 0) return null;
          return (
            <section key={c} className="mb-5">
              <h2 className="mb-2 text-sm font-semibold text-white/85">
                {categoryLabel(c)}
              </h2>
              <ul className="flex snap-x gap-3 overflow-x-auto pb-1">
                {list.map((e) => {
                  const thumb = thumbs.get(e.id);
                  return (
                    <li key={e.id} className="snap-start">
                      <Link
                        href={routeFor(e)}
                        className="block w-40 overflow-hidden rounded-2xl bg-black/35 ring-1 ring-white/10 transition hover:ring-white/25"
                      >
                        <div className="relative h-24 w-full">
                          {thumb ? (
                            <div
                              aria-hidden="true"
                              className="absolute inset-0"
                              style={{
                                backgroundImage: `url(${thumb})`,
                                backgroundSize: 'cover',
                                backgroundPosition: 'center',
                              }}
                            />
                          ) : (
                            <div className="absolute inset-0 bg-gradient-to-br from-orange-500/20 via-rose-500/10 to-transparent" />
                          )}
                        </div>
                        <p className="p-2 text-xs font-semibold text-white">
                          {e.name}
                        </p>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
