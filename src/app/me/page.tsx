import Link from 'next/link';
import { getOrCreateVisitor } from '@/lib/session/session';
import { getSubscription, listProductsByShop } from '@/lib/data/store';
import { SHOP_PLANS } from '@/lib/plans';
import AccountClient from '@/components/AccountClient';
import PageShell from '@/components/PageShell';

export const dynamic = 'force-dynamic';

export default async function MePage() {
  const me = await getOrCreateVisitor();
  const isClaimed = me.state === 'claimed';
  const products = isClaimed ? await listProductsByShop(me.id) : [];
  const sub = isClaimed ? await getSubscription(me.id) : null;
  const plan = sub ? SHOP_PLANS[sub.planId] : SHOP_PLANS.free;

  return (
    <PageShell
      title="Your account"
      subtitle={isClaimed ? 'Manage your profile, your shop and your access.' : 'Review your NEX Guest identity or claim it to make it yours.'}
    >
      <AccountClient user={me} />

      {isClaimed && (
        <>
          <section className="mt-8">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-ink-400">Shop plan</h2>
            <div className="mt-2 rounded-xl border border-ink-100 p-4">
              <div className="flex items-center justify-between">
                <div>
                  <div className="font-semibold">{plan.id === 'free' ? 'Free shop' : plan.id === 'uk_monthly' ? 'UK Shop Plan' : 'Asia Shop Plan'}</div>
                  <div className="text-xs text-ink-400">
                    {plan.priceMinor === null ? 'Five free published products' : `£${(plan.priceMinor/100).toFixed(2)} / month · publish beyond 5 products`}
                  </div>
                </div>
                {plan.id === 'free' && <Link href="/plans" className="text-brand-500 text-sm font-medium">Upgrade</Link>}
              </div>
            </div>
          </section>

          <section className="mt-6">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-ink-400">Your shop</h2>
              <Link href="/me/shop" className="text-xs font-semibold text-brand-500">Manage my shop →</Link>
            </div>
            <div className="mt-2 rounded-xl border border-ink-100 p-4 text-sm text-ink-700">
              {products.length === 0 ? (
                <>
                  No listings yet.{' '}
                  <Link href="/me/shop/new" className="font-semibold text-brand-500">Add your first</Link>.
                </>
              ) : (
                <>
                  <span className="font-semibold">{products.filter((p) => p.published).length}</span>
                  <span className="text-ink-400"> of {plan.productAllowance} published · </span>
                  <span className="font-semibold">{products.length}</span>
                  <span className="text-ink-400"> total</span>
                </>
              )}
            </div>
          </section>
        </>
      )}
    </PageShell>
  );
}
