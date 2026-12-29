/**
 * /hq/accounts/[id]/shop/new — HQ category picker (dropdowns).
 *
 * Owner-sealed 2026-12-29: cascading department → subcategory dropdowns
 * plus an optional 5-keyword search field. Server shell handles the
 * admin gate + owner lookup; the interactive form is a client child.
 *
 * Selecting Continue routes to:
 *   /hq/accounts/<id>/shop/new/<dept>/<cat>?kw=<csv>
 */
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdminForPage } from '@/lib/hq/server/require-admin';
import { getHqManagedUser } from '@/lib/hq/accounts/store';
import { HqCategoryPicker } from './HqCategoryPicker';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function HqPickCategoryPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const ctx = await requireAdminForPage();
  if (!ctx) notFound();

  const { id } = await params;
  const owner = await getHqManagedUser(id);
  if (!owner) notFound();

  const ownerLabel = owner.displayName ?? `${owner.id.slice(0, 8)}…`;

  return (
    <div>
      <div style={{ marginBottom: 12 }}>
        <Link
          href={`/hq/accounts/${id}`}
          style={{ color: '#f97316', textDecoration: 'none', fontSize: 13, fontWeight: 500 }}
        >
          ← Back to account
        </Link>
      </div>
      <h1 style={{ fontSize: 28, marginBottom: 4, color: '#0f172a', fontWeight: 600 }}>
        Add product
      </h1>
      <p style={{ color: '#475569', marginBottom: 20, fontSize: 13 }}>
        Pick a department and subcategory, add optional search keywords, then
        continue to the full editor. HQ create bypasses the free-5 publishing
        cap and the promo gate.
      </p>

      <HqCategoryPicker accountId={id} ownerLabel={ownerLabel} />
    </div>
  );
}
