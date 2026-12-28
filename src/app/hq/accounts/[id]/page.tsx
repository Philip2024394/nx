/**
 * /hq/accounts/[id] — HQ-managed account detail panel.
 *
 * Server component. Fetches the bundle server-side so the initial render
 * reflects authoritative state. Interactive forms live in the client
 * component imported below.
 */
import 'server-only';
import { notFound } from 'next/navigation';
import { requireAdminForPage } from '@/lib/hq/server/require-admin';
import { getHqAccountBundle } from '@/lib/hq/accounts/store';
import { HqAccountDetail } from './HqAccountDetail';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function HqAccountPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const ctx = await requireAdminForPage({
    permission: 'hq:users:read',
  });
  if (!ctx) notFound();
  const bundle = await getHqAccountBundle(id);
  if (!bundle) notFound();
  return <HqAccountDetail bundle={bundle} />;
}
