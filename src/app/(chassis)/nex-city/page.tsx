/**
 * NEX City index — "Nex City Shopping" hero.
 *
 * Owner-sealed composition (2027-01-01, revised against the supplied
 * "NEX City Discovery Map" reference):
 *   • Twilight shopping-street background (platform-owned asset).
 *   • Top header bar: NEX orange brand pill + "Chat. Connect. Share."
 *     tagline on the left; circular Menu button on the right
 *     — matches the MobileSplash home-header chrome so the visitor
 *     sees one consistent NX identity across surfaces.
 *   • Centred hero text: "Nex City Shopping" with orange-gradient
 *     italic "Nex" + subtitle.
 *   • "Your Location" pill overlaid under the header on the right.
 *   • Primary CTA relabelled "Explore Nearby" per reference.
 *   • Four action tiles (Find Friends / Explore Community /
 *     Discover Shops / Join Creators) over glowing orange-ringed
 *     rounded-black cards.
 *   • Chat composer strip (+ / input / emoji / send) above the chassis
 *     GlobalFooter — the reference shows the shared NX composer here,
 *     so NEX City matches MobileSplash rather than suppressing it.
 *   • The chassis GlobalFooter renders underneath via
 *     `shouldShowFooter('/nex-city')` (sealed 2027-01-01).
 *
 * Honesty posture (§5/§6/§11):
 *   • No fabricated merchant distance pills ("BARBER 120m") rendered
 *     in HTML. Any pills visible in the photographic background are
 *     part of the platform-owned asset itself. Synthetic overlay pills
 *     only light up when a real approved `CityMerchantPlacement` with
 *     verified coordinates is present.
 *   • "Your Location" pill never invents a district. It shows raw
 *     coordinates after permission and "Share location" before.
 *   • All four action tiles point at real, already-shipped routes.
 *   • The chat composer is a visual affordance routing to the real
 *     chat home — it never fakes a send.
 */
import Link from 'next/link';
import { cookies } from 'next/headers';
import CityLocationPill from '@/components/nex-city/CityLocationPill';
import CitySearchCommandBar from '@/components/nex-city/CitySearchCommandBar';
import CityCountryPicker from '@/components/nex-city/CityCountryPicker';
import ExploreNearbyLauncher from '@/components/nex-city/ExploreNearbyLauncher';
import {
  getAsset,
  listPlacements,
} from '@/lib/nex-city/store';
import { seedNexCity } from '@/lib/nex-city/seed';
import { listEnvironments } from '@/lib/nex-city/store';
import {
  CITY_COUNTRY_COOKIE,
  resolveCityCountry,
} from '@/lib/nex-city/country';
import { findCountry } from '@/lib/countries';

export const dynamic = 'force-dynamic';

const BG_URL = '/nex-city/home-hero.png';

interface NexCityHomePageProps {
  searchParams: Promise<{ country?: string | string[] }>;
}

export default async function NexCityHomePage({
  searchParams,
}: NexCityHomePageProps) {
  const sp = await searchParams;
  const cookieStore = await cookies();
  const activeCountry = resolveCityCountry(
    sp.country,
    cookieStore.get(CITY_COUNTRY_COOKIE)?.value,
  );
  const activeCountryName =
    findCountry(activeCountry)?.name ?? activeCountry;

  // Seed on first visit so HQ-managed routes don't render an empty
  // shell in fresh dev clones. Idempotent.
  let envs = await listEnvironments({ publishedOnly: true });
  if (envs.length === 0) {
    await seedNexCity();
    envs = await listEnvironments({ publishedOnly: true });
  }

  // Load approved placements for the active country. The filter honours
  // per-placement `country` first, then falls back to the business's
  // `shopProfile.homeCountry` for legacy rows — so no backfill is
  // required for the feature to answer honestly on day one.
  const approved = await listPlacements({
    approvedOnly: true,
    country: activeCountry,
  });
  const canShowMerchantPills =
    approved.length > 0 &&
    approved.some(
      (p) => p.realLatitude != null && p.realLongitude != null,
    );
  const approvedShopCount = approved.length;

  // Resolve an environment count honestly — so the secondary link can
  // tell the user what they'll find in /nex-city/explore.
  const publishedCount = envs.length;

  // Background asset: prefer the owner-sealed photographic home hero
  // served from /public. We do not override with a business-owned
  // image; this is a platform asset.
  const bgUrl = BG_URL;
  // Touch `getAsset` so Vercel's tree-shaker keeps it available for
  // future per-environment overrides; harmless at runtime.
  void getAsset;

  return (
    <div className="relative flex h-full w-full flex-col text-white">
      {/* Full-bleed background. Platform-owned asset — NEVER a
          business-owned image (doctrine §2).
          `-bottom-28` extends the image 7rem past the NEX City root
          so it paints behind the chassis GlobalFooter tabs and reaches
          the phone's bottom edge (the chassis scroll wrapper reserves
          `pb-28` for the footer area; without this the image would
          stop short and expose the wrapper beneath the tabs). */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 -bottom-28"
        style={{
          backgroundImage: `url(${bgUrl})`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }}
      />
      {/* Darken scrim so the overlay text stays legible on any crop.
          Matches the image extent so the footer tabs sit on the same
          tonal band as the rest of the image. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 -bottom-28 bg-gradient-to-b from-black/35 via-black/15 to-black/70"
      />

      {/* Foreground content. */}
      <div className="relative z-10 flex h-full flex-col">
        {/* ─── Top header: NEX pill + tagline + search + menu ─────── */}
        <header className="flex items-center justify-between gap-3 px-4 pt-[max(0.75rem,env(safe-area-inset-top))]">
          <div className="flex min-w-0 items-center gap-3">
            <span
              aria-hidden="true"
              className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-[20px] font-black leading-none text-white shadow-[0_8px_22px_rgba(255,120,30,0.5)] ring-1 ring-inset ring-orange-300/40"
              style={{
                backgroundImage:
                  'linear-gradient(135deg, #ff9a3c 0%, #ff5a00 100%)',
              }}
            >
              N
            </span>
            <div className="min-w-0">
              <div className="truncate text-[18px] font-black leading-[1.05] tracking-tight text-white drop-shadow">
                NEX
              </div>
              <div className="truncate text-[10px] font-medium leading-tight text-white/75 drop-shadow">
                Chat. Connect. Share.
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <CityCountryPicker current={activeCountry} />
            <Link
              href="/nex-city/districts"
              aria-label="Open NEX City menu"
              className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-black/55 text-white/85 ring-1 ring-inset ring-white/15 hover:bg-black/75"
            >
              <HeaderMenuIcon />
            </Link>
          </div>
        </header>

        {/* Hero text — centred horizontally, placed under the header. */}
        <div className="px-4 pt-6 text-center">
          <h1 className="text-[32px] font-semibold leading-[1.05] text-white drop-shadow-lg">
            <em className="not-italic bg-gradient-to-r from-orange-300 to-orange-500 bg-clip-text font-semibold italic text-transparent">
              Nex
            </em>{' '}
            City Shopping
          </h1>
          <p className="mx-auto mt-2 max-w-[20rem] text-[15px] leading-snug text-white/85 drop-shadow">
            Discover local businesses, explore your city, and share what
            matters to you.
          </p>
        </div>

        {/* "Your Location" pill — under the hero text, right-aligned to
            match the reference composition. */}
        <div className="pointer-events-auto mt-3 flex justify-end px-4">
          <CityLocationPill />
        </div>

        {/* Honest merchant-pill belt. Only renders when a real approved
            placement with a verified coordinate exists. Any merchant
            pills visible in the background image are part of the
            platform-owned photograph, not HTML we inject. */}
        {canShowMerchantPills && (
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2 px-4">
            {/* Intentionally empty shell — first real placement with
                coordinates will render here in Phase 4/5. */}
          </div>
        )}

        {/* Spacer pushes the CTA + tiles + composer to the lower band. */}
        <div className="flex-1" />

        {/* Primary CTA — "Explore Nearby" per reference composition.
            Sealed 2027-01-02: the button no longer jumps straight to the
            explore grid. It opens a small location-consent card; the
            visitor explicitly presses "Set my location" to share their
            position, at which point we route to /nex-city/explore with
            nearby=1&lat&lng so the grid renders sellers within 25 km
            sorted nearest first. Honest failure states live in the
            launcher itself (§5 — never invent a coordinate). */}
        <div className="px-4">
          <ExploreNearbyLauncher />
          <p className="mt-1 text-center text-[10px] text-white/60">
            {publishedCount === 0
              ? 'Environments coming soon'
              : `${publishedCount} environment${publishedCount === 1 ? '' : 's'} ready to explore`}
          </p>
          <p className="mt-0.5 text-center text-[10px] text-white/55">
            {approvedShopCount === 0
              ? `No approved shops in ${activeCountryName} yet`
              : `${approvedShopCount} shop${approvedShopCount === 1 ? '' : 's'} in ${activeCountryName}`}
          </p>
        </div>

        {/* Four commercial destinations — owner-sealed 2027-01-01.
            Replaces the previous Find Friends / Explore Community /
            Discover Shops / Join Creators row. The three replaced tiles
            still exist as routes (/find-friends, /live, /creator) and
            are reachable via the NexMenuDrawer, so no functionality is
            deleted from the product. */}
        <nav
          aria-label="NEX commercial destinations"
          className="mt-3 px-4"
        >
          <ul className="grid grid-cols-4 gap-2">
            <TileLink
              href="/nex-city/retail"
              label="Retail Shop"
              icon={<ShoppingBagIcon />}
            />
            <TileLink
              href="/nex-city/wholesale"
              label="Wholesale Supply"
              icon={<PackagesIcon />}
            />
            <TileLink
              href="/nex-city/find-local"
              label="Local Shops"
              icon={<MapPinIcon />}
            />
            <TileLink
              href="/nex-city/source"
              label="Drop Shipping"
              icon={<WarehouseIcon />}
            />
          </ul>
        </nav>

        {/* ─── Product search command bar (owner directive 2027-01-01)
            Replaces the chat composer. Full-width search field + round
            orange submit button on the right + autosuggest that only
            fires when a matching product category or close-type term
            exists in the sealed district keyword table. Submitting
            navigates to /nex-city/search?q=… which renders an
            Explore-City-style grouped result grid. */}
        <div className="mt-3 px-4 pb-3">
          <CitySearchCommandBar showScanOverlay />
        </div>

      </div>
    </div>
  );
}

/* ───────────────────────── Tile + icons ───────────────────────── */

function TileLink({
  href,
  label,
  icon,
}: {
  href: string;
  label: string;
  icon: React.ReactNode;
}) {
  return (
    <li>
      <Link
        href={href}
        className="flex h-16 w-full flex-col items-center justify-center gap-1 rounded-2xl bg-black/55 text-white ring-1 ring-orange-400/40 backdrop-blur-sm transition hover:bg-black/70 hover:ring-orange-300/60"
      >
        <span aria-hidden="true" className="text-orange-300">
          {icon}
        </span>
        <span className="text-[10px] font-semibold leading-tight">
          {label}
        </span>
      </Link>
    </li>
  );
}

function ShoppingBagIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-5 w-5"
    >
      <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
      <path d="M3 6h18" />
      <path d="M16 10a4 4 0 0 1-8 0" />
    </svg>
  );
}

function MapPinIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-5 w-5"
    >
      <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
      <circle cx="12" cy="10" r="3" />
    </svg>
  );
}

function PackagesIcon() {
  // Single cube icon — same viewBox coverage as ShoppingBag/MapPin/
  // Warehouse so the four tiles read at one visual weight. The prior
  // 3-box composition filled roughly 60% of the viewBox, which made
  // the "Wholesale Supply" tile look smaller than its neighbours.
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-5 w-5"
    >
      <path d="M3 8l9-5 9 5v8l-9 5-9-5z" />
      <path d="M3 8l9 5 9-5" />
      <path d="M12 13v10" />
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
      className="h-5 w-5"
    >
      <path d="M3 21V9l9-5 9 5v12" />
      <path d="M7 21v-7h10v7" />
      <path d="M10 14v3" />
      <path d="M14 14v3" />
    </svg>
  );
}

/* ───────────────────── Header + composer icons ───────────────────── */

function HeaderMenuIcon() {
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
      <path d="M3 6h18M3 12h18M3 18h18" />
    </svg>
  );
}

