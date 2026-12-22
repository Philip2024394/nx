import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdminForPage } from '@/lib/hq/server/require-admin';
import { getRecentErrors } from '@/lib/hq/server/queries';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

interface Props { searchParams: Promise<{ severity?: string }>; }

const VALID_SEVERITIES = new Set(['info', 'warn', 'error', 'fatal', 'critical', 'security']);

export default async function HqErrors({ searchParams }: Props) {
  const ctx = await requireAdminForPage();
  if (!ctx) notFound();

  const sp = await searchParams;
  const sev = sp?.severity && VALID_SEVERITIES.has(sp.severity) ? sp.severity : undefined;
  const rowsAll = await getRecentErrors(200);
  const rows = sev ? rowsAll.filter((r) => r.severity === sev) : rowsAll;

  return (
    <div>
      <h1 style={{ fontSize: 24, marginBottom: 4 }}>Errors</h1>
      <p style={{ color: '#9ca3af', marginBottom: 16, fontSize: 13 }}>
        Last 200. Filter:{' '}
        <Link href="/hq/errors" style={{ color: '#9ca3af' }}>all</Link>{' '}
        {[...VALID_SEVERITIES].map((s) => (
          <span key={s}>· <Link href={`/hq/errors?severity=${s}`} style={{ color: '#9ca3af' }}>{s}</Link> </span>
        ))}
      </p>

      <table style={tableStyle}>
        <thead>
          <tr>
            <th style={thStyle}>When</th>
            <th style={thStyle}>Severity</th>
            <th style={thStyle}>Route</th>
            <th style={thStyle}>Code</th>
            <th style={thStyle}>Status</th>
            <th style={thStyle}>Correlation</th>
            <th style={thStyle}>Message (redacted)</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr><td colSpan={7} style={{ ...tdStyle, color: '#6b7280' }}>No errors.</td></tr>
          ) : rows.map((r) => (
            <tr key={r.id}>
              <td style={tdStyle}>{new Date(r.occurred_at).toISOString().replace('T', ' ').slice(0, 19)}</td>
              <td style={{ ...tdStyle, color: colourFor(r.severity) }}>{r.severity}</td>
              <td style={tdStyle}>{r.route ?? '—'}</td>
              <td style={tdStyle}>{r.error_code ?? '—'}</td>
              <td style={tdStyle}>{r.http_status ?? '—'}</td>
              <td style={{ ...tdStyle, fontFamily: 'monospace', fontSize: 12 }}>{r.correlation_id}</td>
              <td style={{ ...tdStyle, maxWidth: 320, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {r.error_message}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function colourFor(sev: string): string {
  if (sev === 'fatal' || sev === 'critical') return '#f87171';
  if (sev === 'security') return '#fbbf24';
  if (sev === 'warn') return '#fcd34d';
  return '#e5e7eb';
}

const tableStyle: React.CSSProperties = { width: '100%', borderCollapse: 'collapse', fontSize: 13, background: '#111827', border: '1px solid #1f2937', borderRadius: 8 };
const thStyle: React.CSSProperties = { textAlign: 'left', padding: '8px 12px', color: '#9ca3af', borderBottom: '1px solid #1f2937' };
const tdStyle: React.CSSProperties = { padding: '8px 12px', borderBottom: '1px solid #1f2937' };
