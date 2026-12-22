import { notFound } from 'next/navigation';
import { requireAdminForPage } from '@/lib/hq/server/require-admin';
import { getUserCounts, rangeFor, type TimeRange } from '@/lib/hq/server/queries';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

interface Props { searchParams: Promise<{ range?: string }>; }

function pickRange(raw: string | undefined): TimeRange {
  const r = raw === '24h' || raw === '7d' || raw === '30d' ? raw : '30d';
  return rangeFor(r);
}

export default async function HqUsers({ searchParams }: Props) {
  const ctx = await requireAdminForPage();
  if (!ctx) notFound();

  const sp = await searchParams;
  const range = pickRange(sp?.range);
  const counts = await getUserCounts(range);

  return (
    <div>
      <h1 style={{ fontSize: 24, marginBottom: 4 }}>Users</h1>
      <p style={{ color: '#9ca3af', marginBottom: 16, fontSize: 13 }}>
        Range: {range.label}. HQ records NEX user events only; no user is
        identifiable by content from this view. Raw IPs are never stored.
      </p>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 12 }}>
        <Stat label="New users (first_seen)" value={counts.new_users} />
        <Stat label="Claim events" value={counts.new_buyers} />
        <Stat label="Returning sessions" value={counts.returning} />
      </div>

      <p style={{ color: '#6b7280', marginTop: 16, fontSize: 12 }}>
        &ldquo;New buyer&rdquo; is recorded when a /claim flow completes. HQ never
        exposes conversation contents, PINs, payment secrets, or vault
        items.
      </p>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div style={{ background: '#111827', border: '1px solid #1f2937', padding: 12, borderRadius: 8 }}>
      <div style={{ color: '#9ca3af', fontSize: 12 }}>{label}</div>
      <div style={{ color: '#e5e7eb', fontSize: 22, fontWeight: 600 }}>{value.toLocaleString()}</div>
    </div>
  );
}
