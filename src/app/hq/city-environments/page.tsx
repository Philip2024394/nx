/**
 * /hq/city-environments — NEX City management surface.
 *
 * Admin-gated via requireAdminForPage. Failure → notFound() (same
 * pattern as the rest of /hq/*).
 *
 * Doctrine: this is the ONLY surface that can create/edit a
 * CityEnvironment, upload a CityAsset, or approve a CityMerchantPlacement.
 * Business surfaces (Sample 2, /me/shop) cannot reach these records.
 *
 * Phase 8 scope — read-only management view. Mutations (create env,
 * upload asset, approve placement) are wired via a Supabase-backed
 * admin API once migrations 0052/0053 are applied. For now the page
 * surfaces the current local-store state so HQ operators can verify
 * what NEX City looks like.
 */
import { notFound } from 'next/navigation';
import { requireAdminForPage } from '@/lib/hq/server/require-admin';
import {
  listAssets,
  listEnvironments,
  listPlacements,
} from '@/lib/nex-city/store';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function HqCityEnvironmentsPage() {
  const ctx = await requireAdminForPage();
  if (!ctx) notFound();

  const [envs, assets, placements] = await Promise.all([
    listEnvironments(),
    listAssets(),
    listPlacements(),
  ]);

  const approvedCount = placements.filter((p) => p.approvedBy != null).length;
  const pendingCount = placements.length - approvedCount;

  return (
    <div>
      <h1 style={{ fontSize: 28, marginBottom: 4, color: '#0f172a', fontWeight: 600 }}>
        NEX City Environments
      </h1>
      <p style={{ color: '#475569', marginBottom: 20, fontSize: 13 }}>
        Platform-controlled discovery destination. Businesses cannot write
        here — only HQ can create environments, upload assets, or approve
        placements. Separation is enforced in data model + RLS.
      </p>

      <section style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16, marginBottom: 24 }}>
        <Card title="Environments" value={envs.length} />
        <Card title="Assets" value={assets.length} />
        <Card title="Placements (approved / pending)" value={`${approvedCount} / ${pendingCount}`} />
      </section>

      <h2 style={{ fontSize: 18, margin: '8px 0 12px', color: '#0f172a', fontWeight: 600 }}>
        Environments
      </h2>
      <div style={{ overflowX: 'auto', background: '#fff', border: '1px solid #e2e8f0', borderRadius: 8 }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
          <thead>
            <tr style={{ background: '#f8fafc', textAlign: 'left' }}>
              <th style={th}>Slug</th>
              <th style={th}>Category</th>
              <th style={th}>Name</th>
              <th style={th}>Published</th>
              <th style={th}>Updated</th>
            </tr>
          </thead>
          <tbody>
            {envs.length === 0 ? (
              <tr>
                <td colSpan={5} style={{ padding: 16, color: '#64748b' }}>
                  No environments yet. Run `seedNexCity()` or create one via
                  the (forthcoming) admin API.
                </td>
              </tr>
            ) : (
              envs.map((e) => (
                <tr key={e.id} style={{ borderTop: '1px solid #e2e8f0' }}>
                  <td style={td}><code>{e.slug}</code></td>
                  <td style={td}>{e.category}</td>
                  <td style={td}>{e.name}</td>
                  <td style={td}>{e.isPublished ? 'Yes' : 'No'}</td>
                  <td style={td}>{e.updatedAt}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <h2 style={{ fontSize: 18, margin: '24px 0 12px', color: '#0f172a', fontWeight: 600 }}>
        Assets
      </h2>
      <div style={{ overflowX: 'auto', background: '#fff', border: '1px solid #e2e8f0', borderRadius: 8 }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
          <thead>
            <tr style={{ background: '#f8fafc', textAlign: 'left' }}>
              <th style={th}>Kind</th>
              <th style={th}>URL</th>
              <th style={th}>Licence</th>
              <th style={th}>Uploaded by</th>
            </tr>
          </thead>
          <tbody>
            {assets.length === 0 ? (
              <tr>
                <td colSpan={4} style={{ padding: 16, color: '#64748b' }}>
                  No assets.
                </td>
              </tr>
            ) : (
              assets.map((a) => (
                <tr key={a.id} style={{ borderTop: '1px solid #e2e8f0' }}>
                  <td style={td}>{a.kind}</td>
                  <td style={td}><code>{a.url}</code></td>
                  <td style={td}>{a.licence}</td>
                  <td style={td}>{a.uploadedBy}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <p style={{ marginTop: 24, color: '#64748b', fontSize: 12 }}>
        Migrations <code>0052_city_environments.sql</code> +{' '}
        <code>0053_city_rls.sql</code> are authored but <strong>unapplied</strong>.
        Production Supabase writes are blocked until owner apply-auth.
      </p>
    </div>
  );
}

const th: React.CSSProperties = { padding: '8px 12px', fontWeight: 600, color: '#475569' };
const td: React.CSSProperties = { padding: '8px 12px', color: '#0f172a' };

function Card({ title, value }: { title: string; value: number | string }) {
  return (
    <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 8, padding: 16 }}>
      <div style={{ fontSize: 12, color: '#64748b', marginBottom: 4 }}>{title}</div>
      <div style={{ fontSize: 24, fontWeight: 600, color: '#0f172a' }}>{value}</div>
    </div>
  );
}
