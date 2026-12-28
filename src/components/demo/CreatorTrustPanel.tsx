'use client';

/**
 * Creator Trust & Performance popup panel (owner directive 2026-12-26).
 *
 * Opens over the full-screen creator feed when the user taps one of the
 * right-side trust buttons. Closes back to the feed — no navigation.
 *
 * Each view renders a headline metric, a set of supporting metrics
 * with horizontal scale bars, the denominator behind every percentage
 * (NEX trust rule 2) and a `lastUpdated` line (rule 6). When the
 * creator is flagged `isNewCreator`, every view substitutes a "New
 * creator — building track record" card instead of showing
 * percentages derived from one or two jobs (rule 5).
 *
 * Illustrative-only caveat is rendered at the foot of every view
 * because the data in `DemoCreatorTrust` is seeded demo data, not NEX
 * records. The real version of this panel will read from the trust
 * aggregator once the operational Hire journey ships.
 */
import { useEffect, useMemo, useState } from 'react';
import type { DemoCreatorIdentity, DemoCreatorTrust } from '@/lib/demo/creator-services';
import {
  describeReviewError,
  findHireConversationByProjectCode,
  getReviewsForCreator,
  submitReview,
  type SubmittedReview,
} from '@/lib/demo/review-store';
import {
  isProjectCodeShape,
  normaliseProjectCode,
} from '@/lib/demo/project-code';

export type TrustView =
  | 'performance'
  | 'reviews'
  | 'delivery'
  | 'trust'
  | 'projects'
  | 'about';

interface Props {
  creator: DemoCreatorIdentity;
  view: TrustView;
  onClose: () => void;
}

const VIEW_TITLE: Record<TrustView, string> = {
  performance: 'Performance',
  reviews: 'Reviews',
  delivery: 'Delivery',
  trust: 'Trust & disputes',
  projects: 'Projects',
  about: 'About',
};

export function CreatorTrustPanel({ creator, view, onClose }: Props) {
  // ESC closes the panel — matches native sheet behaviour.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const t = creator.trust;

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-black/60 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={`${creator.displayName} — ${VIEW_TITLE[view]}`}
      data-testid="creator-trust-panel"
      onClick={onClose}
    >
      <section
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-md overflow-hidden rounded-t-3xl bg-white text-ink-900 shadow-[0_-8px_32px_rgba(0,0,0,0.35)]"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        {/* Drag-handle hint */}
        <div aria-hidden className="mx-auto mt-2 h-1 w-10 rounded-full bg-ink-200" />

        {/* Header — creator name removed per owner directive
            2026-12-26 pm; the panel slides up from the creator's own
            feed post so the identity is already in context. */}
        <header className="flex items-center justify-between gap-3 px-5 pt-3 pb-2">
          <div className="min-w-0">
            <h2 className="truncate text-lg font-semibold text-ink-900">
              {VIEW_TITLE[view]}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close panel"
            data-testid="creator-trust-close"
            className="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-ink-100 text-ink-700 hover:bg-ink-200"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden>
              <path d="M18.3 5.7L12 12l6.3 6.3-1.4 1.4L10.6 13.4 4.3 19.7 2.9 18.3 9.2 12 2.9 5.7 4.3 4.3l6.3 6.3L16.9 4.3z" />
            </svg>
          </button>
        </header>

        <div className="max-h-[70dvh] overflow-y-auto px-5 pb-6 pt-2">
          {t.isNewCreator ? (
            <NewCreatorCard trust={t} view={view} />
          ) : (
            <TrustViewBody trust={t} view={view} creator={creator} />
          )}

          {/* Footer — last-updated line only. The "illustrative
              figures" caveat was removed per owner directive
              2026-12-26 pm. */}
          <footer className="mt-5 border-t border-ink-100 pt-3 text-[11px] leading-snug text-ink-500">
            <div>Last updated · {formatUpdated(t.lastUpdated)}</div>
          </footer>
        </div>
      </section>
    </div>
  );
}

function NewCreatorCard({ trust, view }: { trust: DemoCreatorTrust; view: TrustView }) {
  return (
    <div
      data-testid="trust-new-creator"
      className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4"
    >
      <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-emerald-700">
        New creator
      </div>
      <h3 className="text-base font-semibold text-emerald-900">
        Building track record
      </h3>
      <p className="mt-1 text-sm leading-snug text-emerald-900/80">
        This creator has completed {trust.totalProjects}{' '}
        {trust.totalProjects === 1 ? 'project' : 'projects'} on NEX so
        far. Percentages aren&rsquo;t shown yet — a handful of jobs
        isn&rsquo;t enough to fairly judge{' '}
        {view === 'performance'
          ? 'performance'
          : view === 'delivery'
            ? 'delivery reliability'
            : view === 'trust'
              ? 'dispute history'
              : view === 'reviews'
                ? 'review balance'
                : 'repeat-customer behaviour'}
        .
      </p>
      {view === 'reviews' && trust.reviews.verifiedReviewCount > 0 && (
        <div className="mt-3 rounded-xl bg-white p-3 text-xs text-ink-700">
          <div className="font-semibold text-ink-900">
            Verified reviews so far
          </div>
          <div className="mt-0.5 text-ink-500">
            {trust.reviews.verifiedReviewCount} verified ·{' '}
            {trust.reviews.averageRating.toFixed(1)} avg
          </div>
        </div>
      )}
      {view === 'about' && (
        <AboutBlock trust={trust} compact />
      )}
    </div>
  );
}

function TrustViewBody({
  trust,
  view,
  creator,
}: {
  trust: DemoCreatorTrust;
  view: TrustView;
  creator: DemoCreatorIdentity;
}) {
  if (view === 'performance') return <PerformanceView trust={trust} />;
  if (view === 'reviews') return <ReviewsView trust={trust} creator={creator} />;
  if (view === 'delivery') return <DeliveryView trust={trust} />;
  if (view === 'trust') return <DisputesView trust={trust} />;
  if (view === 'projects') return <ProjectsView trust={trust} />;
  return <AboutView trust={trust} />;
}

/* ─────────── Performance ─────────── */
function PerformanceView({ trust }: { trust: DemoCreatorTrust }) {
  const onTime = pct(trust.performance.onTimeDeliveredCount, trust.totalProjects);
  const completed = pct(trust.performance.completedCount, trust.totalProjects);
  const disputeFree = pct(trust.performance.disputeFreeCount, trust.totalProjects);

  return (
    <div>
      <Headline value={`${onTime}%`} label="Projects delivered on time" />
      <div className="mt-4 space-y-3">
        <MetricBar
          label="Customer rating"
          value={`${trust.reviews.averageRating.toFixed(1)} / 5`}
          pct={(trust.reviews.averageRating / 5) * 100}
          denom={`${trust.reviews.reviewCount} reviews`}
        />
        <MetricBar
          label="On-time delivery"
          value={`${onTime}%`}
          pct={onTime}
          denom={`${trust.performance.onTimeDeliveredCount} of ${trust.totalProjects} projects`}
        />
        <MetricBar
          label="Project completion"
          value={`${completed}%`}
          pct={completed}
          denom={`${trust.performance.completedCount} of ${trust.totalProjects} projects`}
        />
        <MetricBar
          label="Dispute-free projects"
          value={`${disputeFree}%`}
          pct={disputeFree}
          denom={`${trust.performance.disputeFreeCount} of ${trust.totalProjects} projects`}
        />
      </div>
    </div>
  );
}

/* ─────────── Reviews ─────────── */
function ReviewsView({
  trust,
  creator,
}: {
  trust: DemoCreatorTrust;
  creator: DemoCreatorIdentity;
}) {
  const { averageRating, reviewCount, verifiedReviewCount, distribution, featuredQuote } =
    trust.reviews;
  const stars = [5, 4, 3, 2, 1] as const;

  // Submitted demo reviews — kept in state so the panel re-renders
  // after a successful submission without needing the parent to
  // pass data down.
  const [submitted, setSubmitted] = useState<SubmittedReview[]>(() =>
    getReviewsForCreator(creator.id),
  );

  // Merged view: seeded illustrative figures + any demo-submitted
  // reviews pinned to a real project code. The merged distribution
  // recomputes so the slider reflects both.
  const merged = useMemo(() => {
    const distCopy: number[] = [...distribution];
    let totalRating = averageRating * reviewCount;
    let totalCount = reviewCount;
    let totalVerified = verifiedReviewCount;
    for (const r of submitted) {
      distCopy[r.rating - 1] = (distCopy[r.rating - 1] ?? 0) + 1;
      totalRating += r.rating;
      totalCount += 1;
      totalVerified += 1;
    }
    const avg = totalCount === 0 ? 0 : totalRating / totalCount;
    return {
      distribution: distCopy,
      averageRating: avg,
      reviewCount: totalCount,
      verifiedReviewCount: totalVerified,
    };
  }, [
    submitted,
    distribution,
    averageRating,
    reviewCount,
    verifiedReviewCount,
  ]);

  const maxStar = Math.max(...merged.distribution, 1);
  const [formOpen, setFormOpen] = useState(false);

  return (
    <div>
      <Headline value={merged.averageRating.toFixed(1)} label="Average rating" suffix="/ 5" />
      <div className="mt-1 flex items-center justify-between gap-2 text-xs text-ink-500">
        <span>
          {merged.verifiedReviewCount} verified ·{' '}
          {Math.max(merged.reviewCount - merged.verifiedReviewCount, 0)} unverified
        </span>
        <button
          type="button"
          onClick={() => setFormOpen((v) => !v)}
          data-testid="leave-review-toggle"
          className="rounded-md bg-brand-500 px-2 py-0.5 text-[11px] font-semibold text-white shadow-[0_1px_4px_rgba(255,114,0,0.35)] hover:bg-brand-600"
        >
          {formOpen ? 'Cancel' : 'Leave a review'}
        </button>
      </div>

      {formOpen && (
        <LeaveReviewForm
          creator={creator}
          onSubmitted={(r) => {
            setSubmitted((prev) => [...prev, r]);
            setFormOpen(false);
          }}
        />
      )}

      <div className="mt-4 space-y-2">
        {stars.map((s) => {
          const count = merged.distribution[s - 1] ?? 0;
          const pct = (count / maxStar) * 100;
          return (
            <div key={s} className="flex items-center gap-3 text-xs">
              <span className="w-8 flex-none text-right font-semibold text-ink-700">
                {s}★
              </span>
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-ink-100">
                <div
                  className="h-full rounded-full bg-amber-400"
                  style={{ width: `${pct}%` }}
                />
              </div>
              <span className="w-10 flex-none text-ink-500">{count}</span>
            </div>
          );
        })}
      </div>

      {submitted.length > 0 && (
        <div className="mt-4 space-y-2" data-testid="verified-review-list">
          <div className="text-[11px] font-bold uppercase tracking-wider text-ink-500">
            Verified reviews
          </div>
          {submitted
            .slice()
            .reverse()
            .map((r) => (
              <article
                key={r.projectCode}
                className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="text-amber-500" aria-label={`${r.rating} stars`}>
                    {'★'.repeat(r.rating)}
                    <span className="text-ink-300">{'★'.repeat(5 - r.rating)}</span>
                  </div>
                  <span className="font-mono text-[10px] text-emerald-800">
                    {r.projectCode}
                  </span>
                </div>
                <p className="mt-1 text-sm leading-snug text-ink-800 whitespace-pre-wrap">
                  {r.body}
                </p>
                <div className="mt-1.5 text-[11px] text-ink-500">
                  {r.authorName}
                </div>
              </article>
            ))}
        </div>
      )}

      {featuredQuote && submitted.length === 0 && (
        <figure className="mt-4 rounded-2xl border border-ink-100 bg-ink-50 p-3">
          <blockquote className="text-sm italic leading-snug text-ink-800">
            &ldquo;{featuredQuote.text}&rdquo;
          </blockquote>
          <figcaption className="mt-2 text-[11px] font-semibold uppercase tracking-wider text-ink-500">
            {featuredQuote.author}
          </figcaption>
        </figure>
      )}
    </div>
  );
}

function LeaveReviewForm({
  creator,
  onSubmitted,
}: {
  creator: DemoCreatorIdentity;
  onSubmitted: (r: SubmittedReview) => void;
}) {
  const [code, setCode] = useState('');
  const [rating, setRating] = useState<0 | 1 | 2 | 3 | 4 | 5>(0);
  const [body, setBody] = useState('');
  const [name, setName] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setErr(null);

    // Fast client-side checks — preserve exact Stage A error copy and
    // avoid round-tripping obviously invalid input through the network.
    const normCode = normaliseProjectCode(code);
    if (!isProjectCodeShape(normCode)) {
      setSubmitting(false);
      setErr(describeReviewError('bad_shape'));
      return;
    }
    if (rating < 1 || rating > 5) {
      setSubmitting(false);
      setErr(describeReviewError('bad_rating'));
      return;
    }
    const trimmedBody = body.trim();
    if (!trimmedBody) {
      setSubmitting(false);
      setErr(describeReviewError('empty_body'));
      return;
    }
    const trimmedName = name.trim();

    // Route selection — demo vs real project (owner safety rule
    // 2026-12-26 pm). A review may NEVER be written locally against a
    // real server-backed project, because that produces conflicting
    // "verified" state between the two participants. Demo mode is
    // permitted only when the project code maps to a device-local
    // conversation that has no server-side hire_enquiry_id attached.
    //
    //   • Code matches a local HireConversation without hireEnquiryId
    //     → demo project → Stage A local submitReview() only.
    //   • Code has no local match OR its local descriptor carries a
    //     hireEnquiryId → treat as a real server project → the API
    //     is the single source of truth. Any failure (503, network,
    //     non-200) surfaces an honest error. No local write occurs.
    const localDemoMatch = findHireConversationByProjectCode(normCode);
    const isDemoProject =
      localDemoMatch !== null && !localDemoMatch.hireEnquiryId;

    if (isDemoProject) {
      // Stage A local path — the conversation is demo-only.
      const result = submitReview({
        projectCode: normCode,
        creatorId: creator.id,
        rating,
        body: trimmedBody,
        authorName: trimmedName,
      });
      setSubmitting(false);
      if (!result.ok) {
        setErr(describeReviewError(result.error));
        return;
      }
      onSubmitted(result.review);
      return;
    }

    // Real-project path — server is authoritative. No local fallback.
    try {
      const res = await fetch(
        `/api/hire/projects/${encodeURIComponent(normCode)}/reviews`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            rating,
            body: trimmedBody,
            authorDisplayName: trimmedName || null,
          }),
        },
      );
      if (res.ok) {
        const data = (await res.json()) as {
          createdAtISO?: string;
          authorDisplayName?: string | null;
        };
        setSubmitting(false);
        onSubmitted({
          projectCode: normCode,
          creatorId: creator.id,
          // serviceId is not returned by the review RPC; the trust
          // panel does not display it, so an empty value is honest.
          serviceId: '',
          rating: rating as 1 | 2 | 3 | 4 | 5,
          body: trimmedBody,
          authorName:
            data.authorDisplayName ?? (trimmedName || 'Anonymous'),
          createdAtISO: data.createdAtISO || new Date().toISOString(),
        });
        return;
      }
      // Non-200 → honest error. No silent fall-through to local demo
      // state: the project is real; a failed server submission is NOT
      // a successful review.
      setSubmitting(false);
      if (res.status === 503) {
        const payload = (await res.json().catch(() => null)) as
          | { error?: string }
          | null;
        setErr(
          payload?.error === 'supabase_not_bound'
            ? 'The review service is not yet connected. Please try again later.'
            : 'Review service temporarily unavailable.',
        );
        return;
      }
      const payload = (await res.json().catch(() => null)) as
        | { error?: string; message?: string }
        | null;
      setErr(describeApiReviewError(payload?.error, payload?.message));
    } catch {
      // Network failure against a real project — honest error. Do NOT
      // silently create a local-only review.
      setSubmitting(false);
      setErr(
        'Could not reach the review service. Please check your connection and try again.',
      );
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      data-testid="leave-review-form"
      className="mt-3 rounded-2xl border border-brand-200 bg-brand-50/60 p-3"
    >
      <label className="block text-[11px] font-bold uppercase tracking-wider text-ink-600">
        NEX project code
      </label>
      <input
        type="text"
        value={code}
        onChange={(e) => setCode(e.target.value)}
        placeholder="NX-XXXX-XXXX"
        data-testid="review-code"
        className="mt-1 w-full rounded-md border border-ink-200 bg-white px-2 py-1 font-mono text-sm uppercase tracking-wider outline-none focus:border-brand-500"
        autoCapitalize="characters"
        autoCorrect="off"
        spellCheck={false}
      />

      <div className="mt-3 text-[11px] font-bold uppercase tracking-wider text-ink-600">
        Your rating
      </div>
      <div className="mt-1 flex items-center gap-1" role="radiogroup" aria-label="Rating">
        {[1, 2, 3, 4, 5].map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setRating(s as 1 | 2 | 3 | 4 | 5)}
            role="radio"
            aria-checked={rating === s}
            data-testid={`review-star-${s}`}
            className={`text-2xl leading-none transition ${
              s <= rating ? 'text-amber-500' : 'text-ink-200 hover:text-amber-300'
            }`}
          >
            ★
          </button>
        ))}
      </div>

      <label className="mt-3 block text-[11px] font-bold uppercase tracking-wider text-ink-600">
        Your review
      </label>
      <textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        rows={3}
        data-testid="review-body"
        className="mt-1 w-full resize-none rounded-md border border-ink-200 bg-white px-2 py-1 text-sm outline-none focus:border-brand-500"
      />

      <label className="mt-3 block text-[11px] font-bold uppercase tracking-wider text-ink-600">
        Your name
      </label>
      <input
        type="text"
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="From your NEX account"
        data-testid="review-name"
        className="mt-1 w-full rounded-md border border-ink-200 bg-white px-2 py-1 text-sm outline-none focus:border-brand-500"
      />

      {err && (
        <p
          role="alert"
          data-testid="review-error"
          className="mt-2 rounded-md bg-red-50 px-2 py-1 text-[11px] text-red-700"
        >
          {err}
        </p>
      )}

      <button
        type="submit"
        disabled={submitting}
        data-testid="review-submit"
        className="mt-3 w-full rounded-lg bg-brand-500 px-3 py-2 text-sm font-semibold text-white shadow-[0_2px_8px_rgba(255,114,0,0.35)] hover:bg-brand-600 disabled:opacity-60"
      >
        Submit review
      </button>
    </form>
  );
}

/* ─────────── Delivery ─────────── */
function DeliveryView({ trust }: { trust: DemoCreatorTrust }) {
  const onTime = pct(trust.delivery.onTimeCount, trust.totalProjects);
  return (
    <div>
      <Headline value={`${onTime}%`} label="Projects delivered on time" />
      <div className="mt-4 space-y-3">
        <MetricBar
          label="On-time delivery"
          value={`${onTime}%`}
          pct={onTime}
          denom={`${trust.delivery.onTimeCount} of ${trust.totalProjects} projects`}
        />
        <KeyValue
          label="Average delivery time"
          value={`${trust.delivery.averageDeliveryDays} days`}
          sub={`across ${trust.totalProjects} completed projects`}
        />
        <KeyValue
          label="Late projects"
          value={`${trust.delivery.lateCount}`}
          sub={`of ${trust.totalProjects} total`}
          tone={trust.delivery.lateCount > 0 ? 'warn' : 'ok'}
        />
        <KeyValue
          label="Average response time"
          value={`${trust.delivery.responseHours} hours`}
          sub="time to first reply on enquiries"
        />
      </div>
    </div>
  );
}

/* ─────────── Trust & disputes ─────────── */
function DisputesView({ trust }: { trust: DemoCreatorTrust }) {
  const resolved = trust.trust.disputesResolved;
  const unresolved = trust.trust.disputesUnresolved;
  const raised = trust.trust.disputesRaised;
  return (
    <div>
      <Headline value={`${raised}`} label="Disputes raised" />
      <div className="mt-4 space-y-3">
        <KeyValue
          label="Disputes resolved"
          value={`${resolved}`}
          sub={`of ${raised} raised`}
          tone="ok"
        />
        <KeyValue
          label="Disputes unresolved"
          value={`${unresolved}`}
          sub={unresolved > 0 ? 'tracked separately from resolved' : 'none open'}
          tone={unresolved > 0 ? 'bad' : 'ok'}
        />
        <KeyValue
          label="Cancellations by creator"
          value={`${trust.trust.cancellationsByCreator}`}
          sub={`of ${trust.totalProjects} total projects`}
        />
        <KeyValue
          label="Cancellations by customer"
          value={`${trust.trust.cancellationsByCustomer}`}
          sub={`of ${trust.totalProjects} total projects`}
        />
      </div>
    </div>
  );
}

/* ─────────── Projects ─────────── */
function ProjectsView({ trust }: { trust: DemoCreatorTrust }) {
  const repeatPct = pct(trust.projects.repeatCustomers, trust.projects.totalCompleted);
  return (
    <div>
      <Headline
        value={`${trust.projects.totalCompleted}`}
        label="Projects completed on NEX"
      />
      <div className="mt-4 space-y-3">
        <KeyValue
          label="Currently active"
          value={`${trust.projects.currentlyActive}`}
          sub="in-flight projects"
        />
        <MetricBar
          label="Repeat customers"
          value={`${repeatPct}%`}
          pct={repeatPct}
          denom={`${trust.projects.repeatCustomers} of ${trust.projects.totalCompleted} customers`}
        />
      </div>
    </div>
  );
}

/* ─────────── About ─────────── */
function AboutView({ trust }: { trust: DemoCreatorTrust }) {
  return <AboutBlock trust={trust} />;
}

function AboutBlock({ trust, compact = false }: { trust: DemoCreatorTrust; compact?: boolean }) {
  const years = Math.floor(trust.about.monthsOnNex / 12);
  const months = trust.about.monthsOnNex % 12;
  const experience =
    years > 0
      ? `${years} year${years === 1 ? '' : 's'}${months > 0 ? ` ${months} mo` : ''}`
      : `${months} month${months === 1 ? '' : 's'}`;
  return (
    <div className={compact ? 'mt-3 space-y-3' : 'space-y-3'}>
      <KeyValue label="Experience on NEX" value={experience} />
      <div>
        <div className="text-[11px] font-bold uppercase tracking-wider text-ink-500">
          Skills
        </div>
        <div className="mt-1 flex flex-wrap gap-1.5">
          {trust.about.skills.map((s) => (
            <span
              key={s}
              className="rounded-full bg-ink-100 px-2 py-0.5 text-xs font-medium text-ink-800"
            >
              {s}
            </span>
          ))}
        </div>
      </div>
      <div>
        <div className="text-[11px] font-bold uppercase tracking-wider text-ink-500">
          Languages
        </div>
        <div className="mt-1 text-sm text-ink-800">
          {trust.about.languages.join(' · ')}
        </div>
      </div>
      <div>
        <div className="text-[11px] font-bold uppercase tracking-wider text-ink-500">
          Verified credentials
        </div>
        {trust.about.verifiedCredentials.length === 0 ? (
          <div className="mt-1 text-sm text-ink-500">None verified yet</div>
        ) : (
          <ul className="mt-1 space-y-1">
            {trust.about.verifiedCredentials.map((c) => (
              <li key={c} className="flex items-center gap-2 text-sm text-ink-800">
                <span aria-hidden className="text-emerald-600">✓</span>
                {c}
              </li>
            ))}
          </ul>
        )}
      </div>
      <KeyValue
        label="Portfolio verification"
        value={trust.about.portfolioVerified ? 'Verified' : 'Not yet verified'}
        tone={trust.about.portfolioVerified ? 'ok' : undefined}
      />
    </div>
  );
}

/* ─────────── Primitives ─────────── */
function Headline({
  value,
  label,
  suffix,
}: {
  value: string;
  label: string;
  suffix?: string;
}) {
  return (
    <div className="pt-1">
      <div className="flex items-baseline gap-1">
        <div className="text-5xl font-bold tracking-tight text-ink-900">{value}</div>
        {suffix && <div className="text-xl font-semibold text-ink-500">{suffix}</div>}
      </div>
      <div className="mt-1 text-sm font-medium text-ink-600">{label}</div>
    </div>
  );
}

function MetricBar({
  label,
  value,
  pct,
  denom,
}: {
  label: string;
  value: string;
  pct: number;
  denom: string;
}) {
  const safe = Math.max(0, Math.min(100, pct));
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <div className="text-sm font-medium text-ink-800">{label}</div>
        <div className="text-sm font-semibold text-ink-900">{value}</div>
      </div>
      <div className="mt-1 h-2 overflow-hidden rounded-full bg-ink-100">
        <div
          className="h-full rounded-full bg-emerald-500"
          style={{ width: `${safe}%` }}
        />
      </div>
      <div className="mt-1 text-[11px] text-ink-500">{denom}</div>
    </div>
  );
}

function KeyValue({
  label,
  value,
  sub,
  tone,
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: 'ok' | 'warn' | 'bad';
}) {
  const toneCls =
    tone === 'ok'
      ? 'text-emerald-700'
      : tone === 'warn'
        ? 'text-amber-700'
        : tone === 'bad'
          ? 'text-red-700'
          : 'text-ink-900';
  return (
    <div className="flex items-baseline justify-between gap-3">
      <div className="min-w-0">
        <div className="text-sm font-medium text-ink-800">{label}</div>
        {sub && <div className="text-[11px] text-ink-500">{sub}</div>}
      </div>
      <div className={`flex-none text-sm font-semibold ${toneCls}`}>{value}</div>
    </div>
  );
}

function pct(part: number, whole: number): number {
  if (whole <= 0) return 0;
  return Math.round((part / whole) * 100);
}

/**
 * Map server-side review RPC error codes (migrations/0027) to the same
 * Stage A copy where a semantic match exists, so the UX is identical
 * whether the review landed via the real API or the local fallback.
 * Unmapped codes fall back to the server-supplied `message` so a
 * legitimate new RPC error is still surfaced honestly.
 */
function describeApiReviewError(
  code: string | undefined,
  message: string | undefined,
): string {
  switch (code) {
    case 'bad_project_code':
      return describeReviewError('bad_shape');
    case 'project_not_found':
      return describeReviewError('not_found');
    case 'project_not_eligible_for_review':
      return describeReviewError('not_active');
    case 'review_already_submitted':
      return describeReviewError('duplicate');
    case 'rating_out_of_range':
      return describeReviewError('bad_rating');
    case 'body_empty':
      return describeReviewError('empty_body');
    case 'not_project_customer':
      return 'That project is not linked to your NEX account.';
    case 'invalid_body':
    case 'invalid_json':
      return 'Review could not be submitted. Please check your entries.';
    case 'forbidden_origin':
      return 'Review could not be submitted from this page.';
    default:
      return message || 'Review could not be submitted.';
  }
}

function formatUpdated(iso: string): string {
  const d = new Date(iso + 'T00:00:00Z');
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}
