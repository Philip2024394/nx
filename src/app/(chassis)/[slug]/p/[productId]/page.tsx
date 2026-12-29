import { notFound } from 'next/navigation';
import {
  areAcceptedContacts,
  getProduct,
  getUserBySlug,
} from '@/lib/data/store';
import { getOrCreateVisitor } from '@/lib/session/session';
import { canViewProfile, isShopEnabled } from '@/lib/account/preferences';
import ProductPageClient from './ProductPageClient';
import { canonicalProductUrl } from '@/lib/share/urls';
import {
  stripWholesaleFromSpec,
  scrubCompetitorResearchFromSpec,
  scrubLandedCostFromSpec,
  scrubXratedCategoryFromSpec,
} from '@/lib/products/spec-scrubbers';
import type { Product } from '@/lib/types';

/**
 * Apply the full public-page scrubber chain to a product. Load-bearing
 * security code per Stage-1 decision D5 (owner-sealed 2026-12-22): the
 * admin-only reserved substrates (__wholesale, __competitor_research,
 * __landed_cost, __xrated_category) must never leave the server for a
 * public surface. Chain order is deliberate — each scrubber takes the
 * previous output.
 */
function scrubProductForPublicSurface(product: Product): Product {
  const raw = (product.spec ?? null) as Record<string, unknown> | null;
  const step1 = stripWholesaleFromSpec(raw);
  const step2 = scrubCompetitorResearchFromSpec(step1);
  const step3 = scrubLandedCostFromSpec(step2);
  const step4 = scrubXratedCategoryFromSpec(step3);
  return { ...product, spec: step4 };
}

/**
 * Individual public product page — introduced for the Universal Share
 * feature (owner directive 2026-12-22, §4). Products have no dedicated
 * slug in the data model (see `src/lib/types.ts` → Product), so the
 * canonical URL embeds `product.id` directly:
 *
 *     /{slug}/p/{productId}
 *
 * Server-side ownership + visibility gates mirror the shop route
 * (`src/app/[slug]/page.tsx`) exactly. A product is never served
 * through this route unless:
 *
 *   1. The shop exists (by slug).
 *   2. The shop visitor can see the owner's profile under the owner's
 *      current `profileVisibility` preference (public / contacts / hidden).
 *   3. The owner's shop is enabled.
 *   4. The product exists, `published: true`, and `shopUserId` matches
 *      the resolved owner.
 *
 * Any failed gate returns `notFound()` — the privacy guarantee of
 * "hidden" means the route must not disclose existence.
 */

type Params = Promise<{ slug: string; productId: string }>;

export default async function ProductPage({ params }: { params: Params }) {
  const { slug, productId } = await params;
  const owner = await getUserBySlug(slug);
  if (!owner) notFound();

  const visitor = await getOrCreateVisitor();

  const viewerIsOwner = visitor.id === owner.id;
  const isAcceptedContact = viewerIsOwner
    ? false
    : await areAcceptedContacts(owner.id, visitor.id);
  if (!canViewProfile({ owner, viewerIsOwner, isAcceptedContact })) {
    notFound();
  }
  if (!isShopEnabled(owner)) notFound();

  const product = await getProduct(productId);
  // Ownership + publication gate: every one of these must hold or we
  // return 404. We never redirect to the shop homepage on a missing
  // product — honest 404 is the directive's required behaviour (§8).
  if (!product) notFound();
  if (product.shopUserId !== owner.id) notFound();
  if (!product.published) notFound();
  if (product.status && product.status !== 'published') notFound();

  const publicProduct = scrubProductForPublicSurface(product);
  return <ProductPageClient owner={owner} visitor={visitor} product={publicProduct} />;
}

export async function generateMetadata({ params }: { params: Params }) {
  const { slug, productId } = await params;
  const owner = await getUserBySlug(slug);
  if (!owner) return { title: 'NEX' };

  const product = await getProduct(productId);
  // Draft / archived / wrong-shop products must not leak metadata.
  const safeProduct =
    product && product.shopUserId === owner.id && product.published && (!product.status || product.status === 'published')
      ? product
      : null;

  if (!safeProduct) {
    return {
      title: `${owner.displayName} · NEX`,
      description: owner.about ?? `Visit ${owner.displayName} on NEX.`,
    };
  }

  const url = canonicalProductUrl(slug, productId);
  const image = safeProduct.images[0] ?? owner.profileImage ?? undefined;
  const title = `${safeProduct.name} · ${owner.displayName} on NEX`;
  const description =
    truncate(safeProduct.description, 200) ||
    `Available from ${owner.displayName} on NEX.`;

  return {
    title,
    description,
    manifest: `/api/manifest/${encodeURIComponent(slug)}`,
    alternates: { canonical: url },
    openGraph: {
      type: 'website',
      url,
      title,
      description,
      siteName: 'NEX',
      images: image ? [{ url: image, alt: safeProduct.name }] : [],
    },
    twitter: {
      card: image ? 'summary_large_image' : 'summary',
      title,
      description,
      images: image ? [image] : [],
    },
  };
}

function truncate(s: string, n: number): string {
  if (!s) return '';
  const trimmed = s.trim().replace(/\s+/g, ' ');
  return trimmed.length <= n ? trimmed : trimmed.slice(0, n - 1).trimEnd() + '\u2026';
}

