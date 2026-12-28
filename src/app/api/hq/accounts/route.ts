/**
 * GET /api/hq/accounts
 *
 * List every NexUser row with managedByHq=true. Admin-only.
 */
import 'server-only';
import { NextResponse, type NextRequest } from 'next/server';
import { requireHqPermission } from '@/lib/hq/server/require-hq-permission';
import { listHqManagedUsers } from '@/lib/hq/accounts/store';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(req: NextRequest): Promise<NextResponse> {
  const gate = await requireHqPermission(req, { permission: 'hq:users:list' });
  if (!gate.ok) return gate.response;
  const users = await listHqManagedUsers();
  return NextResponse.json({
    count: users.length,
    accounts: users.map((u) => ({
      id: u.id,
      nexId: u.nexId,
      slug: u.slug,
      displayName: u.displayName,
      country: u.country,
      occupation: u.occupation ?? null,
      tagline: u.tagline ?? null,
      hqSuspendedAt: u.hqSuspendedAt ?? null,
      hqManagedAt: u.hqManagedAt ?? null,
      lastSeenAt: u.lastSeenAt,
    })),
  });
}
