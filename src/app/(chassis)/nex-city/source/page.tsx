/**
 * NEX City — Source & Dropship channel homepage.
 *
 * Sealed 2027-01-02. Experience A for the source channel — helps
 * entrepreneurs, online retailers, resellers find suppliers they can
 * commercially work with (dropship or private-label). Every card is
 * a NEX shop with dropship.enabled + dispatchesDirect + ≥1 destination,
 * OR privateLabel.enabled + customBrandingAvailable.
 *
 * Flow mirrors /retail and /wholesale:
 *   1. Channel-scoped search bar — routes to
 *      `/nex-city/search?q=…&channel=source`.
 *   2. Real NEX source shops via `searchCityShops` with
 *      `allowEmptyQuery: true, channel: 'source'` —
 *      `filterByDestination('source')` encodes the OR above.
 *   3. Cross-nav to Experience B — `/nex-city/explore`.
 *   4. Sample-2 preview fallback when real source=0.
 *
 * Honesty posture (§4):
 *   • NEX does NOT operate automated dropship fulfilment — the copy
 *     says so. Orders are between visitor and supplier.
 *   • Missing fields show "Contact supplier" (via channel-display).
 *   • Sample-2 preview is labelled as preview, not inventory.
 */
import Link from 'next/link';
import { cookies } from 'next/headers';
import {
  CITY_COUNTRY_COOKIE,
  resolveCityCountry,
} from '@/lib/nex-city/country';
import { searchCityShops } from '@/lib/nex-city/product-search';
import { buildCityHitRows } from '@/lib/nex-city/hit-row';
import CityShopResultCard from '@/components/nex-city/CityShopResultCard';
import CitySearchCommandBar from '@/components/nex-city/CitySearchCommandBar';
import ProductCard from '@/components/commerce/ProductCard';
import { filterByDestination } from '@/lib/commerce/eligibility';
import { SAMPLE_2_PRODUCTS } from '@/lib/sample-2/catalogue';
import type { Sample2Product } from '@/lib/sample-2/catalogue';

export const dynamic = 'force-dynamic';

export default async function SourceDropshipPage() {
  const cookieStore = await cookies();
  const country = resolveCityCountry(
    undefined,
    cookieStore.get(CITY_COUNTRY_COOKIE)?.value,
  );

  const hits = await searchCityShops('', {
    channel: 'source',
    country,
    allowEmptyQuery: true,
    limit: 24,
  });
  const rows = await buildCityHitRows(hits);

  const samplePreview: Sample2Product[] =
    rows.length === 0
      ? [...SAMPLE_2_PRODUCTS].filter(filterByDestination('source'))
      : [];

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
        {/* ─── Local header: brand + title on LEFT, back on RIGHT ─── */}
        <header className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-2xl text-white shadow-[0_6px_18px_rgba(255,120,30,0.4)] ring-1 ring-inset ring-orange-300/40"
            style={{
              backgroundImage:
                'linear-gradient(135deg, #ff9a3c 0%, #ff5a00 100%)',
            }}
          >
            <WarehouseIcon />
          </span>
          <div className="min-w-0 flex-1 leading-tight">
            <div className="truncate text-[16px] font-bold tracking-tight text-white">
              Drop Shipping
            </div>
            <div className="truncate text-[11px] text-white/65">
              Suppliers for resellers &amp; entrepreneurs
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

        {/* ─── Channel-scoped search bar ──────────────────────────── */}
        <CitySearchCommandBar
          channel="source"
          placeholder="Search dropship suppliers"
        />

        {/* ─── Honesty note — NEX does NOT operate fulfilment ───── */}
        <div className="rounded-2xl bg-black/55 px-3 py-2.5 text-[11.5px] leading-snug text-white/70 ring-1 ring-inset ring-orange-400/30">
          NEX does not operate automated dropship fulfilment. Orders and
          arrangements are between you and the supplier.
        </div>

        {/* ─── Cross-navigation to Experience B ───────────────────── */}
        <Link
          href="/nex-city/explore"
          className="group flex items-center justify-between gap-3 rounded-2xl bg-black/55 px-3 py-2 text-[12px] text-white ring-1 ring-inset ring-orange-400/30 transition-colors hover:bg-black/75 hover:ring-orange-400/60"
        >
          <span className="flex min-w-0 items-center gap-2">
            <span
              aria-hidden="true"
              className="grid h-7 w-7 shrink-0 place-items-center rounded-xl bg-orange-500/20 text-orange-300 ring-1 ring-inset ring-orange-400/40"
            >
              <StoreFrontGlyph />
            </span>
            <span className="min-w-0 truncate">
              <span className="font-semibold text-white">
                View as shop fronts
              </span>{' '}
              <span className="text-white/60">· same suppliers, immersive</span>
            </span>
          </span>
          <span className="shrink-0 text-orange-300 transition-transform group-hover:translate-x-0.5">
            <ChevronRight />
          </span>
        </Link>

        {rows.length > 0 ? (
          <section className="flex flex-col gap-2">
            <h2 className="px-1 text-[11px] font-semibold uppercase tracking-wide text-orange-300/90">
              Dropship &amp; private-label suppliers
            </h2>
            <ul className="grid grid-cols-2 gap-3">
              {rows.map((row) => (
                <li key={row.hit.placement.id}>
                  <CityShopResultCard row={row} channel="source" />
                </li>
              ))}
            </ul>
          </section>
        ) : (
          <SamplePreviewGrid products={samplePreview} />
        )}

        {/* ─── Getting-started CTA card ───────────────────────────── */}
        <div className="flex flex-col gap-2 rounded-2xl bg-black/55 px-3 py-3 ring-1 ring-inset ring-orange-400/30">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-orange-300">
            Getting started
          </div>
          <div className="text-[12px] leading-snug text-white/75">
            Message a supplier through NEX Chat to discuss terms —
            destinations, dispatch, reseller pricing, branding.
          </div>
          <Link
            href="/nex-directory"
            className="mt-1 self-start rounded-full bg-gradient-to-r from-orange-500 to-orange-400 px-3.5 py-1.5 text-[12px] font-semibold text-white shadow-[0_6px_18px_rgba(255,120,30,0.35)] ring-1 ring-white/20 hover:brightness-110"
          >
            Browse suppliers
          </Link>
        </div>
      </div>
    </div>
  );
}

function SamplePreviewGrid({
  products,
}: {
  products: readonly Sample2Product[];
}) {
  return (
    <section className="flex flex-col gap-2">
      <div className="rounded-2xl bg-black/55 px-3 py-2.5 text-[11.5px] leading-snug text-white/75 ring-1 ring-inset ring-orange-400/30">
        <span className="font-semibold text-orange-300">Sample preview</span>
        {' — '}
        No NEX suppliers have configured dropship or private-label here
        yet. When a seller opts in on a product, it replaces this
        preview automatically.
      </div>
      {products.length > 0 && (
        <ul className="grid grid-cols-2 gap-3">
          {products.map((p) => (
            <ProductCard key={p.slug} product={p} destination="source" />
          ))}
        </ul>
      )}
    </section>
  );
}

/* ───────────────────────────── Icons ───────────────────────────── */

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

function WarehouseIcon() {
  return (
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
      <path d="M3 21V9l9-5 9 5v12" />
      <path d="M7 21v-7h10v7" />
    </svg>
  );
}

function StoreFrontGlyph() {
  return (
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
