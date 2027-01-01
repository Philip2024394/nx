/**
 * /me/shop — the seller's workspace.
 *
 * Deliberately kept inside the existing /me surface so there's no new
 * top-level nav concept — "Manage my shop" on the account page simply
 * routes here. Visitors / guests are turned away server-side; only a
 * claimed user can run a shop.
 */
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getOrCreateVisitor } from '@/lib/session/session';
import { ensureFreeSubscription, listProductsByShop } from '@/lib/data/store';
import { SHOP_PLANS } from '@/lib/plans';
import PageShell from '@/components/PageShell';
import BackToSettings from '@/components/BackToSettings';
import ShopWorkspace from '@/components/ShopWorkspace';
import ShopToggles from './ShopToggles';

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

  // Owner directive 2026-12-22: the first page of the seller's shop
  // must carry the shop name. The shop's identity is the owner's
  // `displayName` (the same string the public surface at `/[slug]` uses
  // as the shop title) — surfacing it here means the seller lands on
  // their own shop and sees whose shop it is, not just a generic
  // "Your shop" header. The subtitle switches to a first-upload nudge
  // when the shop is empty.
  const shopName = me.displayName.trim();
  const isEmptyShop = products.length === 0;
  const subtitle = isEmptyShop
    ? 'Upload your first product — your first 5 published listings are free.'
    : 'Everything you sell, in one place.';

  return (
    <PageShell title={shopName} subtitle={subtitle} wallpaperSrc="/nex-wallpaper-phone.png?v=2">
      <BackToSettings />
      <ShopToggles user={me} />
      <div style={{ margin: '8px 0 12px' }}>
        <Link
          href="/me/shop/settings"
          style={{
            display: 'inline-block',
            padding: '7px 12px',
            borderRadius: 8,
            background: 'rgba(0,0,0,0.55)',
            border: '1px solid rgba(255,114,0,0.5)',
            color: '#ffb074',
            fontSize: 13,
            textDecoration: 'none',
          }}
        >
          Shop basics →
        </Link>
      </div>
      <ShopWorkspace
        initialProducts={products}
        allowance={plan.productAllowance}
      />
    </PageShell>
  );
}
