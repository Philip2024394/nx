/**
 * NEX City index — "Start Your NEX City" hero.
 *
 * Owner-sealed composition (2027-01-01, revised against the supplied
 * "NEX City Discovery Map" reference):
 *   • Twilight shopping-street background (platform-owned asset).
 *   • Top header bar: NEX orange brand pill + "Chat. Connect. Share."
 *     tagline on the left; circular Search + Menu buttons on the right
 *     — matches the MobileSplash home-header chrome so the visitor
 *     sees one consistent NX identity across surfaces.
 *   • Centred hero text: "Start Your NEX City" with orange-gradient
 *     italic "NEX" + subtitle.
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
import CityLocationPill from '@/components/nex-city/CityLocationPill';
import FindItFab from '@/components/find-it/FindItFab';
import {
  getAsset,
  listPlacements,
} from '@/lib/nex-city/store';
import { seedNexCity } from '@/lib/nex-city/seed';
import { listEnvironments } from '@/lib/nex-city/store';

export const dynamic = 'force-dynamic';

const BG_URL = '/nex-city/home-hero.png';

export default async function NexCityHomePage() {
  // Seed on first visit so HQ-managed routes don't render an empty
  // shell in fresh dev clones. Idempotent.
  let envs = await listEnvironments({ publishedOnly: true });
  if (envs.length === 0) {
    await seedNexCity();
    envs = await listEnvironments({ publishedOnly: true });
  }

  // Load approved placements — used to decide whether the
  // "merchant distance pills" belt can render. Zero today (no real
  // approved placements), which means we render the clean hero. When
  // Phase 4/5 lands, the pills light up automatically.
  const approved = await listPlacements({ approvedOnly: true });
  const canShowMerchantPills =
    approved.length > 0 &&
    approved.some(
      (p) => p.realLatitude != null && p.realLongitude != null,
    );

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
            <Link
              href="/nex-directory"
              aria-label="Search the NEX directory"
              className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-black/55 text-white/85 ring-1 ring-inset ring-white/15 hover:bg-black/75"
            >
              <HeaderSearchIcon />
            </Link>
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
          <h1 className="text-[26px] font-semibold leading-tight text-white drop-shadow-lg">
            Start Your{' '}
            <em className="not-italic bg-gradient-to-r from-orange-300 to-orange-500 bg-clip-text font-semibold italic text-transparent">
              NEX
            </em>{' '}
            City
          </h1>
          <p className="mx-auto mt-2 max-w-[20rem] text-sm leading-snug text-white/85 drop-shadow">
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

        {/* Primary CTA — "Explore Nearby" per reference composition. */}
        <div className="px-4">
          <Link
            href="/nex-city/explore"
            className="group mx-auto flex w-full max-w-[18rem] items-center justify-center gap-2 rounded-full bg-gradient-to-r from-orange-500 to-orange-400 px-5 py-3 text-sm font-semibold text-white shadow-xl ring-1 ring-white/20 transition hover:brightness-110"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-4 w-4"
            >
              <path d="M9 18l-6 3V6l6-3m0 15 6 3m-6-3V3m6 18 6-3V3l-6 3m0 15V6" />
            </svg>
            <span>Explore Nearby</span>
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-4 w-4 transition group-hover:translate-x-0.5"
            >
              <path d="M5 12h14M13 5l7 7-7 7" />
            </svg>
          </Link>
          <p className="mt-1 text-center text-[10px] text-white/60">
            {publishedCount === 0
              ? 'Environments coming soon'
              : `${publishedCount} environment${publishedCount === 1 ? '' : 's'} ready to explore`}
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
              label="Shop Retail"
              icon={<ShoppingBagIcon />}
            />
            <TileLink
              href="/nex-city/find-local"
              label="Find Local"
              icon={<MapPinIcon />}
            />
            <TileLink
              href="/nex-city/wholesale"
              label="Wholesale & Bulk"
              icon={<PackagesIcon />}
            />
            <TileLink
              href="/nex-city/source"
              label="Source & Dropship"
              icon={<WarehouseIcon />}
            />
          </ul>
        </nav>

        {/* ─── Chat composer strip ────────────────────────────────── */}
        {/* Owner directive (repeated): NO container shade or colour in
            the GlobalFooter tabs area beneath this — the background
            image sits directly behind the four tabs. The composer
            itself (text input field) keeps its pill container per the
            reference. Clicking anywhere routes to the real chat home. */}
        <div className="mt-3 flex items-center gap-2 px-4 pb-3">
          <Link
            href="/"
            aria-label="Start a new chat"
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-black/60 text-white ring-1 ring-inset ring-white/15 hover:bg-black/80"
          >
            <PlusIcon />
          </Link>
          <Link
            href="/"
            aria-label="Open NEX chat"
            className="flex flex-1 items-center gap-2 rounded-full bg-black/55 px-4 py-2.5 ring-1 ring-inset ring-orange-400/40 hover:bg-black/70"
          >
            <span className="flex-1 truncate text-sm text-white/55">
              Type a message…
            </span>
            <EmojiIcon />
            <SendIcon />
          </Link>
        </div>

        {/* Find It — floating action button. Routes to the customer
            category picker. Sealed 2027-01-01. */}
        <FindItFab />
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
      <path d="M16 16l-4 2-4-2V8l4-2 4 2z" />
      <path d="M8 8l4 2 4-2" />
      <path d="M12 10v8" />
      <path d="M2 12l4 2 4-2" />
      <path d="M22 12l-4 2-4-2" />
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

function HeaderSearchIcon() {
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
      <circle cx="11" cy="11" r="7" />
      <path d="M21 21l-4.3-4.3" />
    </svg>
  );
}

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

function PlusIcon() {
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
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

function EmojiIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4 text-white/70"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M9 10h.01M15 10h.01M8.5 14.5a4 4 0 0 0 7 0" />
    </svg>
  );
}

function SendIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4 text-orange-300"
      aria-hidden="true"
    >
      <path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z" />
    </svg>
  );
}
