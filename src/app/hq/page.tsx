/**
 * /hq — Overview.
 *
 * Admin-gated via requireAdminForPage. Failure → notFound().
 */
import { notFound } from 'next/navigation';
import { requireAdminForPage } from '@/lib/hq/server/require-admin';
import { getOverview, rangeFor, type TimeRange } from '@/lib/hq/server/queries';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

interface Props {
  searchParams: Promise<{ range?: string }>;
}

function pickRange(raw: string | undefined): TimeRange {
  const r = raw === '24h' || raw === '7d' || raw === '30d' ? raw : '7d';
  return rangeFor(r);
}

export default async function HqOverview({ searchParams }: Props) {
  const ctx = await requireAdminForPage();
  if (!ctx) notFound();

  const sp = await searchParams;
  const range = pickRange(sp?.range);
  const stats = await getOverview(range);

  return (
    <div>
      <h1 style={{ fontSize: 24, marginBottom: 4 }}>Overview</h1>
      <p style={{ color: '#9ca3af', marginBottom: 16, fontSize: 13 }}>
        Signed in as <code>{ctx.user.id.slice(0, 8)}…</code> ({ctx.role}). Range: {range.label}.
        &nbsp;·&nbsp;
        <a href="?range=24h" style={{ color: '#9ca3af' }}>24h</a> ·{' '}
        <a href="?range=7d" style={{ color: '#9ca3af' }}>7d</a> ·{' '}
        <a href="?range=30d" style={{ color: '#9ca3af' }}>30d</a>
      </p>

      <section style={gridStyle}>
        <Stat label="Page views" value={stats.pageviews} />
        <Stat label="Unique visitors (est.)" value={stats.unique_visitors_estimate} />
        <Stat label="Sign-ins" value={stats.signins_total} />
        <Stat label="First-seen users" value={stats.signins_first_seen} />
        <Stat label="Claim events" value={stats.signins_claim} />
        <Stat label="Errors (total)" value={stats.errors_total} />
        <Stat label="Fatal" value={stats.errors_fatal} tone="danger" />
        <Stat label="Critical" value={stats.errors_critical} tone="warn" />
        <Stat label="Security" value={stats.errors_security} tone="warn" />
      </section>

      <h2 style={{ fontSize: 18, marginTop: 24, marginBottom: 8 }}>Funnel</h2>
      <table style={tableStyle}>
        <thead>
          <tr>
            <th style={thStyle}>Step</th>
            <th style={thStyle}>Count</th>
            <th style={thStyle}>Drop vs. prior</th>
          </tr>
        </thead>
        <tbody>
          {stats.funnel.map((f, i) => {
            const prior = i === 0 ? null : stats.funnel[i - 1]!.count;
            const drop =
              prior && prior > 0 ? ((prior - f.count) / prior) * 100 : null;
            return (
              <tr key={f.name}>
                <td style={tdStyle}>{f.name}</td>
                <td style={{ ...tdStyle, textAlign: 'right' }}>{f.count}</td>
                <td style={{ ...tdStyle, textAlign: 'right', color: drop && drop > 0 ? '#f87171' : '#6b7280' }}>
                  {drop === null ? '—' : `${drop.toFixed(0)}%`}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: number; tone?: 'danger' | 'warn' }) {
  const colour = tone === 'danger' ? '#f87171' : tone === 'warn' ? '#fbbf24' : '#e5e7eb';
  return (
    <div style={{ background: '#111827', border: '1px solid #1f2937', padding: 12, borderRadius: 8 }}>
      <div style={{ color: '#9ca3af', fontSize: 12 }}>{label}</div>
      <div style={{ color: colour, fontSize: 22, fontWeight: 600 }}>{value.toLocaleString()}</div>
    </div>
  );
}

const gridStyle: React.CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))',
  gap: 12,
};
const tableStyle: React.CSSProperties = {
  width: '100%',
  borderCollapse: 'collapse',
  fontSize: 14,
  background: '#111827',
  border: '1px solid #1f2937',
  borderRadius: 8,
};
const thStyle: React.CSSProperties = {
  textAlign: 'left',
  padding: '8px 12px',
  color: '#9ca3af',
  borderBottom: '1px solid #1f2937',
};
const tdStyle: React.CSSProperties = {
  padding: '8px 12px',
  borderBottom: '1px solid #1f2937',
};
