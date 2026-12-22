import { notFound } from 'next/navigation';
import { requireAdminForPage } from '@/lib/hq/server/require-admin';
import { getOverview, rangeFor, type TimeRange } from '@/lib/hq/server/queries';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

interface Props { searchParams: Promise<{ range?: string }>; }

function pickRange(raw: string | undefined): TimeRange {
  const r = raw === '24h' || raw === '7d' || raw === '30d' ? raw : '7d';
  return rangeFor(r);
}

export default async function HqFunnel({ searchParams }: Props) {
  const ctx = await requireAdminForPage();
  if (!ctx) notFound();

  const sp = await searchParams;
  const range = pickRange(sp?.range);
  const stats = await getOverview(range);
  const max = Math.max(1, ...stats.funnel.map((f) => f.count));

  return (
    <div>
      <h1 style={{ fontSize: 24, marginBottom: 4 }}>Funnel</h1>
      <p style={{ color: '#9ca3af', marginBottom: 16, fontSize: 13 }}>
        Range: {range.label}. Each step is an allowlisted event name; the
        client cannot invent new ones.
      </p>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {stats.funnel.map((f) => (
          <div key={f.name} style={{ background: '#111827', border: '1px solid #1f2937', borderRadius: 8, padding: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
              <span>{f.name}</span>
              <span style={{ color: '#9ca3af' }}>{f.count.toLocaleString()}</span>
            </div>
            <div style={{ marginTop: 6, background: '#0b0b0d', borderRadius: 4, overflow: 'hidden', height: 8 }}>
              <div style={{ background: '#FF7200', width: `${(f.count / max) * 100}%`, height: '100%' }} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
