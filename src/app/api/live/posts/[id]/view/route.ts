/**
 * POST /api/live/posts/[id]/view — record a view.
 *
 * Principle #2: recording a view MUST NOT create a contact.
 * Creator's own views are not counted.
 */
import { NextResponse } from 'next/server';
import { getOrCreateVisitor } from '@/lib/session/session';
import { checkSameOrigin } from '@/lib/security/same-origin';
import { allow } from '@/lib/ratelimit';
import { ensureLoaded, recordView } from '@/lib/live/store';

export const dynamic = 'force-dynamic';

interface Params { params: Promise<{ id: string }> }

export async function POST(req: Request, ctx: Params) {
  const origin = checkSameOrigin(req);
  if (!origin.allow) return NextResponse.json({ error: 'forbidden_origin' }, { status: 403 });
  await ensureLoaded();
  const me = await getOrCreateVisitor();
  const { id } = await ctx.params;
  // Low-ish per-minute cap; a view-ping on every scroll is expected.
  if (!allow(`live_view:${me.id}`, 240, 60_000)) return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  await recordView(id, me.id, new Date().toISOString());
  return NextResponse.json({ ok: true });
}
