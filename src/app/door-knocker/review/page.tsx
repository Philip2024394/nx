/**
 * /door-knocker/review — public leave-a-review landing.
 *
 * Reached from the carousel header "Leave a review →" link on
 * /door-knocker. A visitor needs an order ref (minted at purchase) to
 * submit, and submissions queue for HQ admin moderation before they
 * appear in the public carousel.
 *
 * Owner invariant (2026-12-19): purchase and review submission are
 * both pending separate authorisation. This page MUST NOT accept a
 * submission silently and MUST NOT mint fake order refs. It renders
 * the form and tells the user — in body copy and in the inline notice
 * on a submit attempt — that the API returns 503
 * `review_submission_not_live` today.
 *
 * The form itself lives in `./_form.tsx` so this server component can
 * stay small and the interactive state stays client-side.
 */
import Link from 'next/link';
import PhoneFrame from '@/components/PhoneFrame';
import ReviewSubmitForm from './_form';

export const dynamic = 'force-dynamic';

// Layout policy (owner directive, sealed): on desktop this page
// renders inside the iPhone chassis via <PhoneFrame/>; on mobile the
// chassis is dropped.

type PackageId = 'starter' | 'professional' | 'elite';
const KNOWN_PACKAGES: ReadonlySet<PackageId> = new Set(['starter', 'professional', 'elite']);

function toPackageId(raw: string | string[] | undefined): PackageId | null {
  if (typeof raw !== 'string') return null;
  return (KNOWN_PACKAGES as Set<string>).has(raw) ? (raw as PackageId) : null;
}

export default async function LeaveReviewPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const pkg = toPackageId(sp.package);

  return (
    <main className="min-h-screen bg-ink-50/50 sm:bg-ink-100/40">
      <PhoneFrame ariaLabel="Door Knocker review — mobile preview">
      <div className="px-5 py-10">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-brand-500/10 text-brand-600 text-[11px] font-bold uppercase tracking-[0.18em]">
          NEX · Door Knocker reviews
        </div>
        <h1 className="mt-4 text-3xl sm:text-4xl font-black tracking-tight text-ink-900">
          Leave a review
        </h1>
        <p className="mt-3 text-[15px] text-ink-700 leading-relaxed">
          Only shops who have run a Door Knocker campaign can post a
          review. You&apos;ll need the <strong>order reference</strong>{' '}
          we mint when a campaign is purchased — it looks like
          <code className="mx-1 px-1.5 py-0.5 rounded bg-ink-100 font-mono text-[12px]">
            DK-YYYYMMDD-XXXXXX
          </code>
          . Every submission goes to NEX HQ for moderation before it
          appears on the public carousel.
        </p>

        <div className="mt-6 rounded-xl border border-amber-300 bg-amber-50 p-4 text-[13px] text-amber-900 leading-relaxed">
          <strong className="block text-amber-900">
            Submissions aren&apos;t live yet.
          </strong>
          The payment lane and the order-ref store are pending separate
          owner authorisation. Until they are both wired, this form&apos;s
          API returns{' '}
          <code className="font-mono text-amber-900">
            503 review_submission_not_live
          </code>{' '}
          and nothing is stored. You can preview the form flow below —
          we just can&apos;t accept a real submission from this build.
        </div>

        <div className="mt-8">
          <ReviewSubmitForm defaultPackageId={pkg} />
        </div>

        <div className="mt-10">
          <Link
            href="/door-knocker"
            className="text-[13px] text-ink-700 hover:text-brand-600 underline underline-offset-4 decoration-ink-200 hover:decoration-brand-500"
          >
            ← Back to Door Knocker packages
          </Link>
        </div>
      </div>
      </PhoneFrame>
    </main>
  );
}
