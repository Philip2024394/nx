/**
 * NEX Link Page — Sample / showroom page bound to X RATED BOSS.
 *
 * Owner directive 2026-12-30 (revised):
 *   - The permanent public showroom at `/link-page/sample` renders the
 *     real HQ-managed identity **X RATED BOSS** (`slug: 'x-rated-boss'`,
 *     `nexId: 'NX-200017'`).
 *   - Product cards come from the REAL X Rated Boss shop via
 *     `resolveProductShowcase(..., { slug: 'x-rated-boss' })`. The
 *     resolver auto-builds hrefs as `/x-rated-boss/p/<productId>` so a
 *     tap routes the visitor into the real shop detail page.
 *   - When X Rated Boss has published a real Link Page we mirror it
 *     byte-for-byte here. When they have NOT yet published one, we
 *     render a minimal, identity-only page using the HQ-seeded
 *     `displayName` / `about` / city — **no links, prices, business
 *     claims or social URLs are fabricated**, honouring the HQ seed's
 *     "no fabrication" clause.
 *   - Earthrise Orange Trails library background + Living-Glass layout
 *     + satellite flyby overlay + sticky "Create your own Link Page"
 *     CTA are preserved as the showroom chrome.
 *
 * Containment:
 *   - The route lives in the `(chassis)` group so desktop renders inside
 *     the shared iPhone frame; mobile drops the bezel.
 *   - The satellite flyby overlay is positioned ABSOLUTELY inside the
 *     chassis wrapper so the animation stays bounded by the phone frame
 *     on both viewports (owner directive 2026-12-30).
 *
 * Analytics:
 *   - Beacons fire against the real X Rated Boss `ownerUserId` + slug
 *     because the showroom is now *their* Link Page surface. If the HQ
 *     team later wants showroom traffic segregated from their regular
 *     pageviews we can reintroduce the `nex-sample-showroom` sentinel.
 */
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import LinkPageView from '@/components/link-page/LinkPageView';
import { getThemeDefinition, isThemeAllowed, DEFAULT_LINK_PAGE_THEME_ID } from '@/lib/link-page/themes';
import { linkPageTierForOwner } from '@/lib/link-page/entitlement';
import { loadLinkPageTierForOwner } from '@/lib/link-page/entitlement.server';
import { ensureLoaded, getPublishedLinkPageBySlug } from '@/lib/link-page/store';
import { resolveProductShowcase } from '@/lib/link-page/products';
import { getUserBySlug } from '@/lib/data/store';
import { applyHqSeed } from '@/lib/hq/accounts/apply-seed';
import type { LinkPage } from '@/lib/link-page/types';

export const dynamic = 'force-dynamic';

/** HQ-managed account that backs the showroom. */
const X_RATED_BOSS_SLUG = 'x-rated-boss';

/**
 * Six-button shop-entrance grid (3×2). Owner directive 2026-12-30:
 *   "we use the entrance to the shop for now for this project"
 * All destinations currently point at `/x-rated-boss` — the real HQ
 * shop root. The labels are neutral navigation chips, not business
 * claims (honouring the HQ seed's "no fabrication" clause). When the
 * shop grows per-slot destinations (category pages, promo pages, etc)
 * each `href` can be repointed independently without touching the grid
 * markup.
 */
const SHOP_ENTRANCE_BUTTONS: ReadonlyArray<{ label: string; href: string }> = [
  { label: 'Shop',       href: `/${X_RATED_BOSS_SLUG}` },
  { label: 'New in',     href: `/${X_RATED_BOSS_SLUG}` },
  { label: 'Featured',   href: `/${X_RATED_BOSS_SLUG}` },
  { label: 'Catalog',    href: `/${X_RATED_BOSS_SLUG}` },
  { label: 'Deals',      href: `/${X_RATED_BOSS_SLUG}` },
  { label: 'Visit us',   href: `/${X_RATED_BOSS_SLUG}` },
];

export const metadata: Metadata = {
  title: 'NEX Link Page · Sample',
  description:
    'A fully populated NEX Link Page — explore the layout, glass buttons, product showcase and social dock before creating your own.',
  robots: { index: false, follow: true },
};

export default async function LinkPageSamplePage() {
  // Make sure the HQ seed + Link Page store are both warm. The chassis
  // route may be the first entry point of a cold boot, so we can't rely
  // on another route having run `applyHqSeed()` first.
  await applyHqSeed();
  await ensureLoaded();

  // Resolve the real X Rated Boss user record (HQ-managed, seeded).
  const owner = await getUserBySlug(X_RATED_BOSS_SLUG);
  if (!owner) {
    // HQ seed should guarantee this exists. If it ever doesn't the
    // showroom should 404 rather than silently invent an owner.
    notFound();
  }

  // If X Rated Boss has already published their own Link Page, mirror it
  // exactly — same content, same theme, same product showcase, same
  // link ordering. Otherwise synthesise an identity-only placeholder
  // using ONLY HQ-seeded fields (no fabricated links / social URLs).
  const published = getPublishedLinkPageBySlug(X_RATED_BOSS_SLUG);

  const page: LinkPage = published ?? buildPlaceholderFromOwner(owner);

  // Hydrate the owner's entitlement tier so the theme-allowed check
  // sees their real tier. Lapsed owners fall back to the default theme.
  await loadLinkPageTierForOwner(page.ownerUserId);
  const ownerTier = linkPageTierForOwner(page.ownerUserId);
  const safeThemeId = isThemeAllowed(page.theme.id, ownerTier)
    ? page.theme.id
    : DEFAULT_LINK_PAGE_THEME_ID;
  const theme = getThemeDefinition(safeThemeId);
  const visibleLinks = page.links
    .filter((l) => l.enabled)
    .sort((a, b) => a.order - b.order);

  // Resolve real shop products. `slug: 'x-rated-boss'` ensures each
  // snapshot's `href` becomes `/x-rated-boss/p/<productId>` so a tap
  // routes the visitor into the real X Rated Boss shop detail route.
  // Empty result → the carousel section auto-hides (resolver contract).
  const productSnapshots = await resolveProductShowcase(page, {
    slug: X_RATED_BOSS_SLUG,
  });

  return (
    <>
      <h1 className="sr-only">
        {page.displayName} · NEX Link Page — Sample showroom
      </h1>

      {/* Satellite flyby — decorative looping overlay CONTAINED INSIDE
          the iPhone chassis on both desktop and mobile. Starts as a dot
          in the upper-right distance, grows and drifts diagonally while
          fading at the extremes, exits off the lower-left edge, loops
          seamlessly. Translate values are in px (not vw/vh) sized for
          the iPhone-chassis width range (375–430 px) so the trajectory
          arcs cleanly across the frame on every viewport.

          `motion-reduce:hidden` hides the animation for users with
          prefers-reduced-motion. `aria-hidden="true"` +
          `pointer-events-none` keep it out of the accessibility tree
          and out of hit-testing so it never blocks a tap. */}
      <style>{`
        @keyframes nex-satellite-flyby {
          0%   { transform: translate3d(0, 0, 0)        scale(0.08); opacity: 0;    }
          5%   { transform: translate3d(0, 0, 0)        scale(0.08); opacity: 0.35; }
          25%  { transform: translate3d(-40px, 60px, 0) scale(0.22); opacity: 0.65; }
          55%  { transform: translate3d(-140px, 180px, 0) scale(0.6); opacity: 0.9;  }
          78%  { transform: translate3d(-260px, 340px, 0) scale(1.4); opacity: 1.0;  }
          92%  { transform: translate3d(-380px, 460px, 0) scale(2.2); opacity: 0.4;  }
          100% { transform: translate3d(-460px, 560px, 0) scale(2.8); opacity: 0;    }
        }
        /* Owner directive 2026-12-30: orange rim around the avatar
           circle on the showroom. Scope is tight — only the sample page
           ships this override so every other Link Page keeps its
           theme-palette ring. We replace the theme's ring colour with
           NEX accent orange (#ff7200) and layer an outer soft glow to
           pick up the Earthrise / satellite / chrome-button accent. */
        [data-testid="link-page-public-logo"] {
          --tw-ring-color: #ff7200 !important;
          box-shadow:
            0 0 0 4px #ff7200,
            0 0 18px rgba(255, 120, 30, 0.55),
            0 8px 20px rgba(0, 0, 0, 0.45) !important;
        }
      `}</style>

      <div className="relative">
        <LinkPageView
          slug={X_RATED_BOSS_SLUG}
          page={page}
          theme={theme}
          visibleLinks={visibleLinks}
          ownerTier={ownerTier}
          productSnapshots={productSnapshots}
        />

        {/* Shop-entrance grid — 2 cols × 3 rows (owner directive
            2026-12-30 revised). Six chrome/orange glass panels sitting
            on top of the Link Page home view, all routing to the real
            X RATED BOSS shop at `/x-rated-boss`.

            POSITIONING: absolute, anchored to the top of the `.relative`
            wrapper (which also contains LinkPageView). The nav floats
            OVER the Link Page content, below the identity header area
            (~320px down on default theme). LinkPageView's root has
            `min-h-screen`, so placing the nav as a flow sibling pushes
            it below the fold — absolute positioning solves that.

            z-30 keeps the nav below the satellite overlay (z-40) and
            the sticky CTA pill (z-50), but above the Link Page content. */}
        <nav
          aria-label="X RATED BOSS shop entrance"
          className="absolute left-0 right-0 top-[320px] z-30 mx-auto w-full max-w-sm px-5"
        >
          <ul className="grid grid-cols-2 gap-3">
            {SHOP_ENTRANCE_BUTTONS.map((btn) => (
              <li key={btn.label} className="min-w-0">
                <Link
                  href={btn.href}
                  prefetch={false}
                  className="group relative block aspect-[4/1] w-full overflow-hidden rounded-[10px] focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-400"
                  style={{
                    backgroundImage: `url('/link-page/decor/chrome-orange-button.png')`,
                    backgroundSize: '100% 100%',
                    backgroundRepeat: 'no-repeat',
                  }}
                >
                  {/* Label — centred, uppercase, with a subtle glow + dark
                      shadow so the text reads against the glossy black
                      interior. */}
                  <span
                    className="absolute inset-0 flex items-center justify-center px-2 text-center text-[13px] font-semibold uppercase tracking-wider text-white transition-transform motion-safe:duration-150 group-active:scale-[0.97]"
                    style={{
                      textShadow:
                        '0 1px 2px rgba(0,0,0,0.9), 0 0 6px rgba(255,120,30,0.35)',
                    }}
                  >
                    {btn.label}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        {/* Chassis-contained satellite layer. Above background + glass
            panels (z-40) but below the CTA pill (z-50). */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-40 overflow-hidden motion-reduce:hidden"
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- decorative looping flyby, intentionally unoptimised */}
          <img
            src="/link-page/decor/satellite-flyby.png"
            alt=""
            className="absolute right-[6%] top-[8%] h-auto w-[56px] motion-safe:animate-[nex-satellite-flyby_28s_linear_infinite] drop-shadow-[0_0_14px_rgba(255,120,30,0.28)]"
            style={{ willChange: 'transform, opacity' }}
            loading="eager"
            decoding="async"
          />
        </div>

        {/* Sticky Living-Glass CTA to the editor. */}
        <div
          className="pointer-events-none sticky bottom-4 z-50 mx-auto flex w-full max-w-sm justify-center px-4 pb-[env(safe-area-inset-bottom)]"
          aria-hidden="false"
        >
          <Link
            href="/me/link-page"
            prefetch={false}
            className="pointer-events-auto group inline-flex items-center gap-2 rounded-full bg-white/10 px-5 py-3 text-sm font-semibold text-white ring-1 ring-inset ring-white/25 backdrop-blur-xl shadow-[0_8px_30px_rgb(0,0,0,0.35)] transition-all motion-safe:duration-200 hover:bg-white/15 active:scale-[0.985] active:bg-white/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
          >
            <span>Create your own Link Page</span>
            <span
              aria-hidden="true"
              className="translate-x-0 transition-transform motion-safe:duration-200 group-hover:translate-x-0.5"
            >
              →
            </span>
          </Link>
        </div>
      </div>
    </>
  );
}

/**
 * Synthesise a minimal, honest Link Page record from the HQ-seeded
 * X Rated Boss user record. Used only when the owner has not yet
 * published their own Link Page. No links, no social URLs, no price
 * claims — the HQ seed's "no fabrication" clause for this slot is
 * preserved. Product showcase is enabled with an empty id list; the
 * resolver treats empty as "section hidden", so the page degrades
 * gracefully until the HQ team adds products.
 */
function buildPlaceholderFromOwner(
  owner: NonNullable<Awaited<ReturnType<typeof getUserBySlug>>>,
): LinkPage {
  const createdAt = '2026-12-30T00:00:00.000Z';
  const city = owner.location?.city ?? null;
  const region = owner.location?.region ?? null;
  const locationLabel = city && region ? `${city}, ${region}` : city ?? null;

  return {
    id: `lp-showroom-${owner.id}`,
    ownerUserId: owner.id,
    publishedSlug: X_RATED_BOSS_SLUG,
    displayName: owner.displayName,
    intro: null,
    description: owner.about,
    locationLabel,
    avatarOverride: null,
    theme: { id: 'dark', tierRequired: 'free' },
    background: {
      kind: 'library',
      ref: 'library-earthrise-orange-trails',
      positionX: 50,
      positionY: 50,
    },
    linkLayout: 'living-glass',
    links: [],
    contactActions: {
      phone: null,
      email: null,
      whatsapp: null,
      sms: null,
    },
    productShowcase: {
      enabled: true,
      style: 'carousel',
      productIds: [],
    },
    socialFooter: {
      enabled: false,
      heading: null,
      items: [],
    },
    published: true,
    publishedAt: createdAt,
    unpublishedAt: null,
    createdAt,
    updatedAt: createdAt,
    lastClientSeq: null,
  };
}
