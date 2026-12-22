import { notFound } from 'next/navigation';
import { requireAdminForPage } from '@/lib/hq/server/require-admin';
import { getGeoBreakdown, rangeFor, type TimeRange } from '@/lib/hq/server/queries';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

interface Props { searchParams: Promise<{ range?: string }>; }

function pickRange(raw: string | undefined): TimeRange {
  const r = raw === '24h' || raw === '7d' || raw === '30d' ? raw : '7d';
  return rangeFor(r);
}

export default async function HqGeo({ searchParams }: Props) {
  const ctx = await requireAdminForPage();
  if (!ctx) notFound();

  const sp = await searchParams;
  const range = pickRange(sp?.range);
  const rows = await getGeoBreakdown(range, 50);
  const total = rows.reduce((a, b) => a + b.count, 0);

  return (
    <div>
      <h1 style={{ fontSize: 24, marginBottom: 4 }}>Geo</h1>
      <p style={{ color: '#9ca3af', marginBottom: 16, fontSize: 13 }}>
        Range: {range.label}. Country is taken from Cloudflare&apos;s
        <code> cf-ipcountry </code> request header. Raw IPs are never stored.
      </p>

      <table style={tableStyle}>
        <thead>
          <tr>
            <th style={thStyle}>Country</th>
            <th style={thStyle}>Page views</th>
            <th style={thStyle}>%</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr><td colSpan={3} style={{ ...tdStyle, color: '#6b7280' }}>No page views in range.</td></tr>
          ) : rows.map((r) => (
            <tr key={r.country ?? 'unknown'}>
              <td style={tdStyle}>{r.country ?? '— unknown —'}</td>
              <td style={{ ...tdStyle, textAlign: 'right' }}>{r.count.toLocaleString()}</td>
              <td style={{ ...tdStyle, textAlign: 'right', color: '#9ca3af' }}>
                {total > 0 ? `${((r.count / total) * 100).toFixed(1)}%` : '—'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const tableStyle: React.CSSProperties = { width: '100%', borderCollapse: 'collapse', fontSize: 14, background: '#111827', border: '1px solid #1f2937', borderRadius: 8 };
const thStyle: React.CSSProperties = { textAlign: 'left', padding: '8px 12px', color: '#9ca3af', borderBottom: '1px solid #1f2937' };
const tdStyle: React.CSSProperties = { padding: '8px 12px', borderBottom: '1px solid #1f2937' };
