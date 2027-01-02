/**
 * /hq/city-category-mismatch — HQ review queue for product ↔ merchant
 * category mismatches (Option B). Owner-sealed 2027-01-02.
 *
 * What this surface is:
 *   • A read+triage view of `city_category_mismatch_reviews`.
 *   • Rows arrive here after a product whose sealed category diverges
 *     from the merchant's approved `businessCategory` is published.
 *   • Nothing here blocks the product. Triage only updates
 *     `status` — 'approved' (legitimate outside-category listing) or
 *     'flagged' (misuse — downstream discovery may suppress from
 *     themed-street listings).
 *
 * Doctrine reminders enforced by this file:
 *   • `pending` is NOT "HQ approved". Only `status === 'approved'`
 *     written by HQ qualifies. The UI copy makes that explicit.
 *   • No badge, no rank, no derived "HQ approved" flag is computed
 *     from the mere existence of a row.
 *   • Opaque 404 discipline: non-HQ visitors never learn this page
 *     exists. The layout's parallel admin check renders bare chrome;
 *     our own `notFound()` produces the opaque body.
 *
 * Permission: `city:environments:manage` (see
 * `lib/nex-city/permissions.ts#isCityManager`). Mirrors the
 * `/hq/city-environments` page and the two existing API routes.
 */
import { notFound } from 'next/navigation';
import { requireAdminForPage } from '@/lib/hq/server/require-admin';
import { isCityManager } from '@/lib/nex-city/permissions';
import { listCategoryMismatchReviews } from '@/lib/nex-city/store';
import { getUser } from '@/lib/data/store';
import { getProduct } from '@/lib/data/store';
import {
  summarizeReviewQueue,
  parseReviewStatusParam,
  type ReviewStatus,
} from '@/lib/nex-city/category-mismatch-queue';
import { formatMerchantCategoryLabel } from '@/lib/nex-city/category-mismatch';
import type { CityCategoryMismatchReview } from '@/lib/nex-city/types';
import CategoryMismatchQueueClient, {
  type EnrichedReviewRow,
} from './Client';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

interface PageProps {
  searchParams: Promise<{ status?: string; business?: string }>;
}

export default async function HqCategoryMismatchPage({ searchParams }: PageProps) {
  const ctx = await requireAdminForPage();
  if (!ctx) notFound();
  if (!isCityManager(ctx.role)) notFound();

  const params = await searchParams;
  const statusFilter: ReviewStatus | null = parseReviewStatusParam(
    params.status ?? null,
  );
  const businessFilter: string | null =
    typeof params.business === 'string' && params.business.length > 0
      ? params.business
      : null;

  // Totals always reflect the unfiltered universe so the counts panel
  // does not lie when HQ narrows down. The table below applies filters.
  const [allRows, filteredRows] = await Promise.all([
    listCategoryMismatchReviews(),
    listCategoryMismatchReviews({
      ...(statusFilter ? { status: statusFilter } : {}),
      ...(businessFilter ? { businessId: businessFilter } : {}),
    }),
  ]);

  const summary = summarizeReviewQueue(allRows);
  const enriched = await enrichRows(filteredRows);

  return (
    <div>
      <h1 style={{ fontSize: 28, marginBottom: 4, color: '#0f172a', fontWeight: 600 }}>
        Category Mismatch Reviews
      </h1>
      <p style={{ color: '#475569', marginBottom: 20, fontSize: 13, maxWidth: 780 }}>
        Products whose sealed department/category diverges from the
        merchant&rsquo;s approved business category. A row here is{' '}
        <strong>observational</strong> — the product is already live on
        the merchant&rsquo;s own shop. <code>pending</code> is{' '}
        <em>not</em> &ldquo;HQ approved&rdquo;. Only an explicit{' '}
        <code>approved</code> status written by HQ qualifies. Flagging a
        row does not unpublish the product; downstream discovery may
        suppress flagged products from themed-street listings.
      </p>

      <section
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(4, 1fr)',
          gap: 16,
          marginBottom: 24,
        }}
      >
        <Card title="Pending" value={summary.totals.pending} accent="#b45309" />
        <Card title="Approved" value={summary.totals.approved} accent="#166534" />
        <Card title="Flagged" value={summary.totals.flagged} accent="#991b1b" />
        <Card title="Total" value={summary.totals.total} />
      </section>

      <CategoryMismatchQueueClient
        rows={enriched}
        statusFilter={statusFilter}
        businessFilter={businessFilter}
        reviewerId={ctx.user.id}
      />

      <p style={{ marginTop: 24, color: '#64748b', fontSize: 12 }}>
        Migration <code>0061_city_category_mismatch_reviews.sql</code>{' '}
        is authored but <strong>unapplied</strong>. The review queue
        reads from the NEX City in-process store until owner apply-auth.
      </p>
    </div>
  );
}

/**
 * Attach merchant + product + human-readable category labels to every
 * row for rendering. Single-shot lookups by id — the queue is expected
 * to be small (HQ reviews it as a to-do list, not a firehose).
 */
async function enrichRows(
  rows: readonly CityCategoryMismatchReview[],
): Promise<EnrichedReviewRow[]> {
  const out: EnrichedReviewRow[] = [];
  const userCache = new Map<string, Awaited<ReturnType<typeof getUser>>>();
  const productCache = new Map<string, Awaited<ReturnType<typeof getProduct>>>();

  for (const row of rows) {
    let merchant = userCache.get(row.businessId);
    if (merchant === undefined) {
      merchant = await getUser(row.businessId);
      userCache.set(row.businessId, merchant);
    }
    let product = productCache.get(row.productId);
    if (product === undefined) {
      product = await getProduct(row.productId);
      productCache.set(row.productId, product);
    }

    out.push({
      row,
      merchantDisplayName: merchant?.displayName ?? '(unknown merchant)',
      merchantNexId: merchant?.nexId ?? null,
      productName: product?.name ?? '(unknown product)',
      productPublished: product?.published ?? false,
      merchantCategoryLabel: formatMerchantCategoryLabel(
        row.merchantBusinessCategory,
      ),
      productDepartmentLabel: formatMerchantCategoryLabel(
        row.productDepartmentId,
      ),
      productCategoryLabel: formatMerchantCategoryLabel(row.productCategoryId),
    });
  }
  return out;
}

function Card({
  title,
  value,
  accent,
}: {
  title: string;
  value: number | string;
  accent?: string;
}) {
  return (
    <div
      style={{
        background: '#fff',
        border: '1px solid #e2e8f0',
        borderRadius: 8,
        padding: 16,
      }}
    >
      <div style={{ fontSize: 12, color: '#64748b', marginBottom: 4 }}>{title}</div>
      <div
        style={{
          fontSize: 24,
          fontWeight: 600,
          color: accent ?? '#0f172a',
        }}
      >
        {value}
      </div>
    </div>
  );
}
