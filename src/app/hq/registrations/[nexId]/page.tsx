import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdminForPage } from '@/lib/hq/server/require-admin';
import {
  listRegistrationsForNexId,
  inferCurrentState,
} from '@/lib/hq/server/registrations';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function HqRegistrationDetail({
  params,
}: {
  params: Promise<{ nexId: string }>;
}) {
  const ctx = await requireAdminForPage();
  if (!ctx) notFound();

  const { nexId: encoded } = await params;
  const nexId = decodeURIComponent(encoded).toUpperCase();
  const events = await listRegistrationsForNexId(nexId);
  const state = inferCurrentState(events);

  return (
    <div>
      <div style={{ marginBottom: 12 }}>
        <Link href="/hq/registrations" style={{ color: '#f97316', textDecoration: 'none', fontSize: 13, fontWeight: 500 }}>
          ← Back to registrations
        </Link>
      </div>
      <h1 style={{ fontSize: 28, marginBottom: 4, fontFamily: 'monospace', color: '#0f172a', fontWeight: 600 }}>{nexId}</h1>
      <div style={{ color: '#475569', marginBottom: 20, fontSize: 13 }}>
        Current state inferred from the audit timeline:{' '}
        <strong style={{ color: stateColor(state) }}>{state}</strong>
      </div>

      {events.length === 0 ? (
        <div style={{ ...card, color: '#64748b' }}>
          No audit events for this NEX ID. Either the ID does not exist, or it
          was created before the <code style={inlineCode}>nex_id.*</code> audit wiring landed
          (2026-12-29). Device-local state may still have the row — check the
          store or wait until the first lifecycle event lands.
        </div>
      ) : (
        <ol style={timelineStyle}>
          {events.map((e, i) => {
            const d = e.details as Record<string, unknown>;
            const source = typeof d.source === 'string' ? d.source : null;
            const prior = typeof d.prior_state === 'string' ? d.prior_state : null;
            const next = typeof d.new_state === 'string' ? d.new_state : null;
            const extra: Record<string, unknown> = { ...d };
            delete extra.source;
            delete extra.prior_state;
            delete extra.new_state;
            return (
              <li key={e.id} style={{ ...stepStyle, borderLeftColor: actionColor(e.action) }}>
                <div style={{ fontSize: 11, color: '#64748b', marginBottom: 2 }}>
                  Step {i + 1} · {new Date(e.at).toISOString().replace('T', ' ').slice(0, 19)}
                </div>
                <div style={{ fontSize: 15, fontWeight: 600, color: '#0f172a' }}>
                  {e.action.replace('nex_id.', '')}
                </div>
                <div style={{ fontSize: 13, color: '#334155', marginTop: 4 }}>
                  {source && <>Source: <code style={inlineCode}>{source}</code>{' '}</>}
                  {(prior || next) && <>· <code style={inlineCode}>{prior ?? '—'}</code> → <code style={inlineCode}>{next ?? '—'}</code></>}
                </div>
                {Object.keys(extra).length > 0 && (
                  <pre style={{ fontSize: 11, color: '#334155', marginTop: 8, background: '#f8fafc', border: '1px solid #e5e7eb', padding: 8, borderRadius: 6, overflow: 'auto' }}>
                    {JSON.stringify(extra, null, 2)}
                  </pre>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}

function stateColor(s: ReturnType<typeof inferCurrentState>): string {
  switch (s) {
    case 'guest': return '#64748b';
    case 'claimed': return '#16a34a';
    case 'suspended': return '#d97706';
    case 'deleted': return '#dc2626';
    default: return '#94a3b8';
  }
}

function actionColor(a: string): string {
  if (a === 'nex_id.created') return '#2563eb';
  if (a === 'nex_id.claimed') return '#16a34a';
  if (a === 'nex_id.reset') return '#7c3aed';
  if (a === 'nex_id.deleted') return '#dc2626';
  if (a === 'nex_id.suspended') return '#d97706';
  if (a === 'nex_id.restored') return '#059669';
  return '#94a3b8';
}

const card: React.CSSProperties = {
  background: '#ffffff',
  border: '1px solid #e5e7eb',
  borderRadius: 10,
  padding: 18,
  fontSize: 13,
  boxShadow: '0 1px 2px rgba(15,23,42,0.04)',
};
const timelineStyle: React.CSSProperties = {
  listStyle: 'none',
  padding: 0,
  margin: 0,
  display: 'flex',
  flexDirection: 'column',
  gap: 12,
};
const stepStyle: React.CSSProperties = {
  background: '#ffffff',
  border: '1px solid #e5e7eb',
  borderLeft: '4px solid #94a3b8',
  borderRadius: 10,
  padding: 14,
  boxShadow: '0 1px 2px rgba(15,23,42,0.04)',
};
const inlineCode: React.CSSProperties = {
  background: '#f1f5f9',
  padding: '1px 5px',
  borderRadius: 4,
  color: '#0f172a',
};
