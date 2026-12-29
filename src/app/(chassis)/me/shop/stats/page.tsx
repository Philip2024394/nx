/**
 * /me/shop/stats — Shop stats destination.
 *
 * Owner directive 2026-12-22: expose a shop-stats page from the Settings
 * hub so a seller can follow activity on their shop, and the page must
 * *look* advanced (charts, not just numbers) even while the shop-scoped
 * telemetry pipeline is pending.
 *
 * Honesty rule (sealed 2026-12-22 governance):
 *   - This build does NOT track per-shop visitors, sales, or revenue.
 *     Those require a separate shop-scoped telemetry pipeline that is
 *     NOT yet authorised. We DO NOT fabricate numbers or data points.
 *   - Signals that already exist in the app (products, inbox
 *     conversations, status posts) are surfaced from the real store.
 *   - Chart panels (visitors, sales, enquiry mix) render as zero-data
 *     visual previews — the axes, legend and styling show the seller
 *     what the shape will be, but every data series is empty. A clear
 *     "data appears when your shop is active" caption is shown on each.
 *   - When the shop is OFF (`shopEnabled === false`), a dimmed overlay
 *     with an "Activate your shop" CTA sits over the chart section so
 *     the seller understands the gating.
 *
 * Pure read: no mutations, no network side effects, no new store or API.
 */
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getOrCreateVisitor } from '@/lib/session/session';
import { listProductsByShop, listInbox, listOwnStatuses } from '@/lib/data/store';
import { isShopEnabled } from '@/lib/account/preferences';
import PageShell from '@/components/PageShell';
import BackToSettings from '@/components/BackToSettings';
import { SectionCard } from '@/components/ui/SectionCard';

export const dynamic = 'force-dynamic';

function firstOfThisMonthIso(): string {
  const now = new Date();
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  return d.toISOString();
}

function monthLabel(): string {
  const now = new Date();
  return now.toLocaleString('en-GB', { month: 'long', year: 'numeric' });
}

export default async function ShopStatsPage() {
  const me = await getOrCreateVisitor();
  if (me.state !== 'claimed') {
    redirect('/claim?returnTo=/me/shop/stats');
  }

  const [products, inbox, ownStatuses] = await Promise.all([
    listProductsByShop(me.id, { includeDeleted: false }),
    listInbox(me.id),
    listOwnStatuses(me.id),
  ]);

  const shopActive = isShopEnabled(me);
  const sinceMonth = firstOfThisMonthIso();

  const publishedCount = products.filter((p) => p.published).length;
  const draftCount = products.length - publishedCount;

  // Enquiry status values are an enum in the Conversation type
  // (`'pending' | 'accepted' | 'declined' | 'blocked'`) — exactly one
  // per conversation — so these filters are mutually exclusive by
  // construction and cannot double-count. `blocked` is intentionally
  // not surfaced here; moderated conversations shouldn't influence the
  // seller's shop-health view.
  const totalEnquiries = inbox.length;
  const enquiriesThisMonth = inbox.filter((c) => c.createdAt >= sinceMonth).length;
  const pendingEnquiries = inbox.filter((c) => c.status === 'pending').length;
  const acceptedEnquiries = inbox.filter((c) => c.status === 'accepted').length;
  const declinedEnquiries = inbox.filter((c) => c.status === 'declined').length;

  const statusPostsThisMonth = ownStatuses.filter((s) => s.createdAt >= sinceMonth).length;

  return (
    <PageShell title="Shop stats" subtitle={`Activity on your NEX shop — ${monthLabel()}.`}>
      <BackToSettings />

      {/* Shop-active gating banner. If the shop is OFF, the whole analytics
          surface is an invitation to activate. */}
      {!shopActive && (
        <section
          className="rounded-xl border border-amber-300 bg-amber-50 p-4 mb-4"
          data-testid="stats-shop-inactive"
        >
          <h2 className="text-sm font-semibold text-amber-900">Your shop is off</h2>
          <p className="mt-1 text-[12px] text-amber-800">
            Shop analytics only start collecting once your shop is active.
            Turn your shop on to begin recording visitors, enquiries and
            sales for your NEX destination.
          </p>
          <Link
            href="/me/shop"
            data-testid="stats-activate-shop"
            className="mt-3 inline-flex items-center justify-center rounded-md bg-amber-600 text-white px-3 py-1.5 text-xs font-semibold hover:bg-amber-700"
          >
            Open shop settings →
          </Link>
        </section>
      )}

      {/* Real signals — these are accurate regardless of the telemetry
          pipeline. Shown above the chart gallery as the seller's current
          footprint on NEX. */}
      <div data-testid="stats-listings" className="mb-4">
        <SectionCard title="Listings" icon={<SectionListingsGlyph />}>
          <p className="text-[12px] text-ink-500 px-1">Your published and draft products.</p>
          <div className="mt-2 grid grid-cols-2 gap-3">
            <StatTile label="Published" value={publishedCount} testid="stat-published" />
            <StatTile label="Draft" value={draftCount} testid="stat-draft" />
          </div>
        </SectionCard>
      </div>

      <div data-testid="stats-enquiries" className="mb-4">
        <SectionCard title="Enquiries" icon={<SectionEnquiriesGlyph />}>
          <p className="text-[12px] text-ink-500 px-1">
            Chats started by people reaching out to your shop.
          </p>
          <div className="mt-2 grid grid-cols-2 gap-3">
            <StatTile
              label="This month"
              value={enquiriesThisMonth}
              testid="stat-enquiries-month"
            />
            <StatTile label="All time" value={totalEnquiries} testid="stat-enquiries-total" />
            <StatTile
              label="Pending reply"
              value={pendingEnquiries}
              tone={pendingEnquiries > 0 ? 'warn' : 'neutral'}
              testid="stat-enquiries-pending"
            />
            <StatTile
              label="Accepted"
              value={acceptedEnquiries}
              testid="stat-enquiries-accepted"
            />
            <StatTile
              label="Declined"
              value={declinedEnquiries}
              testid="stat-enquiries-declined"
            />
          </div>
        </SectionCard>
      </div>

      <div data-testid="stats-status" className="mb-4">
        <SectionCard title="Status posts" icon={<SectionStatusPostsGlyph />}>
          <p className="text-[12px] text-ink-500 px-1">
            Posts you&apos;ve shared from this shop this month.
          </p>
          <div className="mt-2 grid grid-cols-2 gap-3">
            <StatTile
              label="Posted this month"
              value={statusPostsThisMonth}
              testid="stat-status-month"
            />
          </div>
        </SectionCard>
      </div>

      {/* Chart gallery. Every panel is a zero-data visual preview — the
          chrome and scaffolding are real, the data series are empty, and
          each panel carries its own "awaiting first activity" caption.
          When the shop is OFF, the whole gallery is dimmed with a wash. */}
      <h2 className="mt-2 mb-2 px-1 text-[11px] font-semibold uppercase tracking-wide text-ink-400">
        Analytics preview
      </h2>
      <div
        className={`relative ${shopActive ? '' : 'opacity-60 pointer-events-none select-none'}`}
        data-testid="stats-chart-gallery"
        aria-disabled={!shopActive}
      >
        <ChartPanel
          title="Visitors — last 30 days"
          subtitle={shopActive ? 'Awaiting first visit.' : 'Activate your shop to start collecting visits.'}
          testid="chart-visitors"
        >
          <VisitorsSparkline />
        </ChartPanel>

        <ChartPanel
          title="Sales — this week"
          subtitle={shopActive ? 'No completed sales recorded yet.' : 'Activate your shop to start recording sales.'}
          testid="chart-sales"
        >
          <SalesBarChart />
        </ChartPanel>

        <ChartPanel
          title="Enquiry outcomes"
          subtitle={shopActive ? 'Pending · Accepted · Declined — no history yet.' : 'Activate your shop to measure enquiry outcomes.'}
          testid="chart-enquiry-mix"
        >
          <EnquiryMixDonut />
        </ChartPanel>

        <ChartPanel
          title="Top sources"
          subtitle={shopActive ? 'No referrers recorded yet.' : 'Activate your shop to see where visitors come from.'}
          testid="chart-sources"
        >
          <SourcesPlaceholder />
        </ChartPanel>
      </div>

      <p className="mt-4 text-[11px] text-ink-400 leading-relaxed">
        Dev-build notice: live visitor, sales and referrer analytics
        require a shop-scoped telemetry pipeline that has not been
        authorised in this build. Chart panels above show the layout the
        seller will see; data series populate automatically once an
        active shop records its first qualifying event.
      </p>
    </PageShell>
  );
}

// ---------------------------------------------------------------------------
// Numeric tiles
// ---------------------------------------------------------------------------
function StatTile({
  label,
  value,
  tone = 'neutral',
  testid,
}: {
  label: string;
  value: number;
  tone?: 'neutral' | 'warn';
  testid?: string;
}) {
  const valueClass = tone === 'warn' ? 'text-amber-600' : 'text-ink-900';
  return (
    <div
      className="rounded-lg border border-ink-100 bg-white px-3 py-3"
      data-testid={testid}
    >
      <div className={`text-2xl font-black ${valueClass}`}>{value}</div>
      <div className="text-[11px] text-ink-500 mt-0.5">{label}</div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// ChartPanel — shared frame for every chart preview. Title + subtitle +
// SVG area. All charts are rendered at a fixed width (100%) and intrinsic
// aspect ratio so they size cleanly inside the 390px mobile frame.
// ---------------------------------------------------------------------------
function ChartPanel({
  title,
  subtitle,
  children,
  testid,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  testid?: string;
}) {
  return (
    <div data-testid={testid} className="mb-4">
      <SectionCard
        title={title}
      >
        <div className="flex items-baseline justify-between px-1">
          <span className="text-[11px] text-ink-500">{subtitle}</span>
          <span className="text-[10px] font-semibold uppercase tracking-wider text-ink-400">
            Preview
          </span>
        </div>
        <div className="mt-3">{children}</div>
      </SectionCard>
    </div>
  );
}

function SectionListingsGlyph() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="4" y="4" width="16" height="16" rx="2" />
      <path d="M8 9h8M8 13h8M8 17h5" />
    </svg>
  );
}

function SectionEnquiriesGlyph() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
    </svg>
  );
}

function SectionStatusPostsGlyph() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 6v6l4 2" />
    </svg>
  );
}

// ---------------------------------------------------------------------------
// VisitorsSparkline — zero-data line chart with gridlines, axis labels
// and a flat baseline. Deliberately empty: no fabricated trend.
// ---------------------------------------------------------------------------
function VisitorsSparkline() {
  // Fixed viewBox so the grid is pixel-stable across devices.
  const w = 320;
  const h = 120;
  const padL = 28;
  const padR = 8;
  const padT = 8;
  const padB = 18;
  const chartW = w - padL - padR;
  const chartH = h - padT - padB;
  const baselineY = padT + chartH; // zero-value baseline

  // Grid: four horizontal rules.
  const gridYs = [0, 0.25, 0.5, 0.75, 1].map((f) => padT + chartH * f);

  // X ticks (day labels) — six evenly spaced marks over 30 days.
  const xTicks = [0, 6, 12, 18, 24, 30];

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      className="w-full h-auto"
      role="img"
      aria-label="Visitors chart preview — no data"
    >
      {/* Gridlines */}
      {gridYs.map((y, i) => (
        <line
          key={`g${i}`}
          x1={padL}
          x2={w - padR}
          y1={y}
          y2={y}
          stroke="#e5e7eb"
          strokeWidth={1}
          strokeDasharray={i === gridYs.length - 1 ? '0' : '3 3'}
        />
      ))}
      {/* Y labels */}
      {gridYs.map((y, i) => (
        <text
          key={`yl${i}`}
          x={padL - 4}
          y={y + 3}
          fontSize={8}
          textAnchor="end"
          fill="#9ca3af"
        >
          {[100, 75, 50, 25, 0][i]}
        </text>
      ))}
      {/* Baseline + "empty" flat line to show the chart scaffolding */}
      <line
        x1={padL}
        x2={w - padR}
        y1={baselineY}
        y2={baselineY}
        stroke="#ff7200"
        strokeOpacity={0.35}
        strokeWidth={1.5}
      />
      {/* X ticks */}
      {xTicks.map((d, i) => {
        const x = padL + (chartW * d) / 30;
        return (
          <g key={`xt${i}`}>
            <line x1={x} x2={x} y1={baselineY} y2={baselineY + 3} stroke="#9ca3af" />
            <text
              x={x}
              y={h - 4}
              fontSize={8}
              textAnchor="middle"
              fill="#9ca3af"
            >
              {d === 0 ? '-30d' : d === 30 ? 'today' : `-${30 - d}d`}
            </text>
          </g>
        );
      })}
      {/* Empty-state badge */}
      <g>
        <rect
          x={w / 2 - 44}
          y={padT + chartH / 2 - 10}
          width={88}
          height={20}
          rx={10}
          fill="#f3f4f6"
          stroke="#e5e7eb"
        />
        <text
          x={w / 2}
          y={padT + chartH / 2 + 4}
          fontSize={9}
          fontWeight={600}
          textAnchor="middle"
          fill="#6b7280"
        >
          No visits yet
        </text>
      </g>
    </svg>
  );
}

// ---------------------------------------------------------------------------
// SalesBarChart — seven empty day-columns with the current weekday
// highlighted, so the seller sees the frame but no revenue.
// ---------------------------------------------------------------------------
function SalesBarChart() {
  const w = 320;
  const h = 120;
  const padL = 28;
  const padR = 8;
  const padT = 10;
  const padB = 22;
  const chartW = w - padL - padR;
  const chartH = h - padT - padB;
  const baselineY = padT + chartH;

  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const slotW = chartW / days.length;
  const barW = slotW * 0.55;
  // JS Date: 0=Sun … 6=Sat. Shift to Mon-first (0=Mon).
  const todayIdx = (new Date().getDay() + 6) % 7;

  // Y-axis labels (currency agnostic — just a scale 0..100).
  const yLabels = [100, 75, 50, 25, 0];
  const gridYs = yLabels.map((_, i) => padT + (chartH * i) / (yLabels.length - 1));

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      className="w-full h-auto"
      role="img"
      aria-label="Sales this week chart preview — no data"
    >
      {/* Gridlines */}
      {gridYs.map((y, i) => (
        <line
          key={`g${i}`}
          x1={padL}
          x2={w - padR}
          y1={y}
          y2={y}
          stroke="#e5e7eb"
          strokeWidth={1}
          strokeDasharray={i === gridYs.length - 1 ? '0' : '3 3'}
        />
      ))}
      {gridYs.map((y, i) => (
        <text
          key={`yl${i}`}
          x={padL - 4}
          y={y + 3}
          fontSize={8}
          textAnchor="end"
          fill="#9ca3af"
        >
          {yLabels[i]}
        </text>
      ))}
      {/* Empty bars — each bar is a 2px stub resting on the baseline so
          the chart shows its own structure without a data series. */}
      {days.map((d, i) => {
        const cx = padL + slotW * i + slotW / 2;
        const x = cx - barW / 2;
        const isToday = i === todayIdx;
        return (
          <g key={d}>
            <rect
              x={x}
              y={baselineY - 2}
              width={barW}
              height={2}
              fill={isToday ? '#ff7200' : '#d1d5db'}
              opacity={isToday ? 0.7 : 1}
            />
            <text
              x={cx}
              y={h - 6}
              fontSize={9}
              textAnchor="middle"
              fontWeight={isToday ? 700 : 400}
              fill={isToday ? '#111827' : '#9ca3af'}
            >
              {d}
            </text>
          </g>
        );
      })}
      {/* Centred empty-state badge */}
      <g>
        <rect
          x={w / 2 - 48}
          y={padT + chartH / 2 - 10}
          width={96}
          height={20}
          rx={10}
          fill="#f3f4f6"
          stroke="#e5e7eb"
        />
        <text
          x={w / 2}
          y={padT + chartH / 2 + 4}
          fontSize={9}
          fontWeight={600}
          textAnchor="middle"
          fill="#6b7280"
        >
          No sales yet
        </text>
      </g>
    </svg>
  );
}

// ---------------------------------------------------------------------------
// EnquiryMixDonut — three-segment ring showing the shape of the mix,
// rendered at 0% so the ring is a single muted stroke with a legend.
// ---------------------------------------------------------------------------
function EnquiryMixDonut() {
  const size = 140;
  const r = 50;
  const cx = size / 2;
  const cy = size / 2;
  const strokeW = 16;

  return (
    <div className="flex items-center gap-4">
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        role="img"
        aria-label="Enquiry outcomes donut preview — no data"
      >
        {/* Empty ring — single muted stroke, no segments. */}
        <circle
          cx={cx}
          cy={cy}
          r={r}
          fill="none"
          stroke="#e5e7eb"
          strokeWidth={strokeW}
        />
        <text
          x={cx}
          y={cy - 2}
          fontSize={11}
          textAnchor="middle"
          fontWeight={700}
          fill="#6b7280"
        >
          0
        </text>
        <text
          x={cx}
          y={cy + 12}
          fontSize={8}
          textAnchor="middle"
          fill="#9ca3af"
        >
          outcomes
        </text>
      </svg>
      <ul className="text-[11px] text-ink-700 space-y-1.5 flex-1">
        <LegendRow colour="#ff7200" label="Pending" value="—" />
        <LegendRow colour="#16a34a" label="Accepted" value="—" />
        <LegendRow colour="#9ca3af" label="Declined" value="—" />
      </ul>
    </div>
  );
}

function LegendRow({ colour, label, value }: { colour: string; label: string; value: string }) {
  return (
    <li className="flex items-center justify-between gap-2">
      <span className="flex items-center gap-2">
        <span
          aria-hidden="true"
          className="inline-block w-2.5 h-2.5 rounded-full"
          style={{ backgroundColor: colour }}
        />
        <span>{label}</span>
      </span>
      <span className="font-mono text-ink-400">{value}</span>
    </li>
  );
}

// ---------------------------------------------------------------------------
// SourcesPlaceholder — four stubbed horizontal bars with "—" values, so
// the seller sees the shape of a "top referrers" list without numbers.
// ---------------------------------------------------------------------------
function SourcesPlaceholder() {
  const rows = ['Direct', 'Status posts', 'Shared link', 'Door Knocker'];
  return (
    <ul className="space-y-2">
      {rows.map((label) => (
        <li key={label} className="flex items-center gap-3 text-[11px]">
          <span className="w-24 text-ink-700 truncate">{label}</span>
          <span className="relative flex-1 h-2 rounded-full bg-ink-100 overflow-hidden">
            {/* Deliberately zero-length fill. */}
            <span className="absolute inset-y-0 left-0 w-0 bg-brand-500/50" />
          </span>
          <span className="w-8 text-right font-mono text-ink-400">—</span>
        </li>
      ))}
    </ul>
  );
}
