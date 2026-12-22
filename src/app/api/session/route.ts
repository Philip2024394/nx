import { NextResponse } from 'next/server';
import { getOrCreateVisitor } from '@/lib/session/session';

/**
 * GET /api/session
 *
 * Returns the caller's own session-bound identity. Used by client
 * components (chat playground, settings, moderation menus) that need
 * the viewer's userId to decide which messages are "mine" and whether
 * moderation controls should be visible.
 *
 * Shape is intentionally narrow — only fields the caller already knows
 * about themselves are returned. No other user's PII is reachable here.
 *
 * Why not reuse /api/profile: /api/profile handles mutations (PATCH)
 * only. A dedicated read-only GET keeps the client bootstrap cheap
 * and avoids surfacing editable fields the viewer doesn't need.
 */
export async function GET() {
  const me = await getOrCreateVisitor();
  return NextResponse.json({
    user: {
      id: me.id,
      displayName: me.displayName,
      profileImage: me.profileImage ?? null,
    },
  });
}
