/**
 * GET  /api/live/posts/[id]/comments — list comments (public).
 * POST /api/live/posts/[id]/comments — add comment (claimed only).
 *
 * Comments are a public surface. They DO NOT share storage, threading,
 * or notifications with private chat conversations (owner-sealed).
 * Principle #2: adding a comment MUST NOT create a contact.
 */
import { NextResponse } from 'next/server';
import { getOrCreateVisitor } from '@/lib/session/session';
import { checkSameOrigin } from '@/lib/security/same-origin';
import { allow } from '@/lib/ratelimit';
import { addComment, ensureLoaded, getPost, hasBlock, listCommentsFor } from '@/lib/live/store';
import { addCommentSchema } from '@/lib/live/validation';
import { internalId } from '@/lib/ids';
import { getUser } from '@/lib/data/store';

export const dynamic = 'force-dynamic';

interface Params { params: Promise<{ id: string }> }

export async function GET(_req: Request, ctx: Params) {
  await ensureLoaded();
  const { id } = await ctx.params;
  const rows = await listCommentsFor(id);
  // Resolve author display info; omit any whose user record no longer exists.
  const resolved: Array<{
    id: string;
    body: string;
    createdAt: string;
    editedAt: string | null;
    author: { userId: string; displayName: string; slug: string | null; profileImage: string | null };
  }> = [];
  for (const c of rows) {
    const u = await getUser(c.authorUserId);
    if (!u) continue;
    resolved.push({
      id: c.id,
      body: c.body,
      createdAt: c.createdAt,
      editedAt: c.editedAt,
      author: { userId: u.id, displayName: u.displayName, slug: u.slug, profileImage: u.profileImage },
    });
  }
  return NextResponse.json({ ok: true, comments: resolved });
}

export async function POST(req: Request, ctx: Params) {
  const origin = checkSameOrigin(req);
  if (!origin.allow) return NextResponse.json({ error: 'forbidden_origin' }, { status: 403 });
  await ensureLoaded();
  const me = await getOrCreateVisitor();
  if (me.state !== 'claimed') return NextResponse.json({ error: 'not_claimed' }, { status: 401 });
  const { id } = await ctx.params;
  if (!allow(`live_comment:${me.id}`, 30, 60_000)) return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  const post = await getPost(id);
  if (!post || post.lifecycle !== 'published') return NextResponse.json({ error: 'not_found' }, { status: 404 });
  if (await hasBlock(post.creatorUserId, me.id)) {
    // Creator blocked commenter.
    return NextResponse.json({ error: 'blocked_by_creator' }, { status: 403 });
  }

  let json: unknown;
  try { json = await req.json(); } catch { return NextResponse.json({ error: 'invalid_json' }, { status: 400 }); }
  const parsed = addCommentSchema.safeParse(json);
  if (!parsed.success) return NextResponse.json({ error: 'invalid_payload', details: parsed.error.flatten() }, { status: 400 });

  const row = await addComment({
    id: internalId(),
    postId: id,
    authorUserId: me.id,
    body: parsed.data.body.trim(),
    createdAt: new Date().toISOString(),
  });
  if (!row) return NextResponse.json({ error: 'post_unavailable' }, { status: 404 });
  return NextResponse.json({ ok: true, comment: row }, { status: 201 });
}
