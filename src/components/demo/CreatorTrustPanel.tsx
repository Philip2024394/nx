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
import { useEffect } from 'react';
import type { DemoCreatorIdentity, DemoCreatorTrust } from '@/lib/demo/creator-services';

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

        {/* Header */}
        <header className="flex items-center justify-between gap-3 px-5 pt-3 pb-2">
          <div className="min-w-0">
            <div className="text-[10px] font-bold uppercase tracking-wider text-ink-500">
              {creator.displayName}
            </div>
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
            <TrustViewBody trust={t} view={view} />
          )}

          {/* Footer — last-updated + illustrative caveat, visible on
              every view (trust rules 1 and 6). */}
          <footer className="mt-5 border-t border-ink-100 pt-3 text-[11px] leading-snug text-ink-500">
            <div>Last updated · {formatUpdated(t.lastUpdated)}</div>
            <div className="mt-1 text-ink-400">
              Illustrative figures only, not actual creator data. Real
              figures will come from NEX records once the operational
              Hire journey is live.
            </div>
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

function TrustViewBody({ trust, view }: { trust: DemoCreatorTrust; view: TrustView }) {
  if (view === 'performance') return <PerformanceView trust={trust} />;
  if (view === 'reviews') return <ReviewsView trust={trust} />;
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
function ReviewsView({ trust }: { trust: DemoCreatorTrust }) {
  const { averageRating, reviewCount, verifiedReviewCount, distribution, featuredQuote } =
    trust.reviews;
  const maxStar = Math.max(...distribution, 1);
  const stars = [5, 4, 3, 2, 1] as const;

  return (
    <div>
      <Headline value={averageRating.toFixed(1)} label="Average rating" suffix="/ 5" />
      <div className="mt-1 text-xs text-ink-500">
        {verifiedReviewCount} verified · {reviewCount - verifiedReviewCount} unverified
        {' · '}
        <span className="text-ink-400">verified reviews come from
          customers whose project was completed on NEX</span>
      </div>

      <div className="mt-4 space-y-2">
        {stars.map((s) => {
          const count = distribution[s - 1] ?? 0;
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

      {featuredQuote && (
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

function formatUpdated(iso: string): string {
  const d = new Date(iso + 'T00:00:00Z');
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}
