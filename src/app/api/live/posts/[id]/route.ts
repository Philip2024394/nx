/**
 * PATCH /api/live/posts/[id]    — edit caption/audience (creator only).
 * DELETE /api/live/posts/[id]   — soft-remove (creator only).
 * POST /api/live/posts/[id]/publish exists as a sibling route for clarity.
 */
import { NextResponse } from 'next/server';
import { getOrCreateVisitor } from '@/lib/session/session';
import { checkSameOrigin } from '@/lib/security/same-origin';
import { allow } from '@/lib/ratelimit';
import { ensureLoaded, getPost, removePost, updatePost } from '@/lib/live/store';
import { updatePostSchema } from '@/lib/live/validation';

export const dynamic = 'force-dynamic';

interface Params { params: Promise<{ id: string }> }

export async function PATCH(req: Request, ctx: Params) {
  const origin = checkSameOrigin(req);
  if (!origin.allow) return NextResponse.json({ error: 'forbidden_origin' }, { status: 403 });
  await ensureLoaded();
  const me = await getOrCreateVisitor();
  if (me.state !== 'claimed') return NextResponse.json({ error: 'not_claimed' }, { status: 401 });
  const { id } = await ctx.params;
  if (!allow(`live_post_patch:${me.id}`, 30, 60_000)) return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  const post = await getPost(id);
  if (!post) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  if (post.creatorUserId !== me.id) return NextResponse.json({ error: 'forbidden' }, { status: 403 });

  let json: unknown;
  try { json = await req.json(); } catch { return NextResponse.json({ error: 'invalid_json' }, { status: 400 }); }
  const parsed = updatePostSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid_payload', details: parsed.error.flatten() }, { status: 400 });
  }
  const updated = await updatePost(id, parsed.data);
  if (!updated) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  return NextResponse.json({ ok: true, post: updated });
}

export async function DELETE(req: Request, ctx: Params) {
  const origin = checkSameOrigin(req);
  if (!origin.allow) return NextResponse.json({ error: 'forbidden_origin' }, { status: 403 });
  await ensureLoaded();
  const me = await getOrCreateVisitor();
  if (me.state !== 'claimed') return NextResponse.json({ error: 'not_claimed' }, { status: 401 });
  const { id } = await ctx.params;
  const post = await getPost(id);
  if (!post) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  if (post.creatorUserId !== me.id) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  await removePost(id, new Date().toISOString());
  return NextResponse.json({ ok: true });
}
