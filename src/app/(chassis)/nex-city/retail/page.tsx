/**
 * NEX City — Retail Shop channel homepage.
 *
 * Sealed 2027-01-02 (owner directive: "the customer should never feel
 * they have entered a different marketplace when switching
 * experiences"). This page is Experience A for the retail channel —
 * a product grid of EVERY approved NEX shop in the visitor's country
 * that has at least one retail-eligible product.
 *
 * Flow:
 *   1. Channel-scoped search bar — typing routes to
 *      `/nex-city/search?q=…&channel=retail` so the visitor never
 *      loses the channel lock.
 *   2. Real NEX shops grid — queried via `searchCityShops` with
 *      `allowEmptyQuery: true, channel: 'retail'`. Same card as
 *      `/nex-city/search` so the visual grammar doesn't drift.
 *   3. Cross-nav to Experience B — "View retail shops as shop-fronts"
 *      links into `/nex-city/explore`.
 *   4. Sample-2 preview (honestly labelled) when no real retail
 *      shops have published yet. This is the same catalogue the page
 *      previously served; it stays as a preview so the page isn't
 *      empty, never confused with real inventory.
 *
 * Honesty posture:
 *   • Real shops come first; preview only renders when real=0.
 *   • Sample-2 is labelled "Sample preview" at all times.
 *   • No fabricated prices, stock or locations.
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
import {
  formatSample2Price,
  panelBackground,
} from '@/lib/sample-2/catalogue';
import { filterByDestination } from '@/lib/commerce/eligibility';
import { SAMPLE_2_PRODUCTS } from '@/lib/sample-2/catalogue';
import type { Sample2Product } from '@/lib/sample-2/catalogue';

export const dynamic = 'force-dynamic';

/** Aspect rotation — deterministic so SSR + hydrate always match. */
const ASPECTS: ReadonlyArray<string> = [
  'aspect-[3/4]',
  'aspect-[4/3]',
  'aspect-[1/1]',
  'aspect-[3/5]',
  'aspect-[4/3]',
];

export default async function ShopRetailPage() {
  const cookieStore = await cookies();
  const country = resolveCityCountry(
    undefined,
    cookieStore.get(CITY_COUNTRY_COOKIE)?.value,
  );

  // Real retail shops in the visitor's country.
  const hits = await searchCityShops('', {
    channel: 'retail',
    country,
    allowEmptyQuery: true,
    limit: 24,
  });
  const rows = await buildCityHitRows(hits);

  // Sample-2 preview — only when the real shop universe is empty, so
  // a fresh region isn't shown an empty page. Honestly labelled.
  const samplePreview: Sample2Product[] =
    rows.length === 0
      ? [...SAMPLE_2_PRODUCTS].filter(filterByDestination('retail'))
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
        {/* ─── Local header: brand + title LEFT, back RIGHT ───────── */}
        <header className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-2xl text-white shadow-[0_6px_18px_rgba(255,120,30,0.4)] ring-1 ring-inset ring-orange-300/40"
            style={{
              backgroundImage:
                'linear-gradient(135deg, #ff9a3c 0%, #ff5a00 100%)',
            }}
          >
            <RetailIcon />
          </span>
          <div className="min-w-0 flex-1 leading-tight">
            <div className="truncate text-[16px] font-bold tracking-tight text-white">
              Retail Shop
            </div>
            <div className="truncate text-[11px] text-white/65">
              Individual products from NEX shops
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
          channel="retail"
          placeholder="Search retail products"
        />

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
              <span className="text-white/60">· same sellers, immersive</span>
            </span>
          </span>
          <span className="shrink-0 text-orange-300 transition-transform group-hover:translate-x-0.5">
            <ChevronRight />
          </span>
        </Link>

        {rows.length > 0 ? (
          <section className="flex flex-col gap-2">
            <h2 className="px-1 text-[11px] font-semibold uppercase tracking-wide text-orange-300/90">
              Retail shops near you
            </h2>
            <ul className="grid grid-cols-2 gap-3">
              {rows.map((row) => (
                <li key={row.hit.placement.id}>
                  <CityShopResultCard row={row} channel="retail" />
                </li>
              ))}
            </ul>
          </section>
        ) : (
          <SamplePreviewMasonry products={samplePreview} />
        )}

        {/* ─── Directory footer ───────────────────────────────────── */}
        <div className="flex items-center justify-between gap-3 rounded-2xl bg-black/55 px-3 py-3 ring-1 ring-inset ring-orange-400/30">
          <div className="text-[12px] leading-snug text-white/75">
            Looking for a specific shop?
          </div>
          <Link
            href="/nex-directory"
            className="shrink-0 rounded-full bg-gradient-to-r from-orange-500 to-orange-400 px-3.5 py-1.5 text-[12px] font-semibold text-white shadow-[0_6px_18px_rgba(255,120,30,0.35)] ring-1 ring-white/20 hover:brightness-110"
          >
            Open Directory
          </Link>
        </div>
      </div>
    </div>
  );
}

/* ────────────────────────────────────────────────────────────────── *
 * Sample-2 preview feed — only renders when rows.length === 0.       *
 * Kept visually distinct from real shops via a "Sample preview"      *
 * banner so the visitor knows this is scaffolding, not inventory.    *
 * ────────────────────────────────────────────────────────────────── */

function SamplePreviewMasonry({
  products,
}: {
  products: readonly Sample2Product[];
}) {
  return (
    <section className="flex flex-col gap-2">
      <div className="rounded-2xl bg-black/55 px-3 py-2.5 text-[11.5px] leading-snug text-white/75 ring-1 ring-inset ring-orange-400/30">
        <span className="font-semibold text-orange-300">Sample preview</span>
        {' — '}
        No NEX shops have published retail products here yet. When they
        do, their products replace this preview automatically.
      </div>
      {products.length > 0 && (
        <div className="columns-2 gap-3 [&>*]:mb-3 [&>*]:break-inside-avoid">
          {products.map((p, i) => (
            <MasonryProductCard
              key={p.slug}
              product={p}
              aspect={ASPECTS[i % ASPECTS.length]!}
            />
          ))}
        </div>
      )}
    </section>
  );
}

function MasonryProductCard({
  product,
  aspect,
}: {
  product: Sample2Product;
  aspect: string;
}) {
  // Owner directive 2027-01-01: NX City product clicks land on the
  // OWNER's shop home (not the raw product detail page) with a
  // ?highlight=<slug> query so the home carousel can pulse a subtle
  // heartbeat glow on the product the visitor tapped.
  const href = `/link-page/sample-2?highlight=${encodeURIComponent(product.slug)}`;
  return (
    <Link
      href={href}
      className="group block overflow-hidden rounded-2xl bg-black/55 ring-1 ring-inset ring-orange-400/30 transition-colors hover:bg-black/75 hover:ring-orange-400/60"
    >
      <div
        className={`relative w-full overflow-hidden ${aspect}`}
        style={{ background: panelBackground(product.gradient) }}
      >
        {product.imageDataUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={product.imageDataUrl}
            alt=""
            className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
          />
        ) : null}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/5 to-transparent"
        />
      </div>
      <div className="flex flex-col gap-0.5 px-3 py-2">
        <div className="line-clamp-2 text-[12.5px] font-bold leading-tight text-white">
          {product.name}
        </div>
        <div className="line-clamp-1 text-[10.5px] leading-snug text-white/60">
          {product.tagline}
        </div>
        <div className="mt-1 flex items-baseline justify-between gap-2">
          <span className="text-[13.5px] font-bold text-orange-300">
            {formatSample2Price(product.priceMinor)}
          </span>
          <span className="text-[9.5px] uppercase tracking-wide text-white/55">
            {stockChip(product.stock)}
          </span>
        </div>
      </div>
    </Link>
  );
}

function stockChip(stock: Sample2Product['stock']): string {
  switch (stock) {
    case 'in_stock':
      return 'In stock';
    case 'low_stock':
      return 'Low stock';
    case 'made_to_order':
      return 'Made to order';
  }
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

function RetailIcon() {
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
      <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
      <path d="M3 6h18" />
      <path d="M16 10a4 4 0 0 1-8 0" />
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
