/**
 * NEX Link Page — Sample variant 1 (dev-only showroom twin).
 *
 * Dev scaffolding 2026-12-30: this route is a working-copy of
 * `/link-page/sample` so the owner can iterate on two sample Link Pages
 * side-by-side in `/dev/link-page-compare` without disturbing the
 * canonical showroom at `/link-page/sample`.
 *
 * Behaviour, imports and data sources are identical to the original
 * showroom. Diverge this file from `sample-2/page.tsx` to prototype
 * design changes in isolation.
 *
 * Non-indexed (robots: noindex). Not part of Launch 1 surface area.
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

const X_RATED_BOSS_SLUG = 'x-rated-boss';

const SHOP_ENTRANCE_BUTTONS: ReadonlyArray<{ label: string; href: string }> = [
  { label: 'Shop',       href: `/${X_RATED_BOSS_SLUG}` },
  { label: 'New in',     href: `/${X_RATED_BOSS_SLUG}` },
  { label: 'Featured',   href: `/${X_RATED_BOSS_SLUG}` },
  { label: 'Catalog',    href: `/${X_RATED_BOSS_SLUG}` },
  { label: 'Deals',      href: `/${X_RATED_BOSS_SLUG}` },
  { label: 'Visit us',   href: `/${X_RATED_BOSS_SLUG}` },
];

export const metadata: Metadata = {
  title: 'NEX Link Page · Sample 1 (dev)',
  description:
    'Dev-only sample Link Page #1 — used in /dev/link-page-compare.',
  robots: { index: false, follow: false },
};

export default async function LinkPageSample1Page() {
  await applyHqSeed();
  await ensureLoaded();

  const owner = await getUserBySlug(X_RATED_BOSS_SLUG);
  if (!owner) {
    notFound();
  }

  const published = getPublishedLinkPageBySlug(X_RATED_BOSS_SLUG);
  const page: LinkPage = published ?? buildPlaceholderFromOwner(owner);

  await loadLinkPageTierForOwner(page.ownerUserId);
  const ownerTier = linkPageTierForOwner(page.ownerUserId);
  const safeThemeId = isThemeAllowed(page.theme.id, ownerTier)
    ? page.theme.id
    : DEFAULT_LINK_PAGE_THEME_ID;
  const theme = getThemeDefinition(safeThemeId);
  const visibleLinks = page.links
    .filter((l) => l.enabled)
    .sort((a, b) => a.order - b.order);

  const productSnapshots = await resolveProductShowcase(page, {
    slug: X_RATED_BOSS_SLUG,
  });

  return (
    <>
      <h1 className="sr-only">
        {page.displayName} · NEX Link Page — Sample 1 (dev)
      </h1>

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

function buildPlaceholderFromOwner(
  owner: NonNullable<Awaited<ReturnType<typeof getUserBySlug>>>,
): LinkPage {
  const createdAt = '2026-12-30T00:00:00.000Z';
  const city = owner.location?.city ?? null;
  const region = owner.location?.region ?? null;
  const locationLabel = city && region ? `${city}, ${region}` : city ?? null;

  return {
    id: `lp-showroom-sample1-${owner.id}`,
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
