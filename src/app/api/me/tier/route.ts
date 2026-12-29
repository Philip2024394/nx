/**
 * GET /api/me/tier
 *
 * Returns the authenticated visitor's resolved tier so the client-side
 * chat router can pick the correct transport:
 *   • tier=paid → MessagesApiTransport (plaintext to Supabase).
 *   • tier=free → RelayTransport (ciphertext to /api/chat/relay).
 *
 * The client MUST NOT be trusted to re-report its own tier back to
 * write endpoints — all persistence decisions still resolve server-side
 * via the gate. This endpoint exists only to steer the client's choice
 * of transport; the final tier check always happens at the server.
 */
import { NextResponse } from 'next/server';
import { getVisitorOrNull } from '@/lib/session/session';
import { resolveTier } from '@/lib/tier/gate';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(): Promise<Response> {
  const visitor = await getVisitorOrNull();
  if (!visitor) {
    // Anonymous: route as free so the client doesn't accidentally POST
    // plaintext to /api/messages. Final gate on the server is
    // authoritative.
    return NextResponse.json(
      {
        tier: 'free',
        source: 'default-anonymous',
        destructiveSafe: false,
        userId: null,
      },
      { headers: { 'cache-control': 'no-store' } },
    );
  }
  const ctx = await resolveTier(visitor.id);
  return NextResponse.json(
    { ...ctx, userId: visitor.id },
    { headers: { 'cache-control': 'no-store' } },
  );
}
