/**
 * /hq — Overview.
 *
 * Admin-gated via requireAdminForPage. Failure → notFound().
 * Desktop presentation (owner-sealed 2026-12-29): full-width white
 * containers on image background theme — see /hq/layout.tsx.
 */
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdminForPage } from '@/lib/hq/server/require-admin';
import { getOverview, rangeFor, type TimeRange } from '@/lib/hq/server/queries';
import { countRegistrationsByAction } from '@/lib/hq/server/registrations';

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
  const [stats, regCounts] = await Promise.all([
    getOverview(range),
    countRegistrationsByAction(range.sinceIso),
  ]);

  return (
    <div>
      <h1 style={{ fontSize: 28, marginBottom: 4, color: '#0f172a', fontWeight: 600 }}>Overview</h1>
      <p style={{ color: '#475569', marginBottom: 20, fontSize: 13 }}>
        Signed in as <code style={codeStyle}>{ctx.user.id.slice(0, 8)}…</code> ({ctx.role}). Range: {range.label}.
        &nbsp;·&nbsp;
        <a href="?range=24h" style={rangeLink}>24h</a> ·{' '}
        <a href="?range=7d" style={rangeLink}>7d</a> ·{' '}
        <a href="?range=30d" style={rangeLink}>30d</a>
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

      <h2 style={sectionHeading}>
        NEX ID registrations
        {' '}
        <Link href="/hq/registrations" style={viewAllLink}>
          View all →
        </Link>
      </h2>
      <section style={gridStyle}>
        <Stat label="NEX IDs created" value={regCounts.created} />
        <Stat label="Claimed" value={regCounts.claimed} />
        <Stat label="Reset" value={regCounts.reset} />
        <Stat label="Deleted" value={regCounts.deleted} tone="warn" />
        <Stat label="Suspended" value={regCounts.suspended} tone="warn" />
        <Stat label="Restored" value={regCounts.restored} />
      </section>

      <h2 style={sectionHeading}>Funnel</h2>
      <div style={tableWrap}>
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
                  <td style={{ ...tdStyle, textAlign: 'right', color: drop && drop > 0 ? '#dc2626' : '#64748b' }}>
                    {drop === null ? '—' : `${drop.toFixed(0)}%`}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: number; tone?: 'danger' | 'warn' }) {
  const colour = tone === 'danger' ? '#dc2626' : tone === 'warn' ? '#d97706' : '#0f172a';
  return (
    <div style={cardStyle}>
      <div style={{ color: '#64748b', fontSize: 12 }}>{label}</div>
      <div style={{ color: colour, fontSize: 24, fontWeight: 600, marginTop: 4 }}>
        {value.toLocaleString()}
      </div>
    </div>
  );
}

const cardStyle: React.CSSProperties = {
  background: '#ffffff',
  border: '1px solid #e5e7eb',
  padding: 16,
  borderRadius: 10,
  boxShadow: '0 1px 2px rgba(15,23,42,0.04)',
};
const gridStyle: React.CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))',
  gap: 14,
};
const sectionHeading: React.CSSProperties = {
  fontSize: 18,
  marginTop: 32,
  marginBottom: 12,
  color: '#0f172a',
  fontWeight: 600,
};
const viewAllLink: React.CSSProperties = {
  fontSize: 13,
  color: '#f97316',
  marginLeft: 8,
  textDecoration: 'none',
  fontWeight: 500,
};
const tableWrap: React.CSSProperties = {
  background: '#ffffff',
  border: '1px solid #e5e7eb',
  borderRadius: 10,
  overflow: 'hidden',
  boxShadow: '0 1px 2px rgba(15,23,42,0.04)',
};
const tableStyle: React.CSSProperties = {
  width: '100%',
  borderCollapse: 'collapse',
  fontSize: 14,
};
const thStyle: React.CSSProperties = {
  textAlign: 'left',
  padding: '10px 14px',
  color: '#475569',
  borderBottom: '1px solid #e5e7eb',
  background: '#f8fafc',
  fontWeight: 600,
};
const tdStyle: React.CSSProperties = {
  padding: '10px 14px',
  borderBottom: '1px solid #f1f5f9',
  color: '#0f172a',
};
const codeStyle: React.CSSProperties = {
  background: '#f1f5f9',
  padding: '1px 6px',
  borderRadius: 4,
  fontSize: 12,
  color: '#0f172a',
};
const rangeLink: React.CSSProperties = {
  color: '#475569',
  textDecoration: 'none',
};
