import { notFound } from 'next/navigation';
import { requireAdminForPage } from '@/lib/hq/server/require-admin';
import { getRecentAudit } from '@/lib/hq/server/queries';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function HqAudit() {
  const ctx = await requireAdminForPage();
  if (!ctx) notFound();

  const rows = await getRecentAudit(200);

  return (
    <div>
      <h1 style={{ fontSize: 24, marginBottom: 4 }}>Audit</h1>
      <p style={{ color: '#9ca3af', marginBottom: 16, fontSize: 13 }}>
        Append-only audit trail. Every HQ grant, revoke, or admin
        mutation lands here.
      </p>

      <table style={tableStyle}>
        <thead>
          <tr>
            <th style={thStyle}>When</th>
            <th style={thStyle}>Action</th>
            <th style={thStyle}>Actor</th>
            <th style={thStyle}>Target</th>
            <th style={thStyle}>Details</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr><td colSpan={5} style={{ ...tdStyle, color: '#6b7280' }}>No audit rows.</td></tr>
          ) : rows.map((r) => (
            <tr key={r.id}>
              <td style={tdStyle}>{new Date(r.at).toISOString().replace('T', ' ').slice(0, 19)}</td>
              <td style={tdStyle}>{r.action}</td>
              <td style={{ ...tdStyle, fontFamily: 'monospace', fontSize: 12 }}>
                {r.actor_nex_id ? r.actor_nex_id.slice(0, 8) + '…' : '— bootstrap —'}
              </td>
              <td style={{ ...tdStyle, fontSize: 12 }}>
                {r.target_table}/{r.target_id.slice(0, 8)}…
              </td>
              <td style={{ ...tdStyle, fontFamily: 'monospace', fontSize: 12, color: '#9ca3af' }}>
                {JSON.stringify(r.details).slice(0, 120)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const tableStyle: React.CSSProperties = { width: '100%', borderCollapse: 'collapse', fontSize: 13, background: '#111827', border: '1px solid #1f2937', borderRadius: 8 };
const thStyle: React.CSSProperties = { textAlign: 'left', padding: '8px 12px', color: '#9ca3af', borderBottom: '1px solid #1f2937' };
const tdStyle: React.CSSProperties = { padding: '8px 12px', borderBottom: '1px solid #1f2937' };
