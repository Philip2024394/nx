/**
 * /nex-city/search?q=…
 *
 * Owner directive 2027-01-01: render search results in the same
 * visual language as /nex-city/explore — stormy wallpaper, dark
 * glossy ring-orange cards, per-district sections, 2-column uniform
 * grid. Each card shows:
 *
 *   • Shop-front image (HQ-owned template asset when present; the
 *     merchant's first product image otherwise; gradient fallback
 *     when neither exists — never a fabricated stock photo).
 *   • Business display name (from the business row — never invented).
 *   • Open / Closed / Unknown badge (computeOpenStatus honest tri-state).
 *   • Km away (client-side, only when placement has real coords AND
 *     the visitor has granted geolocation; otherwise honest placeholder).
 *
 * Fallback path (no product hits): we still try the Phase-7 district
 * keyword router and surface the matched district as a prominent
 * "Closest district" card, plus the full seven-district grid below.
 * This preserves the earlier honest UX: an unknown query never lands
 * the visitor on a fake results page.
 */
import Link from 'next/link';
import { cookies } from 'next/headers';
import {
  CITY_DISTRICTS,
  routeQueryToDistrict,
  getDistrictBySlug,
} from '@/lib/nex-city/districts';
import { searchCityShops } from '@/lib/nex-city/product-search';
import {
  buildCityHitRows,
  groupRowsByDistrict,
} from '@/lib/nex-city/hit-row';
import CitySearchCommandBar from '@/components/nex-city/CitySearchCommandBar';
import CityShopResultCard from '@/components/nex-city/CityShopResultCard';
import DistrictGlyph from '@/components/nex-city/DistrictGlyph';
import {
  CITY_COUNTRY_COOKIE,
  resolveCityCountry,
} from '@/lib/nex-city/country';
import type { CommercialDestination } from '@/lib/commerce/eligibility';
import { channelLabel } from '@/lib/nex-city/channel-display';

export const dynamic = 'force-dynamic';

/**
 * Canonical channel parsing. Only the three marketplace channels exposed
 * by the home-page tiles are accepted. `find-local` stays on its own
 * geography-scoped route and is not selectable here.
 */
type SearchChannel = Exclude<CommercialDestination, 'find-local'>;
function parseChannel(
  raw: string | string[] | undefined,
): SearchChannel | null {
  const v = Array.isArray(raw) ? raw[0] : raw;
  switch (v) {
    case 'retail':
    case 'wholesale':
    case 'source':
      return v;
    default:
      return null;
  }
}

export default async function NexCitySearchPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string | string[];
    channel?: string | string[];
  }>;
}) {
  const sp = await searchParams;
  const raw = sp.q;
  const q = Array.isArray(raw) ? raw[0] ?? '' : raw ?? '';
  const channel = parseChannel(sp.channel);
  const cookieStore = await cookies();
  const country = resolveCityCountry(
    undefined,
    cookieStore.get(CITY_COUNTRY_COOKIE)?.value,
  );

  const hits = q
    ? await searchCityShops(q, {
        channel: channel ?? undefined,
        country,
      })
    : [];
  const allRows = await buildCityHitRows(hits);
  const grouped = groupRowsByDistrict(allRows);
  const districtsWithHits = [...grouped.keys()];

  // Cross-navigation — Experience B entry-point when at least one hit
  // sits in a real district. Picks the first district with hits so the
  // pill routes somewhere concrete, not a directory landing page.
  const firstDistrictWithHits = districtsWithHits.find(
    (slug) => slug !== '__other__',
  );

  // Keyword fallback — shown when product search produced zero hits or
  // as an extra "closest district" affordance on mixed-match queries.
  const closestDistrictSlug = q ? routeQueryToDistrict(q) : null;
  const closestDistrict = closestDistrictSlug
    ? getDistrictBySlug(closestDistrictSlug)
    : null;

  // Cross-nav Experience B target — sealed 2027-01-02. When the visitor
  // taps "View as shop fronts", route them to the first district that
  // has hits (the immersive equivalent of the current result set). Fall
  // back to the district keyword router, then to the generic explore.
  const shopFrontsHref = firstDistrictWithHits
    ? `/nex-city/district/${firstDistrictWithHits}`
    : closestDistrict
      ? `/nex-city/district/${closestDistrict.slug}`
      : '/nex-city/explore';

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
        {/* ─── Header: brand + title LEFT, back RIGHT ─────────────── */}
        <header className="flex items-center gap-3">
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
          <div className="min-w-0 flex-1 leading-tight">
            <div className="truncate text-[14px] font-black tracking-wide text-white">
              NEX City Search
            </div>
            <div className="truncate text-[10px] text-white/65">
              {channel ? (
                <>
                  <span className="text-orange-300">{channelLabel(channel)}</span>
                  {q ? (
                    <>
                      {' · '}
                      <span className="text-white/85">&ldquo;{q}&rdquo;</span>
                    </>
                  ) : null}
                </>
              ) : q ? (
                <>
                  Results for <span className="text-white/85">&ldquo;{q}&rdquo;</span>
                </>
              ) : (
                'Type a product or district above'
              )}
            </div>
          </div>
          <Link
            href="/nex-city"
            aria-label="Back to NEX City"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-black/55 text-white/85 ring-1 ring-inset ring-orange-400/40 shadow-[0_4px_14px_rgba(255,120,30,0.25)] transition-colors hover:bg-black/75 hover:text-white"
          >
            <BackIcon />
          </Link>
        </header>

        {/* Search bar — resubmittable, with autosuggest. When a channel
            is locked via ?channel=…, the bar forwards it on both fetch
            and submit so the visitor stays inside the same channel. */}
        <CitySearchCommandBar
          initialQuery={q}
          channel={channel}
          placeholder={
            channel
              ? `Search ${channelLabel(channel).toLowerCase()} products`
              : 'Search products'
          }
        />

        {/* Cross-navigation — Experience A ⇄ Experience B.
            Sealed 2027-01-02. The visitor can switch to the shop-front
            experience from any product grid without losing their query
            context. The target district is resolved above: first
            district with hits → closest keyword district → explore. */}
        {hits.length > 0 && (
          <Link
            href={shopFrontsHref}
            className="group flex items-center justify-between gap-3 rounded-2xl bg-black/55 px-3 py-2 text-[12px] text-white ring-1 ring-inset ring-orange-400/30 transition-colors hover:bg-black/75 hover:ring-orange-400/60"
          >
            <span className="flex min-w-0 items-center gap-2">
              <span
                aria-hidden="true"
                className="grid h-7 w-7 shrink-0 place-items-center rounded-xl bg-orange-500/20 text-orange-300 ring-1 ring-inset ring-orange-400/40"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="h-3.5 w-3.5"
                  aria-hidden="true"
                >
                  <path d="M3 21h18M5 21V10l7-5 7 5v11M9 21v-6h6v6" />
                </svg>
              </span>
              <span className="min-w-0 truncate">
                <span className="font-semibold text-white">
                  View as shop fronts
                </span>{' '}
                <span className="text-white/60">
                  · same sellers, immersive
                </span>
              </span>
            </span>
            <span className="shrink-0 text-orange-300 transition-transform group-hover:translate-x-0.5">
              <ChevronRight />
            </span>
          </Link>
        )}

        {/* ─── Results grid grouped by district ─────────────────────
            The card shape is product-first (image + product name +
            channel-appropriate price + availability) with business +
            distance as the second line, per owner directive
            2027-01-02 ("normal modern online shopping"). */}
        {districtsWithHits.length > 0 ? (
          districtsWithHits.map((slug) => {
            const district = getDistrictBySlug(slug);
            const rows = grouped.get(slug) ?? [];
            return (
              <section key={slug} className="flex flex-col gap-2">
                <h2 className="px-1 text-[11px] font-semibold uppercase tracking-wide text-orange-300/90">
                  {district?.label ?? (slug === '__other__' ? 'Other shops' : slug)}
                </h2>
                <ul className="grid grid-cols-2 gap-3">
                  {rows.map((row) => (
                    <li key={row.hit.placement.id}>
                      <CityShopResultCard row={row} channel={channel} />
                    </li>
                  ))}
                </ul>
              </section>
            );
          })
        ) : (
          <NoHitsFallback
            q={q}
            channel={channel}
            closestDistrict={closestDistrict}
          />
        )}

        {/* ─── District browse — always visible underneath ────────── */}
        <section className="mt-2 flex flex-col gap-2">
          <h2 className="px-1 text-[11px] font-semibold uppercase tracking-wide text-orange-300/90">
            Browse all districts
          </h2>
          <ul className="grid grid-cols-2 gap-3">
            {CITY_DISTRICTS.map((d) => (
              <li key={d.id}>
                <Link
                  href={`/nex-city/district/${d.slug}`}
                  className="group flex h-14 items-center gap-3 rounded-2xl bg-black/55 px-3 text-left text-[12px] font-semibold text-white ring-1 ring-inset ring-orange-400/30 transition-colors hover:bg-black/75 hover:ring-orange-400/60"
                >
                  <span
                    aria-hidden="true"
                    className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-white shadow-[0_4px_12px_rgba(255,120,30,0.35)] ring-1 ring-inset ring-orange-300/40"
                    style={{
                      backgroundImage:
                        'linear-gradient(135deg, #ff9a3c 0%, #ff5a00 100%)',
                    }}
                  >
                    <DistrictGlyph
                      hint={d.iconHint}
                      className="h-5 w-5"
                    />
                  </span>
                  <span className="truncate leading-tight">
                    {d.label}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}

/* ────────────────────────────────────────────────────────────────── *
 * No-hits fallback                                                    *
 * ────────────────────────────────────────────────────────────────── */

function NoHitsFallback({
  q,
  channel,
  closestDistrict,
}: {
  q: string;
  channel: CommercialDestination | null;
  closestDistrict: ReturnType<typeof getDistrictBySlug>;
}) {
  return (
    <section className="flex flex-col gap-3 rounded-2xl bg-black/55 p-4 ring-1 ring-inset ring-orange-400/30">
      <div className="text-[13px] font-semibold text-white">
        {q
          ? channel
            ? `No ${channelLabel(channel).toLowerCase()} shops for "${q}"`
            : 'No matching NEX shops yet'
          : 'Type a product or district above'}
      </div>
      <p className="text-[11.5px] leading-snug text-white/70">
        {q ? (
          <>
            We don&apos;t have a verified NEX merchant matching{' '}
            <span className="text-white">&ldquo;{q}&rdquo;</span>
            {channel ? (
              <>
                {' '}
                in <span className="text-white">{channelLabel(channel)}</span>
              </>
            ) : null}{' '}
            right now. No fake pins, no invented results.
          </>
        ) : (
          <>
            NEX City only shows shops that HQ has verified. Try a
            product or district name to see what&apos;s already here.
          </>
        )}
      </p>
      {closestDistrict && (
        <Link
          href={`/nex-city/district/${closestDistrict.slug}`}
          className="self-start rounded-full bg-gradient-to-r from-orange-500 to-orange-400 px-3.5 py-1.5 text-[12px] font-semibold text-white shadow-[0_6px_18px_rgba(255,120,30,0.35)] ring-1 ring-white/20 hover:brightness-110"
        >
          Explore {closestDistrict.label}
        </Link>
      )}
    </section>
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

