import { NextResponse } from 'next/server';
import { getUser } from '@/lib/data/store';

/**
 * GET /api/presence/:userId
 * Conservative presence. lastSeenAt within 60s = online. Otherwise offline.
 * If the owner hides their status, state is 'unknown' — no single stale
 * connection decides availability.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ userId: string }> }) {
  const { userId } = await params;
  const u = await getUser(userId);
  if (!u) return NextResponse.json({ state: 'unknown' });
  if (u.hideOnline) return NextResponse.json({ state: 'unknown' });
  const last = new Date(u.lastSeenAt).getTime();
  const state = Date.now() - last < 60_000 ? 'online' : 'offline';
  return NextResponse.json({ state });
}
