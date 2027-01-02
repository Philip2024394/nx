/**
 * DistrictView — Phase 7 district destination.
 *
 * Server component. Given a district slug from the sealed registry
 * (`CITY_DISTRICTS`), resolves every published virtual street inside it
 * and renders each as an 8-storefront grid.
 *
 * Doctrine:
 *   • District is a static constant. Streets are DB-backed. Slots are
 *     filled by REAL approved placements joined to REAL NEX users.
 *   • When the district has zero streets OR zero approved placements,
 *     we render an honest empty state — never a filler demo.
 *   • The environment's platform-owned chrome is used as the backdrop.
 *     The merchant's own Sample-2 background is NEVER used here.
 */
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { getUser, listProductsByShop } from '@/lib/data/store';
import {
  getAsset,
  getEnvironment,
  listPlacements,
  listStreets,
} from '@/lib/nex-city/store';
import type { CityDistrict } from '@/lib/nex-city/districts';
import { toStreetStop, type StreetStop } from './street-stop';
import CityEnvironmentFrame from './CityEnvironmentFrame';
import StorefrontGrid from './StorefrontGrid';
import CityMapButton from './CityMapButton';
import CityExperienceCrossNav from './CityExperienceCrossNav';

export interface DistrictViewProps {
  district: CityDistrict;
}

export default async function DistrictView({ district }: DistrictViewProps) {
  const streets = await listStreets({
    districtSlug: district.slug,
    publishedOnly: true,
  });

  if (streets.length === 0) {
    // District defined but HQ hasn't curated any streets yet. The seven
    // districts are doctrine; their interiors are content. Empty state
    // is honest.
    return (
      <div className="flex flex-col gap-3">
        <div className="flex flex-col items-center gap-2 pt-2">
          <CityMapButton />
          <CityExperienceCrossNav
            productGridHref={`/nex-city/search?q=${encodeURIComponent(district.label)}`}
            contextLabel={district.label}
          />
        </div>
        <EmptyDistrict district={district} />
      </div>
    );
  }

  // Resolve every street in sequence. Streets share environments in
  // many cases (one backdrop → many streets), so we cache assets.
  const assetCache = new Map<string, Awaited<ReturnType<typeof getAsset>>>();
  async function cachedAsset(id: string) {
    if (assetCache.has(id)) return assetCache.get(id)!;
    const a = await getAsset(id);
    assetCache.set(id, a);
    return a;
  }

  const rendered = [];
  for (const street of streets) {
    const env = await getEnvironment(street.environmentId);
    if (!env || !env.isPublished) continue;
    const [bg, hero] = await Promise.all([
      cachedAsset(env.backgroundAssetId),
      cachedAsset(env.heroAssetId),
    ]);

    const placements = await listPlacements({
      streetId: street.id,
      approvedOnly: true,
    });
    placements.sort(
      (a, b) =>
        (a.slotIndex ?? Number.POSITIVE_INFINITY) -
        (b.slotIndex ?? Number.POSITIVE_INFINITY),
    );

    const stops: StreetStop[] = [];
    for (const p of placements) {
      const user = await getUser(p.businessId);
      if (!user) continue;
      const products = await listProductsByShop(p.businessId);
      stops.push(toStreetStop(p.id, p.businessId, user, products));
    }

    rendered.push(
      <CityEnvironmentFrame
        key={street.id}
        environment={env}
        backgroundAsset={bg}
        heroAsset={hero}
        subtitle={`${district.label} · ${street.label}`}
      >
        <h2 className="mt-1 mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-white/70">
          {street.label}
        </h2>
        <StorefrontGrid
          stops={stops}
          slotCount={street.slotCount}
          districtSlug={district.slug}
          streetSlug={street.slug}
        />
      </CityEnvironmentFrame>,
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Owner-sealed: small "VIEW CITY MAP" pill at the top of the
          storefront grid so visitors can switch to the aerial without
          losing their place (browser back returns here).
          Sealed 2027-01-02: sibling "View as product grid" pill lets
          the visitor switch into Experience A for the same district. */}
      <div className="flex flex-col items-center gap-2 pt-2">
        <CityMapButton />
        <CityExperienceCrossNav
          productGridHref={`/nex-city/search?q=${encodeURIComponent(district.label)}`}
          contextLabel={district.label}
        />
      </div>
      {rendered.length === 0 ? <EmptyDistrict district={district} /> : rendered}
    </div>
  );
}

function EmptyDistrict({ district }: { district: CityDistrict }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center text-white">
      <h1 className="text-xl font-semibold">{district.label}</h1>
      <p className="max-w-sm text-sm text-white/80">
        {district.seoDescription}
      </p>
      <p className="rounded-xl bg-black/50 px-3 py-2 text-xs text-white/85 ring-1 ring-white/15">
        NEX HQ is curating this district. When a virtual street opens
        here, you'll see eight storefronts — real businesses only, never
        invented fillers.
      </p>
      <Link
        href="/nex-city"
        className="mt-2 inline-flex items-center gap-1 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-white ring-1 ring-white/15 hover:bg-white/20"
      >
        Back to NEX City
      </Link>
    </div>
  );
}
