/**
 * /me/shop/new/category — department + category picker.
 *
 * Step 1 of the ported product-create flow (owner-authorised NEX
 * Complete Product System Port mandate, Stage 2 · 2026-12-22).
 *
 * Renders the sealed 30-department taxonomy and the categories that
 * have a registered CategorySpec (any category without a spec is NOT
 * offered — matching the registry rule in
 * `@/lib/products/catalogue/specs/index.ts`). Selecting a category
 * routes to `/me/shop/new/[departmentId]/[categoryId]` where the full
 * composed editor renders.
 *
 * Preserves the ownership gate used by the existing `/me/shop/new`
 * entry: visitors who aren't claimed are redirected to `/me`.
 *
 * Free-5 awareness: shows the seller their `publishedCount / allowance`
 * at the top, and when the published slots are full it caps the step
 * off — the category tiles are disabled and an upgrade prompt is
 * surfaced instead of letting the seller walk through the flow only to
 * be blocked at publish time. A seller at cap can still save drafts
 * via the editor directly, but the natural path encourages upgrade.
 */
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getOrCreateVisitor } from '@/lib/session/session';
import PageShell from '@/components/PageShell';
import { ensureFreeSubscription, listProductsByShop } from '@/lib/data/store';
import { SHOP_PLANS } from '@/lib/plans';
import { DEPARTMENTS } from '@/lib/products/catalogue/departments';
import { isCategorySpecRegistered } from '@/lib/products/catalogue/specs';

export const dynamic = 'force-dynamic';

export default async function PickCategoryPage() {
  const me = await getOrCreateVisitor();
  if (me.state !== 'claimed') redirect('/me');

  // CC-W3-1: strictly create-if-absent; preserves any existing paid row.
  const sub = await ensureFreeSubscription(me.id);
  const plan = SHOP_PLANS[sub.planId];
  const published = await listProductsByShop(me.id, { onlyPublished: true });
  const publishedCount = published.length;
  const allowance = plan.productAllowance;
  const atCap = publishedCount >= allowance;
  const isFreePlan = sub.planId === 'free';

  return (
    <PageShell title="Pick a category" subtitle="Where should this listing live?">
      <div className="mb-4 flex items-center justify-between gap-2 text-xs">
        <Link href="/me/shop" className="text-brand-500 font-semibold">
          ← Back to shop
        </Link>
        <span className="text-ink-400">
          {publishedCount} of {allowance} published
          {isFreePlan ? ' · free' : ''}
        </span>
      </div>

      {atCap && (
        <div className="mb-4 rounded-xl border border-ink-100 bg-brand-500/5 p-3 text-xs text-ink-700">
          You&apos;ve used all {allowance} free published slots.{' '}
          <Link href="/plans" className="font-semibold text-brand-500">
            See Shop Plan
          </Link>{' '}
          to list more, or delete a published listing to free a slot.
        </div>
      )}

      {!atCap && publishedCount === 0 && isFreePlan && (
        <div className="mb-4 rounded-xl border border-ink-100 bg-ink-50 p-3 text-xs text-ink-700">
          Your first 5 published listings are free. Pick a category below to
          get started.
        </div>
      )}

      <div className="flex flex-col gap-5">
        {DEPARTMENTS.map((dept) => {
          const registered = dept.categories.filter((cat) =>
            isCategorySpecRegistered(dept.id, cat.id),
          );
          if (registered.length === 0) return null;
          return (
            <section key={dept.id}>
              <header className="mb-2">
                <h2 className="font-semibold text-ink-700 text-sm">{dept.label}</h2>
                <p className="text-xs text-ink-400">{dept.blurb}</p>
              </header>
              <ul className="grid grid-cols-2 md:grid-cols-3 gap-2">
                {registered.map((cat) => {
                  const href = `/me/shop/new/${encodeURIComponent(dept.id)}/${encodeURIComponent(cat.id)}`;
                  if (atCap) {
                    return (
                      <li key={cat.id}>
                        <span
                          aria-disabled="true"
                          className="block rounded-xl border border-ink-100 p-3 text-sm text-ink-400 opacity-60 cursor-not-allowed"
                        >
                          {cat.label}
                        </span>
                      </li>
                    );
                  }
                  return (
                    <li key={cat.id}>
                      <Link
                        href={href}
                        className="block rounded-xl border border-ink-100 p-3 hover:bg-ink-50 text-sm text-ink-700"
                      >
                        {cat.label}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
    </PageShell>
  );
}
