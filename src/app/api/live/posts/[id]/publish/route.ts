/**
 * POST /api/live/posts/[id]/publish — flip a draft post to published.
 * Creator only.
 */
import { NextResponse } from 'next/server';
import { getOrCreateVisitor } from '@/lib/session/session';
import { checkSameOrigin } from '@/lib/security/same-origin';
import { allow } from '@/lib/ratelimit';
import { ensureLoaded, getPost, publishPost } from '@/lib/live/store';

export const dynamic = 'force-dynamic';

interface Params { params: Promise<{ id: string }> }

export async function POST(req: Request, ctx: Params) {
  const origin = checkSameOrigin(req);
  if (!origin.allow) return NextResponse.json({ error: 'forbidden_origin' }, { status: 403 });
  await ensureLoaded();
  const me = await getOrCreateVisitor();
  if (me.state !== 'claimed') return NextResponse.json({ error: 'not_claimed' }, { status: 401 });
  const { id } = await ctx.params;
  if (!allow(`live_post_publish:${me.id}`, 10, 60_000)) return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  const post = await getPost(id);
  if (!post) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  if (post.creatorUserId !== me.id) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  const updated = await publishPost(id, new Date().toISOString());
  if (!updated) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  return NextResponse.json({ ok: true, post: updated });
}
