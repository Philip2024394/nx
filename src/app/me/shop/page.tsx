/**
 * /me/shop — the seller's workspace.
 *
 * Deliberately kept inside the existing /me surface so there's no new
 * top-level nav concept — "Manage my shop" on the account page simply
 * routes here. Visitors / guests are turned away server-side; only a
 * claimed user can run a shop.
 */
import { redirect } from 'next/navigation';
import { getOrCreateVisitor } from '@/lib/session/session';
import { ensureFreeSubscription, listProductsByShop } from '@/lib/data/store';
import { SHOP_PLANS } from '@/lib/plans';
import PageShell from '@/components/PageShell';
import ShopWorkspace from '@/components/ShopWorkspace';

export const dynamic = 'force-dynamic';

export default async function ShopPage() {
  const me = await getOrCreateVisitor();
  if (me.state !== 'claimed') {
    // Guests can't own a shop — bounce to account so they can claim.
    redirect('/me');
  }

  const products = await listProductsByShop(me.id);
  // CC-W3-1: ensureFreeSubscription is strictly create-if-absent. If the
  // user already has a subscription row (including any future paid row
  // written by an authorised paid-write path), this returns it unchanged.
  const sub = await ensureFreeSubscription(me.id);
  const plan = SHOP_PLANS[sub.planId];

  return (
    <PageShell
      title="Your shop"
      subtitle="Everything you sell, in one place."
    >
      <ShopWorkspace
        initialProducts={products}
        allowance={plan.productAllowance}
      />
    </PageShell>
  );
}
