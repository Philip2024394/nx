/**
 * /me/shop/new — add a new listing.
 *
 * One journey, three types. In Stage A only Physical is implemented;
 * Service and Digital are shown as "Next phase" so sellers can see
 * what's coming without being able to start a flow that doesn't exist
 * yet. When ?type=physical is on the URL the editor renders inline —
 * otherwise the type picker is shown first.
 */
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getOrCreateVisitor } from '@/lib/session/session';
import { getSubscription, listProductsByShop, setSubscription } from '@/lib/data/store';
import { SHOP_PLANS } from '@/lib/plans';
import PageShell from '@/components/PageShell';
import ListingEditor from '@/components/ListingEditor';

export const dynamic = 'force-dynamic';

export default async function NewListingPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string }>;
}) {
  const sp = await searchParams;
  const me = await getOrCreateVisitor();
  if (me.state !== 'claimed') redirect('/me');

  let sub = await getSubscription(me.id);
  if (!sub) {
    sub = await setSubscription({
      userId: me.id, planId: 'free', market: null, status: 'none', billingActive: false,
    });
  }
  const plan = SHOP_PLANS[sub.planId];
  const published = await listProductsByShop(me.id, { onlyPublished: true });

  if (sp.type === 'physical') {
    return (
      <PageShell title="New listing" subtitle="A physical item you ship.">
        <div className="mb-4 text-xs">
          <Link href="/me/shop" className="text-brand-500 font-semibold">← Back to shop</Link>
        </div>
        <ListingEditor
          allowance={plan.productAllowance}
          publishedCount={published.length}
        />
      </PageShell>
    );
  }

  return (
    <PageShell title="New listing" subtitle="What are you listing?">
      <div className="mb-4 text-xs">
        <Link href="/me/shop" className="text-brand-500 font-semibold">← Back to shop</Link>
      </div>
      <div className="flex flex-col gap-3">
        <Link
          href="/me/shop/new?type=physical"
          className="rounded-xl border border-ink-100 p-4 hover:bg-ink-50 flex items-start gap-3"
        >
          <span className="w-10 h-10 rounded-xl bg-brand-500 text-white grid place-items-center shadow-[0_4px_12px_rgba(255,114,0,0.35)]">
            <BoxIcon />
          </span>
          <div className="min-w-0">
            <div className="font-semibold text-ink-700 text-sm">Physical item</div>
            <div className="text-xs text-ink-400">Something you ship to a buyer.</div>
          </div>
        </Link>

        <div className="rounded-xl border border-ink-100 p-4 flex items-start gap-3 opacity-60" aria-disabled>
          <span className="w-10 h-10 rounded-xl bg-ink-100 text-ink-400 grid place-items-center">
            <ClockIcon />
          </span>
          <div className="min-w-0">
            <div className="font-semibold text-ink-700 text-sm">Service</div>
            <div className="text-xs text-ink-400">Something you do for a buyer. Next phase.</div>
          </div>
        </div>

        <div className="rounded-xl border border-ink-100 p-4 flex items-start gap-3 opacity-60" aria-disabled>
          <span className="w-10 h-10 rounded-xl bg-ink-100 text-ink-400 grid place-items-center">
            <FileIcon />
          </span>
          <div className="min-w-0">
            <div className="font-semibold text-ink-700 text-sm">Digital download</div>
            <div className="text-xs text-ink-400">A file buyers can download. Next phase.</div>
          </div>
        </div>
      </div>
    </PageShell>
  );
}

function BoxIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 8l-9 4-9-4" />
      <path d="M21 8v8a2 2 0 0 1-1 1.73l-7 4a2 2 0 0 1-2 0l-7-4A2 2 0 0 1 3 16V8" />
      <path d="M21 8L12 3 3 8" />
    </svg>
  );
}
function ClockIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="10" />
      <path d="M12 6v6l4 2" />
    </svg>
  );
}
function FileIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <path d="M14 2v6h6" />
    </svg>
  );
}
