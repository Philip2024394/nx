/**
 * /nex-city/search?q=...
 *
 * Phase-7 keyword router. Resolves a raw query to a district slug using
 * the sealed keyword table in `districts.ts`. On confident match,
 * redirects to the district destination. On ambiguous or empty match,
 * renders a guidance page that lets the user pick a district manually.
 *
 * NEX City does NOT yet have a product-level search index — that lands
 * in Phase 9. Honest UX in the meantime: route by intent, not invented
 * product hits.
 */
import { redirect } from 'next/navigation';
import Link from 'next/link';
import {
  CITY_DISTRICTS,
  routeQueryToDistrict,
} from '@/lib/nex-city/districts';

export const dynamic = 'force-dynamic';

export default async function NexCitySearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[] }>;
}) {
  const raw = (await searchParams).q;
  const q = Array.isArray(raw) ? raw[0] ?? '' : raw ?? '';
  const match = q ? routeQueryToDistrict(q) : null;

  if (match) {
    redirect(`/nex-city/district/${match}?q=${encodeURIComponent(q)}`);
  }

  return (
    <div className="flex h-full w-full flex-col items-center bg-gradient-to-b from-slate-900 via-slate-900 to-black p-4 text-white">
      <h1 className="text-lg font-semibold">Search NEX City</h1>
      <p className="mt-1 text-center text-xs text-white/70">
        {q ? (
          <>
            We couldn&apos;t match <span className="text-white">&ldquo;{q}&rdquo;</span> to
            one of our seven districts with confidence.
          </>
        ) : (
          <>Try a product (&ldquo;scaffolding belts&rdquo;) or a district name.</>
        )}
      </p>

      <form action="/nex-city/search" method="GET" className="mt-4 w-full max-w-md">
        <div className="flex items-center gap-2 rounded-full bg-black/50 px-3 py-2 ring-1 ring-white/20 backdrop-blur-sm">
          <input
            id="q"
            name="q"
            type="search"
            defaultValue={q}
            placeholder="Search NEX City"
            className="flex-1 bg-transparent text-sm text-white placeholder:text-white/50 focus:outline-none"
            autoFocus
          />
          <button
            type="submit"
            className="rounded-full bg-orange-500 px-3 py-1 text-xs font-semibold text-white hover:brightness-110"
          >
            Find
          </button>
        </div>
      </form>

      <p className="mt-6 text-[10px] uppercase tracking-[0.14em] text-white/55">
        Or pick a district
      </p>
      <ul className="mt-2 grid w-full max-w-md grid-cols-2 gap-2 sm:grid-cols-3">
        {CITY_DISTRICTS.map((d) => (
          <li key={d.id}>
            <Link
              href={`/nex-city/district/${d.slug}`}
              className="flex h-14 items-center justify-center rounded-xl bg-black/50 px-2 text-center text-[11px] font-semibold text-white ring-1 ring-orange-400/30 hover:bg-black/70"
            >
              {d.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
