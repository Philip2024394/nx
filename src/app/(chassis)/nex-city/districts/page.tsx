/**
 * /nex-city/districts — the seven sealed Shopping Districts.
 *
 * Doctrine:
 *   • The seven districts are a static registry, not DB content. This
 *     page renders them as navigation, not as an editorial feed.
 *   • A district with zero published streets still appears — the user
 *     will land on an honest "HQ is curating" page if they tap through.
 *     We refuse to hide a district to disguise the empty state.
 */
import Link from 'next/link';
import { CITY_DISTRICTS } from '@/lib/nex-city/districts';
import DistrictGlyph from '@/components/nex-city/DistrictGlyph';
import CityMapButton from '@/components/nex-city/CityMapButton';

export const dynamic = 'force-dynamic';

export default function DistrictsIndexPage() {
  return (
    <div className="flex h-full w-full flex-col overflow-y-auto bg-gradient-to-b from-slate-900 via-slate-900 to-black p-4 text-white">
      <header className="mb-4 text-center">
        <h1 className="text-xl font-semibold">Shopping Districts</h1>
        <p className="mt-1 text-xs text-white/75">
          Seven specialist districts — choose where to explore.
        </p>
        <div className="mt-3 flex justify-center">
          <CityMapButton />
        </div>
      </header>

      <div className="mx-auto w-full max-w-md">
        <form action="/nex-city/search" method="GET" className="mb-4">
          <label className="sr-only" htmlFor="q">
            Search NEX City
          </label>
          <div className="flex items-center gap-2 rounded-full bg-black/50 px-3 py-2 ring-1 ring-white/20 backdrop-blur-sm">
            <SearchIcon />
            <input
              id="q"
              name="q"
              type="search"
              placeholder="Search (e.g. scaffolding belts)"
              className="flex-1 bg-transparent text-sm text-white placeholder:text-white/50 focus:outline-none"
            />
            <button
              type="submit"
              className="rounded-full bg-orange-500 px-3 py-1 text-xs font-semibold text-white hover:brightness-110"
            >
              Find
            </button>
          </div>
        </form>

        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {CITY_DISTRICTS.map((d) => (
            <li key={d.id}>
              <Link
                href={`/nex-city/district/${d.slug}`}
                className="group flex h-28 flex-col items-center justify-center gap-1 rounded-2xl bg-black/55 p-2 text-center ring-1 ring-orange-400/30 backdrop-blur-sm transition hover:bg-black/70 hover:ring-orange-300/60"
              >
                <span aria-hidden="true" className="text-orange-300">
                  <DistrictGlyph hint={d.iconHint} />
                </span>
                <p className="text-[11px] font-semibold leading-tight text-white">
                  {d.label}
                </p>
                <p className="text-[9px] leading-tight text-white/60">
                  {d.seoDescription.slice(0, 60)}
                  {d.seoDescription.length > 60 ? '…' : ''}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function SearchIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4 text-white/60"
      aria-hidden="true"
    >
      <circle cx="11" cy="11" r="7" />
      <path d="M21 21l-4.3-4.3" />
    </svg>
  );
}

