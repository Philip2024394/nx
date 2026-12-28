/**
 * /hq/accounts — list of HQ-managed operational accounts.
 */
import 'server-only';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdminForPage } from '@/lib/hq/server/require-admin';
import { listHqManagedUsers } from '@/lib/hq/accounts/store';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function HqAccountsPage() {
  const ctx = await requireAdminForPage({ permission: 'hq:users:list' });
  if (!ctx) notFound();
  const accounts = await listHqManagedUsers();
  return (
    <section>
      <h1 style={{ fontSize: 22, marginBottom: 8 }}>HQ Managed Accounts</h1>
      <p style={{ color: '#9ca3af', marginBottom: 20, fontSize: 14 }}>
        {accounts.length} operational account{accounts.length === 1 ? '' : 's'}.
        HQ staff with the correct permission may edit profile, upload avatar,
        write Shop products, publish Live posts, and reply inside
        conversations AS these accounts. Regular user accounts are untouched.
      </p>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
        <thead>
          <tr style={{ textAlign: 'left', borderBottom: '1px solid #1f2937' }}>
            <th style={{ padding: 8 }}>Display name</th>
            <th style={{ padding: 8 }}>NEX ID</th>
            <th style={{ padding: 8 }}>Occupation</th>
            <th style={{ padding: 8 }}>Country</th>
            <th style={{ padding: 8 }}>Status</th>
          </tr>
        </thead>
        <tbody>
          {accounts.map((u) => (
            <tr key={u.id} style={{ borderBottom: '1px solid #111827' }}>
              <td style={{ padding: 8 }}>
                <Link href={`/hq/accounts/${u.id}`} style={{ color: '#93c5fd' }}>
                  {u.displayName}
                </Link>
              </td>
              <td style={{ padding: 8, color: '#9ca3af' }}>{u.nexId}</td>
              <td style={{ padding: 8, color: '#9ca3af' }}>
                {u.occupation ?? '—'}
              </td>
              <td style={{ padding: 8, color: '#9ca3af' }}>{u.country ?? '—'}</td>
              <td style={{ padding: 8 }}>
                {u.hqSuspendedAt ? (
                  <span style={{ color: '#f87171' }}>suspended</span>
                ) : (
                  <span style={{ color: '#34d399' }}>active</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
