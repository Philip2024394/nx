/**
 * /hq/accounts/[id]/shop/new/[dept]/[cat] — HQ product-create editor.
 *
 * Owner-sealed 2026-12-29 (world-class ecommerce product editor parity).
 *
 * Resolves the CategorySpec for the (dept, cat) pair and mounts the
 * shared ProductEditor against the HQ create endpoint. On success,
 * routes back to the account detail page's Shop tab.
 */
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdminForPage } from '@/lib/hq/server/require-admin';
import { getHqManagedUser } from '@/lib/hq/accounts/store';
import {
  resolveCategorySpec,
  isCategorySpecRegistered,
} from '@/lib/products/catalogue/specs';
import {
  findDepartment,
  type DepartmentId,
} from '@/lib/products/catalogue/departments';
import { ProductEditor } from '@/components/products/ProductEditor';
import {
  extractProductDefaults,
  migrateLegacyShopProfile,
} from '@/lib/shop/shop-profile-schema';
import { resolveMerchantBusinessCategory } from '@/lib/nex-city/store';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type Params = Promise<{ id: string; dept: string; cat: string }>;
type Search = Promise<{ kw?: string }>;

export default async function HqCreateProductPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: Search;
}) {
  const ctx = await requireAdminForPage();
  if (!ctx) notFound();

  const { id, dept, cat } = await params;
  const sp = await searchParams;
  const owner = await getHqManagedUser(id);
  if (!owner) notFound();

  // Keywords arrive comma-separated from the picker. Parse here so we
  // pass a clean string through to the editor (same shape it expects
  // for its tags input: a comma-separated text blob).
  const initialTags = (sp.kw ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0)
    .slice(0, 5)
    .join(', ');

  const deptId = decodeURIComponent(dept) as DepartmentId;
  const catId = decodeURIComponent(cat);

  if (!isCategorySpecRegistered(deptId, catId)) notFound();
  const categorySpec = resolveCategorySpec(deptId, catId);
  if (!categorySpec) notFound();

  const department = findDepartment(deptId);
  const categoryEntry = department?.categories.find((c) => c.id === catId);

  // Option B — surface the HQ-authored editor's soft classification
  // banner using the managed account's approved businessCategory. Same
  // observational-only contract as the seller flow; HQ is not granted
  // an "override the warning" path beyond publishing as usual.
  const merchantBusinessCategory = await resolveMerchantBusinessCategory(owner.id);

  const title = categoryEntry?.label ?? categorySpec.label;
  const subtitle = department ? `${department.label} · new listing (HQ)` : 'New listing (HQ)';

  return (
    <div>
      <div style={{ marginBottom: 12 }}>
        <Link
          href={`/hq/accounts/${id}/shop/new`}
          style={{ color: '#f97316', textDecoration: 'none', fontSize: 13, fontWeight: 500 }}
        >
          ← Change category
        </Link>
      </div>
      <h1 style={{ fontSize: 28, marginBottom: 4, color: '#0f172a', fontWeight: 600 }}>
        {title}
      </h1>
      <p style={{ color: '#475569', marginBottom: 20, fontSize: 13 }}>
        {subtitle} · for{' '}
        <code style={codeStyle}>{owner.displayName ?? owner.id.slice(0, 8) + '…'}</code>
      </p>

      <div style={cardStyle}>
        <ProductEditor
          departmentId={deptId}
          categoryId={catId}
          businessId={owner.id}
          submitUrl={`/api/hq/shops/${encodeURIComponent(owner.id)}/products`}
          redirectOnSuccess={`/hq/accounts/${id}`}
          initialTags={initialTags || undefined}
          shopProfile={extractProductDefaults(
            owner.shopProfile
              ? migrateLegacyShopProfile(owner.shopProfile)
              : null,
          )}
          merchantBusinessCategory={merchantBusinessCategory}
        />
      </div>
    </div>
  );
}

const cardStyle: React.CSSProperties = {
  background: '#ffffff',
  border: '1px solid #e5e7eb',
  borderRadius: 10,
  padding: 20,
  boxShadow: '0 1px 2px rgba(15,23,42,0.04)',
};
const codeStyle: React.CSSProperties = {
  background: '#f1f5f9',
  padding: '1px 6px',
  borderRadius: 4,
  fontSize: 12,
  color: '#0f172a',
};
