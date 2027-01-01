/**
 * Public NEX Link Page — /link/[slug].
 *
 * Deliberately NOT `/[slug]` — the root slug route is already owned by
 * the personal destination. Putting the Link Page at `/link/[slug]`
 * avoids collision while keeping the URL short enough to share.
 *
 * Rendering rules:
 *   - Only `published === true` pages render; everything else 404s.
 *   - Theme fallback to default if the stored id isn't allowed for
 *     the owner's current tier (prevents a lapsed owner from leaking
 *     premium themes).
 *   - Disabled links are filtered out server-side.
 *   - Analytics beacon is rendered as a tiny client script that POSTs
 *     one pageview per mount + one click per outbound tap. No tracker
 *     cookie beyond the existing visitor cookie.
 */
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import {
  ensureLoaded,
  getPublishedLinkPageBySlug,
} from '@/lib/link-page/store';
import { getLinkPageCanonicalOrigin } from '@/lib/link-page/canonical-origin';
import PhoneFrame from '@/components/PhoneFrame';
import LinkPageView from '@/components/link-page/LinkPageView';
import { getThemeDefinition, isThemeAllowed } from '@/lib/link-page/themes';
import { linkPageTierForOwner } from '@/lib/link-page/entitlement';
import { loadLinkPageTierForOwner } from '@/lib/link-page/entitlement.server';
import { DEFAULT_LINK_PAGE_THEME_ID } from '@/lib/link-page/themes';
import { getDefaultUploadAdapter } from '@/lib/link-page/backgrounds/uploads/adapter';
import { getDefaultUploadLedger } from '@/lib/link-page/backgrounds/uploads/ledger';
import { resolveUploadUrl } from '@/lib/link-page/backgrounds/uploads/service';
import { resolveProductShowcase } from '@/lib/link-page/products';

export const dynamic = 'force-dynamic';

type Params = Promise<{ slug: string }>;

export default async function PublicLinkPage({ params }: { params: Params }) {
  const { slug } = await params;
  await ensureLoaded();
  const page = getPublishedLinkPageBySlug(slug);
  if (!page) notFound();

  // Hydrate the owner's entitlement tier from the DB-backed grant reader
  // so the theme-allowed check sees the real tier (lapsed owners fall back
  // to the default theme instead of leaking a premium one).
  await loadLinkPageTierForOwner(page.ownerUserId);
  const ownerTier = linkPageTierForOwner(page.ownerUserId);
  const safeThemeId = isThemeAllowed(page.theme.id, ownerTier)
    ? page.theme.id
    : DEFAULT_LINK_PAGE_THEME_ID;
  const theme = getThemeDefinition(safeThemeId);
  const visibleLinks = page.links
    .filter((l) => l.enabled)
    .sort((a, b) => a.order - b.order);

  // Pre-resolve a signed URL when the owner's chosen background is a
  // personal upload. For kind='library' / 'none' this stays null and the
  // renderer uses the library/palette paths instead.
  let uploadUrl: string | null = null;
  if (page.background?.kind === 'upload' && page.background.ref) {
    uploadUrl = await resolveUploadUrl(page.background.ref, {
      adapter: getDefaultUploadAdapter(),
      ledger: getDefaultUploadLedger(),
    });
  }

  // Owner directive 2026-12-30 — Product Showcase snapshots. Resolver
  // reads the owner's NEX Shop (`listProductsByShop(..., {onlyPublished})`)
  // and filters sold-out rows, so the public page never offers a
  // purchase that can't be fulfilled. Empty result → section hidden.
  const productSnapshots = await resolveProductShowcase(page, { slug });

  return (
    <main>
      <h1 className="sr-only">{page.displayName} · NEX Link Page</h1>
      <PhoneFrame ariaLabel={`${page.displayName} · NEX Link Page`}>
        <LinkPageView
          slug={slug}
          page={page}
          theme={theme}
          visibleLinks={visibleLinks}
          uploadUrl={uploadUrl}
          ownerTier={ownerTier}
          productSnapshots={productSnapshots}
        />
      </PhoneFrame>
    </main>
  );
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  await ensureLoaded();
  const page = getPublishedLinkPageBySlug(slug);
  if (!page) return { title: 'NEX Link Page' };
  const title = `${page.displayName} · NEX`;
  const description = page.intro ?? page.description ?? `${page.displayName} on NEX.`;
  const origin = getLinkPageCanonicalOrigin();
  const canonicalUrl = `${origin}/link/${encodeURIComponent(slug)}`;
  // Only include og:image when the avatar override is an https URL. Data
  // URLs are inline and rejected by crawlers; the renderer handles them
  // as a client-only visual.
  const ogImage = page.avatarOverride?.startsWith('https://')
    ? page.avatarOverride
    : undefined;
  return {
    title,
    description,
    alternates: { canonical: canonicalUrl },
    openGraph: {
      type: 'website',
      title,
      description,
      siteName: 'NEX',
      url: canonicalUrl,
      ...(ogImage ? { images: [{ url: ogImage }] } : {}),
    },
    twitter: {
      card: ogImage ? 'summary_large_image' : 'summary',
      title,
      description,
      ...(ogImage ? { images: [ogImage] } : {}),
    },
    robots: { index: true, follow: true },
  };
}
