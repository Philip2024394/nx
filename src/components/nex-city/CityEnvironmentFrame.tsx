/**
 * CityEnvironmentFrame — the single component that renders NEX City
 * chrome. It reads ONLY platform-owned assets (via CityEnvironment +
 * CityAsset) and NEVER reads any business-owned background field.
 *
 * Doctrine contract (sealed 2027-01-01):
 *   Sample 2 = business-controlled identity.
 *   NEX City = platform-controlled shared world.
 *
 * That contract is enforced here by:
 *   • props limited to city-owned records;
 *   • `displayContext: 'nex_city'` context published to descendants so
 *     merchant cards know to render logo/photos only;
 *   • no imports from `@/lib/sample-2/*` (business identity surface);
 *   • no escape hatch to override the background from a child.
 *
 * Any render of a city page MUST pass through this frame. If a surface
 * needs a different background, author a new CityEnvironment row —
 * never a component prop.
 */
import type { ReactNode } from 'react';
import type { CityAsset, CityEnvironment } from '@/lib/nex-city/types';
import {
  CityDisplayContextProvider,
  type CityDisplayContext,
} from './CityDisplayContext';

export interface CityEnvironmentFrameProps {
  environment: CityEnvironment;
  backgroundAsset: CityAsset | null;
  heroAsset: CityAsset | null;
  children: ReactNode;
  /**
   * Optional sub-title shown above the children. Purely presentational
   * — never sourced from a business record.
   */
  subtitle?: string;
}

const CITY_CONTEXT: CityDisplayContext = {
  displayContext: 'nex_city',
  environmentId: '',
  environmentSlug: '',
};

export default function CityEnvironmentFrame({
  environment,
  backgroundAsset,
  heroAsset,
  children,
  subtitle,
}: CityEnvironmentFrameProps) {
  // The context a descendant merchant card reads to know it is being
  // rendered inside NEX City (and therefore MUST NOT paint the
  // business's own background).
  const ctx: CityDisplayContext = {
    ...CITY_CONTEXT,
    environmentId: environment.id,
    environmentSlug: environment.slug,
  };

  const backgroundUrl = backgroundAsset?.url ?? null;
  const heroUrl = heroAsset?.url ?? null;

  return (
    <CityDisplayContextProvider value={ctx}>
      <section
        className="relative flex h-full min-h-full w-full flex-col overflow-hidden"
        data-nex-city-environment={environment.slug}
        aria-label={environment.name}
      >
        {/* Background — platform-owned, never a business image. */}
        {backgroundUrl && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              backgroundImage: `url(${backgroundUrl})`,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
            }}
          />
        )}
        {/* Scrim — preserves legibility over any seed image. */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/35 via-black/15 to-black/55"
        />

        {/* Foreground content. */}
        <div className="relative z-10 flex h-full flex-col">
          <header className="px-4 pb-2 pt-5">
            <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-orange-200/90">
              {categoryLabel(environment.category)}
            </p>
            <h1 className="mt-1 text-xl font-semibold text-white drop-shadow">
              {environment.name}
            </h1>
            {subtitle ? (
              <p className="mt-0.5 text-sm text-white/80">{subtitle}</p>
            ) : (
              <p className="mt-0.5 text-sm text-white/80">
                {environment.description}
              </p>
            )}
            {/* Hero strip — compact so it doesn't fight the merchants. */}
            {heroUrl && (
              <div className="mt-3 h-24 w-full overflow-hidden rounded-xl ring-1 ring-white/10">
                <div
                  aria-hidden="true"
                  className="h-full w-full"
                  style={{
                    backgroundImage: `url(${heroUrl})`,
                    backgroundSize: 'cover',
                    backgroundPosition: 'center',
                  }}
                />
              </div>
            )}
          </header>
          <div className="flex-1 overflow-y-auto px-4 pb-24 pt-2">
            {children}
          </div>
        </div>
      </section>
    </CityDisplayContextProvider>
  );
}

function categoryLabel(c: CityEnvironment['category']): string {
  switch (c) {
    case 'city_street':
      return 'City Street';
    case 'shopping_district':
      return 'Shopping District';
    case 'shopping_mall':
      return 'Shopping Mall';
    case 'neighbourhood':
      return 'Neighbourhood';
    case 'special_district':
      return 'Special District';
  }
}
