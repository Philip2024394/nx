/**
 * /nex-city/aerial — the AERIAL CITY MAP.
 *
 * Owner-sealed shape (2027-01-01):
 *   • A stylised bird's-eye view of the virtual NEX City. Seven
 *     districts rendered as illustrative tiles — NOT as a geographic
 *     map. The aerial is a navigational overview; it does not claim
 *     that districts have real-world coordinates.
 *   • For every district, we show an honest count of virtual streets
 *     and approved storefronts. Empty districts are not hidden — they
 *     render with "HQ is curating" so the visitor sees the full shape
 *     of the city (doctrine §5 honesty).
 *   • The aerial is the MIDDLE view in the three-view journey:
 *       1. Storefront grid (district entrance)
 *       2. Aerial (this page) — where you are + where else to go
 *       3. Street view (walking interactive prototype)
 *     The real-geographic Leaflet map is a SEPARATE surface reached by
 *     the "See real business locations" link at the bottom; they must
 *     not be conflated (§5/§11).
 */
import Link from 'next/link';
import DistrictGlyph from '@/components/nex-city/DistrictGlyph';
import { CITY_DISTRICTS } from '@/lib/nex-city/districts';
import { listPlacements, listStreets } from '@/lib/nex-city/store';
import { seedNexCity } from '@/lib/nex-city/seed';

export const dynamic = 'force-dynamic';

interface DistrictAerialStat {
  slug: string;
  streets: number;
  shops: number;
}

export default async function AerialCityPage() {
  // Idempotent seed so fresh dev clones don't land on an empty
  // aerial. Mirror of /nex-city/page.tsx.
  let streets = await listStreets({ publishedOnly: true });
  if (streets.length === 0) {
    await seedNexCity();
    streets = await listStreets({ publishedOnly: true });
  }
  const approved = await listPlacements({ approvedOnly: true });

  // Per-district counts.
  const stats = new Map<string, DistrictAerialStat>();
  for (const d of CITY_DISTRICTS) {
    stats.set(d.slug, { slug: d.slug, streets: 0, shops: 0 });
  }
  for (const s of streets) {
    const stat = stats.get(s.districtSlug);
    if (stat) stat.streets += 1;
  }
  const streetById = new Map(streets.map((s) => [s.id, s]));
  for (const p of approved) {
    if (!p.streetId) continue;
    const street = streetById.get(p.streetId);
    if (!street) continue;
    const stat = stats.get(street.districtSlug);
    if (stat) stat.shops += 1;
  }

  const totalShops = Array.from(stats.values()).reduce(
    (acc, s) => acc + s.shops,
    0,
  );

  return (
    <div className="flex h-full w-full flex-col overflow-y-auto bg-gradient-to-b from-slate-950 via-slate-900 to-black p-4 text-white">
      {/* Header */}
      <header className="mb-3 flex items-center justify-between">
        <Link
          href="/nex-city/districts"
          className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-medium text-white ring-1 ring-white/15 hover:bg-white/20"
          aria-label="Back to Shopping Districts"
        >
          <BackIcon />
          Districts
        </Link>
        <h1 className="text-sm font-semibold">
          NEX City <span className="text-white/60">· Aerial view</span>
        </h1>
        <div className="w-16" /> {/* spacer to balance header flex */}
      </header>

      {/* Honesty banner — sealed doctrine §5/§11: the aerial is
          illustrative, not geographic. */}
      <div className="mx-auto mb-3 max-w-md rounded-xl border border-orange-400/25 bg-orange-400/10 px-3 py-2 text-center">
        <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-orange-200">
          Illustrative layout
        </p>
        <p className="mt-0.5 text-[10px] leading-snug text-white/75">
          This aerial is a virtual city. Districts don't share a real
          street. For actual business addresses, see the{' '}
          <Link
            href="/nex-city/map"
            className="underline decoration-orange-300/70 underline-offset-2 hover:text-orange-100"
          >
            real-location map
          </Link>
          .
        </p>
      </div>

      {/* Aerial grid — 2 cols on mobile, 4 cols on ≥sm. Tiles are
          stylised blocks, not geographic shapes. */}
      <div className="mx-auto w-full max-w-lg">
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {CITY_DISTRICTS.map((d) => {
            const stat = stats.get(d.slug)!;
            return (
              <li key={d.id}>
                <Link
                  href={`/nex-city/district/${d.slug}`}
                  className="group relative flex h-36 flex-col items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br from-slate-800/90 to-slate-900/90 p-2 text-center ring-1 ring-orange-400/30 shadow-lg transition hover:ring-orange-300/60"
                  aria-label={`${d.label}: ${stat.streets} streets, ${stat.shops} shops`}
                >
                  {/* Soft grid overlay — signals "block" not "region". */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 opacity-[0.06]"
                    style={{
                      backgroundImage:
                        'linear-gradient(to right, white 1px, transparent 1px), linear-gradient(to bottom, white 1px, transparent 1px)',
                      backgroundSize: '12px 12px',
                    }}
                  />
                  <span className="relative z-10 text-orange-300">
                    <DistrictGlyph hint={d.iconHint} className="h-8 w-8" />
                  </span>
                  <p className="relative z-10 mt-1.5 text-[11px] font-semibold leading-tight text-white">
                    {d.label}
                  </p>
                  <p className="relative z-10 mt-0.5 text-[9px] leading-tight text-white/65">
                    {stat.streets === 0
                      ? 'HQ curating'
                      : `${stat.streets} street${stat.streets === 1 ? '' : 's'} · ${stat.shops} shop${stat.shops === 1 ? '' : 's'}`}
                  </p>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>

      {/* Footer: summary + real-geo link */}
      <div className="mx-auto mt-4 flex max-w-lg items-center justify-between gap-3 rounded-xl bg-black/50 px-3 py-2 text-[11px] text-white/80 ring-1 ring-white/10">
        <span>
          <strong className="text-white">{CITY_DISTRICTS.length}</strong>{' '}
          districts · <strong className="text-white">{streets.length}</strong>{' '}
          streets · <strong className="text-white">{totalShops}</strong> shops
        </span>
        <Link
          href="/nex-city/map"
          className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[10px] font-semibold text-white ring-1 ring-white/15 hover:bg-white/20"
        >
          Real map
          <ArrowRightIcon />
        </Link>
      </div>

      {/* Experimental prototype discoverability — deliberately quiet and
          clearly labelled. The 3D prototype uses fictional demo data and
          must not be confused with the real districts above. */}
      <div className="mx-auto mt-3 max-w-lg text-center">
        <Link
          href="/nex-city/prototype"
          className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-400/5 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-amber-200 hover:bg-amber-400/10"
        >
          <span className="rounded bg-amber-400/20 px-1 py-0.5 text-[8px] font-bold tracking-widest text-amber-200">
            Experimental
          </span>
          Walk a prototype street
          <ArrowRightIcon />
        </Link>
        <p className="mt-1 text-[9px] leading-snug text-white/45">
          A demonstration 3D street with fictional businesses — separate from
          the real districts above.
        </p>
      </div>
    </div>
  );
}

function BackIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-3 w-3"
      aria-hidden="true"
    >
      <path d="M19 12H5M12 19l-7-7 7-7" />
    </svg>
  );
}

function ArrowRightIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-3 w-3"
      aria-hidden="true"
    >
      <path d="M5 12h14M13 5l7 7-7 7" />
    </svg>
  );
}
