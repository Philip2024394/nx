import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdminForPage } from '@/lib/hq/server/require-admin';
import {
  listRecentRegistrations,
  countRegistrationsByAction,
  countRegistrationSources,
  type NexIdLifecycleAction,
} from '@/lib/hq/server/registrations';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const ACTION_OPTIONS: Array<{ v: 'all' | NexIdLifecycleAction; label: string }> = [
  { v: 'all', label: 'All' },
  { v: 'nex_id.created', label: 'Created' },
  { v: 'nex_id.claimed', label: 'Claimed' },
  { v: 'nex_id.reset', label: 'Reset' },
  { v: 'nex_id.deleted', label: 'Deleted' },
  { v: 'nex_id.suspended', label: 'Suspended' },
  { v: 'nex_id.restored', label: 'Restored' },
];

const RANGE_OPTIONS = ['24h', '7d', '30d', '90d'] as const;
type RangeLabel = (typeof RANGE_OPTIONS)[number];

function rangeSince(label: RangeLabel): string {
  const hours = label === '24h' ? 24 : label === '7d' ? 24 * 7 : label === '30d' ? 24 * 30 : 24 * 90;
  return new Date(Date.now() - hours * 3600_000).toISOString();
}

export default async function HqRegistrationsPage({
  searchParams,
}: {
  searchParams: Promise<{ action?: string; range?: string }>;
}) {
  const ctx = await requireAdminForPage();
  if (!ctx) notFound();

  const sp = await searchParams;
  const action = (ACTION_OPTIONS.find((o) => o.v === sp.action)?.v ?? 'all') as 'all' | NexIdLifecycleAction;
  const range = (RANGE_OPTIONS.includes(sp.range as RangeLabel) ? sp.range : '7d') as RangeLabel;
  const sinceIso = rangeSince(range);

  const [events, counts, sources] = await Promise.all([
    listRecentRegistrations({ limit: 200, action }),
    countRegistrationsByAction(sinceIso),
    countRegistrationSources(sinceIso),
  ]);

  return (
    <div>
      <h1 style={{ fontSize: 28, marginBottom: 4, color: '#0f172a', fontWeight: 600 }}>NEX ID registrations</h1>
      <p style={{ color: '#475569', marginBottom: 20, fontSize: 13 }}>
        Every NEX ID lifecycle event (create / claim / reset / delete / suspend / restore)
        lands in <code style={{ background: '#f1f5f9', padding: '1px 6px', borderRadius: 4, color: '#0f172a' }}>hq_audit_events</code>.
        This page is the durable source of truth — it survives device-local store wipes.
      </p>

      {/* Range filter */}
      <div style={{ marginBottom: 14, display: 'flex', gap: 8, alignItems: 'center' }}>
        <span style={{ color: '#475569', fontSize: 12, fontWeight: 500 }}>Window:</span>
        {RANGE_OPTIONS.map((r) => (
          <Link
            key={r}
            href={{ pathname: '/hq/registrations', query: { action, range: r } }}
            style={pillStyle(r === range)}
          >
            {r}
          </Link>
        ))}
      </div>

      {/* Count tiles */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 8, marginBottom: 16 }}>
        <Tile label="Total events" value={counts.total} />
        <Tile label="Created" value={counts.created} />
        <Tile label="Claimed" value={counts.claimed} />
        <Tile label="Reset" value={counts.reset} />
        <Tile label="Deleted" value={counts.deleted} />
        <Tile label="Suspended" value={counts.suspended} />
        <Tile label="Restored" value={counts.restored} />
      </div>

      {/* Sources */}
      {sources.length > 0 && (
        <div style={{ marginBottom: 16 }}>
          <div style={{ color: '#475569', fontSize: 12, marginBottom: 6, fontWeight: 500 }}>
            Registration source ({range}):
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {sources.map((s) => (
              <span key={s.source} style={sourcePillStyle}>
                {s.source}: <strong>{s.count}</strong>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Action filter */}
      <div style={{ marginBottom: 8, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {ACTION_OPTIONS.map((o) => (
          <Link
            key={o.v}
            href={{ pathname: '/hq/registrations', query: { action: o.v, range } }}
            style={pillStyle(o.v === action)}
          >
            {o.label}
          </Link>
        ))}
      </div>

      <div style={tableWrap}>
        <table style={tableStyle}>
          <thead>
            <tr>
              <th style={thStyle}>When</th>
              <th style={thStyle}>Action</th>
              <th style={thStyle}>NEX ID</th>
              <th style={thStyle}>Source</th>
              <th style={thStyle}>Prior → New</th>
              <th style={thStyle}>Extra</th>
            </tr>
          </thead>
          <tbody>
            {events.length === 0 ? (
              <tr><td colSpan={6} style={{ ...tdStyle, color: '#94a3b8', textAlign: 'center', padding: '24px 12px' }}>No events.</td></tr>
            ) : events.map((e) => {
              const d = e.details as Record<string, unknown>;
              const source = typeof d.source === 'string' ? d.source : '—';
              const prior = typeof d.prior_state === 'string' ? d.prior_state : null;
              const next = typeof d.new_state === 'string' ? d.new_state : null;
              const extra: Record<string, unknown> = { ...d };
              delete extra.source;
              delete extra.prior_state;
              delete extra.new_state;
              delete extra.sid_fingerprint;
              return (
                <tr key={e.id}>
                  <td style={tdStyle}>{new Date(e.at).toISOString().replace('T', ' ').slice(0, 19)}</td>
                  <td style={tdStyle}>{e.action.replace('nex_id.', '')}</td>
                  <td style={{ ...tdStyle, fontFamily: 'monospace', fontSize: 12 }}>
                    <Link href={`/hq/registrations/${encodeURIComponent(e.nex_id)}`} style={{ color: '#f97316', textDecoration: 'none', fontWeight: 500 }}>
                      {e.nex_id}
                    </Link>
                  </td>
                  <td style={tdStyle}>{source}</td>
                  <td style={tdStyle}>
                    {prior || next ? (
                      <span style={{ fontSize: 12 }}>
                        <code style={inlineCode}>{prior ?? '—'}</code> → <code style={inlineCode}>{next ?? '—'}</code>
                      </span>
                    ) : '—'}
                  </td>
                  <td style={{ ...tdStyle, fontFamily: 'monospace', fontSize: 12, color: '#64748b' }}>
                    {Object.keys(extra).length === 0 ? '—' : JSON.stringify(extra).slice(0, 120)}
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

function Tile({ label, value }: { label: string; value: number }) {
  return (
    <div style={tileStyle}>
      <div style={{ color: '#64748b', fontSize: 11, marginBottom: 4 }}>{label}</div>
      <div style={{ fontSize: 24, fontWeight: 600, color: '#0f172a' }}>{value}</div>
    </div>
  );
}

function pillStyle(active: boolean): React.CSSProperties {
  return {
    display: 'inline-block',
    padding: '5px 12px',
    borderRadius: 999,
    fontSize: 12,
    textDecoration: 'none',
    color: active ? '#ffffff' : '#334155',
    background: active ? '#f97316' : '#ffffff',
    border: active ? '1px solid #f97316' : '1px solid #e5e7eb',
    fontWeight: 500,
  };
}

const sourcePillStyle: React.CSSProperties = {
  display: 'inline-block',
  padding: '5px 12px',
  borderRadius: 999,
  fontSize: 12,
  background: '#ffffff',
  border: '1px solid #e5e7eb',
  color: '#334155',
};

const tileStyle: React.CSSProperties = {
  background: '#ffffff',
  border: '1px solid #e5e7eb',
  borderRadius: 10,
  padding: 14,
  boxShadow: '0 1px 2px rgba(15,23,42,0.04)',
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
  fontSize: 13,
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
const inlineCode: React.CSSProperties = {
  background: '#f1f5f9',
  padding: '1px 5px',
  borderRadius: 4,
  color: '#0f172a',
};
