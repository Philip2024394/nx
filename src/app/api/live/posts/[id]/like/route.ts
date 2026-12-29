/**
 * POST /api/live/posts/[id]/like — toggle like.
 *
 * Principle #2: a like MUST NOT create a contact. This route touches
 * only the Live reactions store; there is no path from here to the
 * main contact graph.
 */
import { NextResponse } from 'next/server';
import { getOrCreateVisitor } from '@/lib/session/session';
import { checkSameOrigin } from '@/lib/security/same-origin';
import { allow } from '@/lib/ratelimit';
import { ensureLoaded, getPost, toggleLike } from '@/lib/live/store';

export const dynamic = 'force-dynamic';

interface Params { params: Promise<{ id: string }> }

export async function POST(req: Request, ctx: Params) {
  const origin = checkSameOrigin(req);
  if (!origin.allow) return NextResponse.json({ error: 'forbidden_origin' }, { status: 403 });
  await ensureLoaded();
  const me = await getOrCreateVisitor();
  if (me.state !== 'claimed') return NextResponse.json({ error: 'not_claimed' }, { status: 401 });
  const { id } = await ctx.params;
  if (!allow(`live_like:${me.id}`, 60, 60_000)) return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  // B-II L3: refuse to report ok:true for a post that does not exist or
  // is not published. toggleLike silently no-ops on both cases and
  // previously returned ok:true with liked:false, misleading the client.
  const post = await getPost(id);
  if (!post || post.lifecycle !== 'published') {
    return NextResponse.json({ error: 'post_not_found' }, { status: 404 });
  }
  const result = await toggleLike(id, me.id, new Date().toISOString());
  return NextResponse.json({ ok: true, ...result });
}
