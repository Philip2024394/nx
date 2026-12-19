/**
 * /me/shop/[id]/edit — edit an existing listing. Mirrors the new route
 * but hands the existing Product into the editor so every field is
 * prefilled. 404s if the id doesn't belong to the caller — the editor
 * is never allowed to see another seller's listing.
 */
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { getOrCreateVisitor } from '@/lib/session/session';
import {
  ensureFreeSubscription,
  getProduct,
  listProductsByShop,
} from '@/lib/data/store';
import { SHOP_PLANS } from '@/lib/plans';
import PageShell from '@/components/PageShell';
import ListingEditor from '@/components/ListingEditor';

export const dynamic = 'force-dynamic';

export default async function EditListingPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const me = await getOrCreateVisitor();
  if (me.state !== 'claimed') redirect('/me');

  const product = await getProduct(id);
  if (!product) notFound();
  if (product.shopUserId !== me.id) notFound();

  // CC-W3-1: strictly create-if-absent; preserves any existing row.
  const sub = await ensureFreeSubscription(me.id);
  const plan = SHOP_PLANS[sub.planId];
  const published = await listProductsByShop(me.id, { onlyPublished: true });

  return (
    <PageShell title="Edit listing" subtitle={product.name}>
      <div className="mb-4 text-xs">
        <Link href="/me/shop" className="text-brand-500 font-semibold">← Back to shop</Link>
      </div>
      <ListingEditor
        initial={product}
        allowance={plan.productAllowance}
        publishedCount={published.length}
      />
    </PageShell>
  );
}
