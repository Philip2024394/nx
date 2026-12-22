/**
 * POST /api/live/posts/[id]/report — flag a post.
 *
 * Reports are deduped per (post, reporter). The moderation queue is a
 * future owner-approved surface; for now rows accumulate server-side
 * so a reviewer can inspect them.
 */
import { NextResponse } from 'next/server';
import { getOrCreateVisitor } from '@/lib/session/session';
import { checkSameOrigin } from '@/lib/security/same-origin';
import { allow } from '@/lib/ratelimit';
import { ensureLoaded, reportPost } from '@/lib/live/store';
import { reportPostSchema } from '@/lib/live/validation';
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
  if (!allow(`live_report:${me.id}`, 20, 60_000)) return NextResponse.json({ error: 'rate_limited' }, { status: 429 });

  let json: unknown;
  try { json = await req.json(); } catch { return NextResponse.json({ error: 'invalid_json' }, { status: 400 }); }
  const parsed = reportPostSchema.safeParse(json);
  if (!parsed.success) return NextResponse.json({ error: 'invalid_payload', details: parsed.error.flatten() }, { status: 400 });

  const row = await reportPost({
    id: internalId(),
    postId: id,
    reporterUserId: me.id,
    reason: parsed.data.reason,
    context: parsed.data.context,
    now: new Date().toISOString(),
  });
  if (!row) return NextResponse.json({ error: 'post_not_found' }, { status: 404 });
  return NextResponse.json({ ok: true });
}
