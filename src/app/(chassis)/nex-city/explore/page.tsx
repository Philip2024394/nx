/**
 * Explore City — illustrative, immersive mode.
 *
 * Visual language (owner directive 2027-01-01): matches the rest of the
 * NX app — stormy wallpaper + dark scrim, orange brand accents, dark
 * glossy ring-orange cards. Every city-area card renders at the SAME
 * size in a 2-column grid across every section so the page reads as
 * one uniform catalogue rather than a patchwork of horizontal scrollers.
 *
 * Header: back-to-city-home button on the left + NEX brand tile + a
 * directory-shortcut button (routes to `/nex-directory`) on the right —
 * the same composition as Settings / Support so the chrome is
 * consistent across every chassis surface under the shared footer.
 *
 * Wallpaper-to-footer-edge rule — see memory
 * `feedback_nx_wallpaper_to_footer_edge_rule.md`:
 *   • root uses `min-h-screen sm:min-h-full`
 *   • wallpaper painted as a stacked background-image on the root
 *   • inner content column gets `pb-28` to clear the fixed GlobalFooter
 *
 * Phase 3 ships a category-grouped tour of the published environments.
 * The Real Map mode lives at `/nex-city/map` (Phase 4, Leaflet + OSM).
 */
import Link from 'next/link';
import { cookies } from 'next/headers';
import {
  getAsset,
  listEnvironments,
} from '@/lib/nex-city/store';
import { seedNexCity } from '@/lib/nex-city/seed';
import type {
  CityEnvironment,
  EnvironmentCategory,
} from '@/lib/nex-city/types';
import {
  CITY_COUNTRY_COOKIE,
  resolveCityCountry,
} from '@/lib/nex-city/country';
import { findCountry } from '@/lib/countries';
import {
  DEFAULT_NEARBY_RADIUS_KM,
  listNearbyApprovedShops,
} from '@/lib/nex-city/nearby';
import { formatKm } from '@/lib/nex-city/distance';
import CityExperienceCrossNav from '@/components/nex-city/CityExperienceCrossNav';

export const dynamic = 'force-dynamic';

interface ExploreCityPageProps {
  searchParams: Promise<{
    nearby?: string | string[];
    lat?: string | string[];
    lng?: string | string[];
    country?: string | string[];
  }>;
}

function firstParam(v: string | string[] | undefined): string | undefined {
  if (Array.isArray(v)) return v[0];
  return v;
}

function parseCoord(raw: string | undefined): number | null {
  if (!raw) return null;
  const n = Number(raw);
  if (!isFinite(n)) return null;
  return n;
}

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

export default async function ExploreCityPage({
  searchParams,
}: ExploreCityPageProps) {
  const sp = await searchParams;
  const nearbyFlag = firstParam(sp.nearby) === '1';
  const lat = parseCoord(firstParam(sp.lat));
  const lng = parseCoord(firstParam(sp.lng));

  const cookieStore = await cookies();
  const activeCountry = resolveCityCountry(
    firstParam(sp.country),
    cookieStore.get(CITY_COUNTRY_COOKIE)?.value,
  );
  const activeCountryName =
    findCountry(activeCountry)?.name ?? activeCountry;

  // Nearby mode — sealed 2027-01-02. Visitor pressed "Set my location"
  // in ExploreNearbyLauncher, the browser granted permission, and we
  // were handed a verified coordinate. Render approved placements
  // within 25 km, nearest first, in the active country.
  if (nearbyFlag && lat != null && lng != null) {
    const shops = await listNearbyApprovedShops(
      { lat, lon: lng },
      {
        country: activeCountry,
        radiusKm: DEFAULT_NEARBY_RADIUS_KM,
      },
    );
    return (
      <NearbyView
        shops={shops}
        activeCountryName={activeCountryName}
        radiusKm={DEFAULT_NEARBY_RADIUS_KM}
      />
    );
  }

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
    <div
      className="relative min-h-screen w-full text-white sm:min-h-full"
      style={{
        backgroundImage:
          "linear-gradient(to bottom, rgba(0,0,0,0.45), rgba(0,0,0,0.45) 50%, rgba(0,0,0,0.75)), url('/nex-wallpaper-stormy.png')",
        backgroundSize: 'cover, cover',
        backgroundPosition: 'center, center',
        backgroundRepeat: 'no-repeat, no-repeat',
      }}
    >
      <div className="relative mx-auto flex w-full max-w-md flex-col gap-4 px-5 pt-5 pb-28">
        {/* ─── Header: back + brand + directory ────────────────────── */}
        <header className="flex items-center gap-3">
          <Link
            href="/nex-city"
            aria-label="Back to NEX City"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-black/55 text-white/85 ring-1 ring-inset ring-orange-400/40 shadow-[0_4px_14px_rgba(255,120,30,0.25)] transition-colors hover:bg-black/75 hover:text-white"
          >
            <BackIcon />
          </Link>
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <span
              aria-hidden="true"
              className="grid h-9 w-9 shrink-0 place-items-center rounded-2xl text-[15px] font-black text-white shadow-[0_6px_18px_rgba(255,120,30,0.4)] ring-1 ring-inset ring-orange-300/40"
              style={{
                backgroundImage:
                  'linear-gradient(135deg, #ff9a3c 0%, #ff5a00 100%)',
              }}
            >
              N
            </span>
            <div className="min-w-0 leading-tight">
              <div className="truncate text-[14px] font-black tracking-wide text-white">
                NEX City
              </div>
              <div className="truncate text-[10px] text-white/65">
                Wander the districts
              </div>
            </div>
          </div>
          <Link
            href="/nex-directory"
            aria-label="Open NEX Directory"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-black/55 text-white/85 ring-1 ring-inset ring-orange-400/40 shadow-[0_4px_14px_rgba(255,120,30,0.25)] transition-colors hover:bg-black/75 hover:text-white"
          >
            <DirectoryIcon />
          </Link>
        </header>

        {/* ─── Experience B → A toggle (sealed 2027-01-02) ─────────── */}
        <CityExperienceCrossNav
          productGridHref="/nex-city/search"
          contextLabel="all NEX shops"
        />

        {/* ─── Hero title block ───────────────────────────────────── */}
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-orange-300/90">
            Explore City
          </p>
          <h1 className="mt-1 text-[22px] font-extrabold tracking-tight text-white">
            Wander NEX City
          </h1>
          <p className="mt-1 text-[12px] text-white/70">
            Illustrative backgrounds — not a real map. Jump to{' '}
            <Link
              href="/nex-city/map"
              className="font-semibold text-orange-300 underline hover:text-orange-200"
            >
              Real Map
            </Link>{' '}
            for verified locations.
          </p>
        </div>

        {/* ─── Sections — one 2-column grid per category, all cards
             same size across every section ─────────────────────────── */}
        {CATEGORY_ORDER.map((c) => {
          const list = grouped[c];
          if (list.length === 0) return null;
          return (
            <section key={c} className="flex flex-col gap-2">
              <h2 className="px-1 text-[11px] font-semibold uppercase tracking-wide text-orange-300/90">
                {categoryLabel(c)}
              </h2>
              <ul className="grid grid-cols-2 gap-3">
                {list.map((e) => {
                  const thumb = thumbs.get(e.id);
                  return (
                    <li key={e.id}>
                      <Link
                        href={routeFor(e)}
                        className="group flex h-full flex-col overflow-hidden rounded-2xl bg-black/55 ring-1 ring-inset ring-orange-400/30 transition-colors hover:bg-black/75 hover:ring-orange-400/60"
                      >
                        <div className="relative aspect-[4/3] w-full overflow-hidden">
                          {thumb ? (
                            <div
                              aria-hidden="true"
                              className="absolute inset-0 transition-transform duration-500 group-hover:scale-[1.04]"
                              style={{
                                backgroundImage: `url(${thumb})`,
                                backgroundSize: 'cover',
                                backgroundPosition: 'center',
                              }}
                            />
                          ) : (
                            <div className="absolute inset-0 bg-gradient-to-br from-orange-500/25 via-rose-500/10 to-transparent" />
                          )}
                          <div
                            aria-hidden="true"
                            className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent"
                          />
                        </div>
                        <div className="flex flex-1 items-center justify-between gap-2 px-3 py-2">
                          <p className="line-clamp-2 min-h-[2.2em] text-[12px] font-bold leading-tight text-white">
                            {e.name}
                          </p>
                          <span className="shrink-0 text-orange-300 transition-transform group-hover:translate-x-0.5">
                            <ChevronRight />
                          </span>
                        </div>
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

/* ────────────────────────────────────────────────────────────────── *
 * Nearby view — sealed 2027-01-02                                    *
 *                                                                    *
 * Rendered when the visitor arrives via ExploreNearbyLauncher with a *
 * verified browser coordinate. Lists approved placements within the  *
 * sealed radius (25 km) in the active country, sorted nearest first. *
 * Honest empty state when zero sellers are within range — NEX never  *
 * invents a seller (§5 doctrine).                                    *
 * ────────────────────────────────────────────────────────────────── */

function NearbyView({
  shops,
  activeCountryName,
  radiusKm,
}: {
  shops: Awaited<ReturnType<typeof listNearbyApprovedShops>>;
  activeCountryName: string;
  radiusKm: number;
}) {
  return (
    <div
      className="relative min-h-screen w-full text-white sm:min-h-full"
      style={{
        backgroundImage:
          "linear-gradient(to bottom, rgba(0,0,0,0.45), rgba(0,0,0,0.45) 50%, rgba(0,0,0,0.75)), url('/nex-wallpaper-stormy.png')",
        backgroundSize: 'cover, cover',
        backgroundPosition: 'center, center',
        backgroundRepeat: 'no-repeat, no-repeat',
      }}
    >
      <div className="relative mx-auto flex w-full max-w-md flex-col gap-4 px-5 pt-5 pb-28">
        <header className="flex items-center gap-3">
          <Link
            href="/nex-city"
            aria-label="Back to NEX City"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-black/55 text-white/85 ring-1 ring-inset ring-orange-400/40 shadow-[0_4px_14px_rgba(255,120,30,0.25)] transition-colors hover:bg-black/75 hover:text-white"
          >
            <BackIcon />
          </Link>
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <span
              aria-hidden="true"
              className="grid h-9 w-9 shrink-0 place-items-center rounded-2xl text-[15px] font-black text-white shadow-[0_6px_18px_rgba(255,120,30,0.4)] ring-1 ring-inset ring-orange-300/40"
              style={{
                backgroundImage:
                  'linear-gradient(135deg, #ff9a3c 0%, #ff5a00 100%)',
              }}
            >
              N
            </span>
            <div className="min-w-0 leading-tight">
              <div className="truncate text-[14px] font-black tracking-wide text-white">
                Nearby
              </div>
              <div className="truncate text-[10px] text-white/65">
                Within {radiusKm} km in {activeCountryName}
              </div>
            </div>
          </div>
          <Link
            href="/nex-city/explore"
            aria-label="Switch to browse all environments"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-black/55 text-white/85 ring-1 ring-inset ring-orange-400/40 shadow-[0_4px_14px_rgba(255,120,30,0.25)] transition-colors hover:bg-black/75 hover:text-white"
          >
            <DirectoryIcon />
          </Link>
        </header>

        {/* ─── Experience B → A toggle (sealed 2027-01-02) ─────────── */}
        <CityExperienceCrossNav
          productGridHref="/nex-city/search"
          contextLabel={`nearby · ${radiusKm} km`}
        />

        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-orange-300/90">
            Explore Nearby
          </p>
          <h1 className="mt-1 text-[22px] font-extrabold tracking-tight text-white">
            {shops.length === 0
              ? `No approved sellers within ${radiusKm} km`
              : `${shops.length} seller${shops.length === 1 ? '' : 's'} nearby`}
          </h1>
          <p className="mt-1 text-[12px] text-white/70">
            {shops.length === 0
              ? `NEX won't invent sellers to fill this list. Try `
              : `Sorted nearest first. `}
            <Link
              href="/nex-city/districts"
              className="font-semibold text-orange-300 underline hover:text-orange-200"
            >
              Browse districts
            </Link>{' '}
            {shops.length === 0
              ? 'to wander a curated street instead.'
              : 'to wander a curated street.'}
          </p>
        </div>

        {shops.length > 0 && (
          <ul className="flex flex-col gap-2">
            {shops.map((s) => {
              const card = (
                <div className="flex items-center gap-3 rounded-2xl bg-black/55 p-3 ring-1 ring-inset ring-orange-400/30 transition-colors hover:bg-black/75 hover:ring-orange-400/60">
                  <span
                    aria-hidden="true"
                    className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-orange-500/20 text-orange-300 ring-1 ring-inset ring-orange-400/40"
                  >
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
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-bold leading-tight text-white">
                      {s.business.displayName}
                    </p>
                    <p className="truncate text-[11px] text-white/65">
                      {formatKm(s.distanceKm)} away
                      {s.placement.locationVerified ? ' · verified' : ''}
                    </p>
                  </div>
                  {s.shopHref && (
                    <span className="shrink-0 text-orange-300">
                      <ChevronRight />
                    </span>
                  )}
                </div>
              );
              return (
                <li key={s.placement.id}>
                  {s.shopHref ? (
                    <Link href={s.shopHref} className="block">
                      {card}
                    </Link>
                  ) : (
                    card
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

/* ────────────────────────────────────────────────────────────────── *
 * Icons                                                              *
 * ────────────────────────────────────────────────────────────────── */

function BackIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M15 18l-6-6 6-6" />
    </svg>
  );
}

function DirectoryIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M8 2v4" />
      <path d="M16 2v4" />
      <path d="M3 10h18" />
      <path d="M8 14h4" />
      <path d="M8 18h8" />
    </svg>
  );
}

function ChevronRight() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M9 6l6 6-6 6" />
    </svg>
  );
}
