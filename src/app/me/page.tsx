import { getOrCreateVisitor } from '@/lib/session/session';
import { getSubscription, listProductsByShop } from '@/lib/data/store';
import { SHOP_PLANS } from '@/lib/plans';
import ShopManager from '@/components/ShopManager';

export const dynamic = 'force-dynamic';

export default async function MePage() {
  const me = await getOrCreateVisitor();
  const products = me.state === 'guest' ? [] : await listProductsByShop(me.id);
  const sub = me.state === 'guest' ? null : await getSubscription(me.id);
  const plan = sub ? SHOP_PLANS[sub.planId] : SHOP_PLANS.free;

  return (
    <main className="min-h-screen max-w-md mx-auto bg-white px-5 py-6">
      <header className="flex items-baseline justify-between">
        <h1 className="text-xl font-bold">Your account</h1>
        <a href="/" className="text-xs text-brand-500">Home</a>
      </header>

      <section className="mt-4 rounded-xl bg-ink-50 p-4 text-sm">
        <div className="text-xs text-ink-400">Identity</div>
        <div className="font-mono mt-1">{me.nexId}</div>
        <div className="mt-1">{me.displayName}{me.slug ? ` · @${me.slug}` : ''}</div>
        <div className="text-xs text-ink-400 mt-1">State: {me.state}</div>
        {me.state === 'guest' && (
          <a href="/claim" className="mt-3 inline-block rounded-md bg-brand-500 text-white px-3 py-1 text-sm">Claim my NEX ID</a>
        )}
      </section>

      {me.state !== 'guest' && (
        <>
          <section className="mt-6">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-ink-400">Shop plan</h2>
            <div className="mt-2 rounded-xl border border-ink-100 p-4">
              <div className="flex items-center justify-between">
                <div>
                  <div className="font-semibold">{plan.id === 'free' ? 'Free shop' : plan.id === 'uk_monthly' ? 'UK Shop Plan' : 'Asia Shop Plan'}</div>
                  <div className="text-xs text-ink-400">
                    {plan.priceMinor === null ? 'Five free published products' : `£${(plan.priceMinor/100).toFixed(2)} / month · publish beyond 5 products`}
                  </div>
                </div>
                {plan.id === 'free' && <a href="/plans" className="text-brand-500 text-sm font-medium">Upgrade</a>}
              </div>
            </div>
          </section>

          <section className="mt-6">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-ink-400">Your products</h2>
            <ShopManager initialProducts={products.map((p) => ({ ...p }))} allowance={plan.productAllowance} />
          </section>
        </>
      )}
    </main>
  );
}
