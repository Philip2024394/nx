/**
 * /me/shop/new/[dept]/[cat] — composed product-create form.
 *
 * Step 2 of the ported product-create flow (owner-authorised NEX
 * Complete Product System Port mandate, Stage 2 · 2026-12-22).
 *
 * Resolves the CategorySpec for the (dept, cat) URL pair on the
 * server; if the pair isn't registered, we 404 rather than render an
 * empty editor. Ownership gate mirrors the existing `/me/shop/new`
 * entry: visitors who aren't claimed are redirected to `/me`.
 *
 * Free-5 awareness: the surrounding PageShell carries a line reporting
 * `publishedCount / allowance`. The server still runs the cap at
 * publish time — this UI line is a courtesy signal to the seller, not
 * the gate. A seller who's reached the cap can still save a draft.
 */
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { getOrCreateVisitor } from '@/lib/session/session';
import PageShell from '@/components/PageShell';
import { ensureFreeSubscription, listProductsByShop } from '@/lib/data/store';
import { SHOP_PLANS } from '@/lib/plans';
import {
  resolveCategorySpec,
  isCategorySpecRegistered,
} from '@/lib/products/catalogue/specs';
import { findDepartment } from '@/lib/products/catalogue/departments';
import type { DepartmentId } from '@/lib/products/catalogue/departments';
import { ProductEditor } from '@/components/products/ProductEditor';
import {
  extractProductDefaults,
  migrateLegacyShopProfile,
} from '@/lib/shop/shop-profile-schema';
import { resolveMerchantBusinessCategory } from '@/lib/nex-city/store';

export const dynamic = 'force-dynamic';

type Params = Promise<{ dept: string; cat: string }>;

export default async function CreateProductPage({ params }: { params: Params }) {
  const { dept, cat } = await params;
  const me = await getOrCreateVisitor();
  if (me.state !== 'claimed') redirect('/me');

  const deptId = decodeURIComponent(dept) as DepartmentId;
  const catId = decodeURIComponent(cat);

  if (!isCategorySpecRegistered(deptId, catId)) notFound();
  const categorySpec = resolveCategorySpec(deptId, catId);
  if (!categorySpec) notFound();
  const department = findDepartment(deptId);
  const categoryEntry = department?.categories.find((c) => c.id === catId);

  // v4 2027-01-02 — Option B soft classification check. Resolve the
  // merchant's approved primary businessCategory so the ProductEditor
  // can surface a non-blocking warning when the route-selected
  // department/category diverges. `null` here = merchant has no sealed
  // primary → no warning (any product is permissible).
  const merchantBusinessCategory = await resolveMerchantBusinessCategory(me.id);

  const sub = await ensureFreeSubscription(me.id);
  const plan = SHOP_PLANS[sub.planId];
  const published = await listProductsByShop(me.id, { onlyPublished: true });
  const publishedCount = published.length;
  const allowance = plan.productAllowance;
  const remaining = Math.max(0, allowance - publishedCount);
  const isFreePlan = sub.planId === 'free';

  const title = categoryEntry?.label ?? categorySpec.label;
  const subtitle = department ? `${department.label} · new listing` : 'New listing';

  return (
    <PageShell title={title} subtitle={subtitle}>
      <div className="mb-4 flex items-center justify-between gap-2 text-xs">
        <Link href="/me/shop/new/category" className="text-brand-500 font-semibold">
          ← Change category
        </Link>
        <span className="text-ink-400">
          {publishedCount} of {allowance} published
          {isFreePlan ? ' · free' : ''}
        </span>
      </div>
      {isFreePlan && remaining > 0 && (
        <div className="mb-4 rounded-xl border border-ink-100 bg-ink-50 p-3 text-xs text-ink-700">
          Publishing this listing will use 1 of your {remaining} remaining
          free slot{remaining === 1 ? '' : 's'}. Save as a draft to keep
          working without using a slot.
        </div>
      )}
      <ProductEditor
        departmentId={deptId}
        categoryId={catId}
        shopProfile={extractProductDefaults(
          me.shopProfile ? migrateLegacyShopProfile(me.shopProfile) : null,
        )}
        merchantBusinessCategory={merchantBusinessCategory}
      />
    </PageShell>
  );
}
