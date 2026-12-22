/**
 * PATCH  /api/live/comments/[id] — edit own comment.
 * DELETE /api/live/comments/[id] — soft-delete (author or post creator).
 */
import { NextResponse } from 'next/server';
import { getOrCreateVisitor } from '@/lib/session/session';
import { checkSameOrigin } from '@/lib/security/same-origin';
import { allow } from '@/lib/ratelimit';
import { editComment, ensureLoaded, softDeleteComment } from '@/lib/live/store';
import { editCommentSchema } from '@/lib/live/validation';

export const dynamic = 'force-dynamic';

interface Params { params: Promise<{ id: string }> }

export async function PATCH(req: Request, ctx: Params) {
  const origin = checkSameOrigin(req);
  if (!origin.allow) return NextResponse.json({ error: 'forbidden_origin' }, { status: 403 });
  await ensureLoaded();
  const me = await getOrCreateVisitor();
  if (me.state !== 'claimed') return NextResponse.json({ error: 'not_claimed' }, { status: 401 });
  const { id } = await ctx.params;
  if (!allow(`live_comment_edit:${me.id}`, 30, 60_000)) return NextResponse.json({ error: 'rate_limited' }, { status: 429 });

  let json: unknown;
  try { json = await req.json(); } catch { return NextResponse.json({ error: 'invalid_json' }, { status: 400 }); }
  const parsed = editCommentSchema.safeParse(json);
  if (!parsed.success) return NextResponse.json({ error: 'invalid_payload', details: parsed.error.flatten() }, { status: 400 });

  const row = await editComment(id, me.id, parsed.data.body.trim(), new Date().toISOString());
  if (!row) return NextResponse.json({ error: 'not_found_or_forbidden' }, { status: 404 });
  return NextResponse.json({ ok: true, comment: row });
}

export async function DELETE(req: Request, ctx: Params) {
  const origin = checkSameOrigin(req);
  if (!origin.allow) return NextResponse.json({ error: 'forbidden_origin' }, { status: 403 });
  await ensureLoaded();
  const me = await getOrCreateVisitor();
  if (me.state !== 'claimed') return NextResponse.json({ error: 'not_claimed' }, { status: 401 });
  const { id } = await ctx.params;
  const ok = await softDeleteComment(id, me.id, new Date().toISOString());
  if (!ok) return NextResponse.json({ error: 'not_found_or_forbidden' }, { status: 404 });
  return NextResponse.json({ ok: true });
}
