/** POST /api/live/posts/[id]/not-interested — mark a post as not interesting. */
import { NextResponse } from 'next/server';
import { getOrCreateVisitor } from '@/lib/session/session';
import { checkSameOrigin } from '@/lib/security/same-origin';
import { allow } from '@/lib/ratelimit';
import { ensureLoaded, markNotInterested } from '@/lib/live/store';
import { internalId } from '@/lib/ids';

export const dynamic = 'force-dynamic';

interface Params { params: Promise<{ id: string }> }

export async function POST(req: Request, ctx: Params) {
  const origin = checkSameOrigin(req);
  if (!origin.allow) return NextResponse.json({ error: 'forbidden_origin' }, { status: 403 });
  await ensureLoaded();
  const me = await getOrCreateVisitor();
  if (me.state !== 'claimed') return NextResponse.json({ error: 'not_claimed' }, { status: 401 });
  const { id } = await ctx.params;
  if (!allow(`live_ni:${me.id}`, 60, 60_000)) return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  await markNotInterested({
    id: internalId(),
    userId: me.id,
    targetUserId: null,
    postId: id,
    now: new Date().toISOString(),
  });
  return NextResponse.json({ ok: true });
}
