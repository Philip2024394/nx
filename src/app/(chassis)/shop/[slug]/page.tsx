/**
 * Per-shop Sample 2 Shop-App experience (owner-sealed 2027-01-02).
 *
 * This is the public per-shop surface that customers land on after
 * tapping a NEX City storefront, billboard or shop-card. It renders
 * the Sample 2 template using the SHOP'S resolved background (owner
 * custom → HQ category default → neutral fallback) via the shared
 * `resolveShopBackground` resolver — the same resolver used by the
 * NEX City surfaces, so the customer sees consistent imagery across
 * the journey.
 *
 * What this route is NOT:
 *   • NOT a Link Page. Link Page is a separate feature with its own
 *     menu entry, currently postponed. See owner seal 2027-01-02.
 *   • NOT the shared Sample 2 demo page at `/link-page/sample-2`,
 *     which stays byte-identical for development.
 *   • NOT `/nex-city/shop/[businessId]`. That page keeps NEX City
 *     environment chrome per Reading B seal 2027-01-01 and does NOT
 *     render the shop's Sample 2 background.
 *
 * The route reads the user by slug (NEX identity URL convention) and
 * falls back to a 404 when the slug does not resolve to a user.
 */
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { getUserBySlug } from '@/lib/data/store';
import { Sample2BackgroundLayer } from '@/lib/sample-2/BackgroundLayer';
import { resolveShopBackground } from '@/lib/shop/background-resolution';

export const metadata: Metadata = {
  title: 'NEX Shop',
  description: 'A shop on NEX.',
  robots: { index: false, follow: false },
};

export default async function PerShopSample2Page({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  if (typeof slug !== 'string' || slug.length === 0) notFound();

  const user = await getUserBySlug(slug);
  if (!user) notFound();

  const background = await resolveShopBackground(user.shopIdentity ?? null);

  return (
    <Sample2BackgroundLayer imageUrl={background.effectiveUrl}>
      <div className="relative mx-auto flex max-w-sm flex-col gap-5 px-5 pb-16 pt-14 text-white">
        <h1 className="font-serif text-[36px] font-bold italic leading-[0.95] drop-shadow-[0_2px_10px_rgba(0,0,0,0.6)]">
          {user.displayName ?? 'NEX Shop'}
        </h1>
        <p className="text-[13px] leading-snug text-white/85">
          This shop is powered by NEX. Its visual identity is resolved
          from{' '}
          {background.effectiveSource === 'owner-custom'
            ? 'the owner’s custom background.'
            : background.effectiveSource === 'hq-category-default'
              ? `the HQ default for the “${background.businessCategorySlug ?? ''}” category.`
              : 'the neutral fallback (no category selected yet).'}
        </p>
        <p className="text-[11px] text-white/60">
          Full Sample 2 content is wired in a follow-up task; this
          route exists today to prove category → background resolution
          end-to-end on the real shop record.
        </p>
      </div>
    </Sample2BackgroundLayer>
  );
}
