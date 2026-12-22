/** POST /api/live/posts/[id]/save — toggle save. */
import { NextResponse } from 'next/server';
import { getOrCreateVisitor } from '@/lib/session/session';
import { checkSameOrigin } from '@/lib/security/same-origin';
import { allow } from '@/lib/ratelimit';
import { ensureLoaded, hasSave, setSave } from '@/lib/live/store';
import { setSaveSchema } from '@/lib/live/validation';

export const dynamic = 'force-dynamic';

interface Params { params: Promise<{ id: string }> }

export async function POST(req: Request, ctx: Params) {
  const origin = checkSameOrigin(req);
  if (!origin.allow) return NextResponse.json({ error: 'forbidden_origin' }, { status: 403 });
  await ensureLoaded();
  const me = await getOrCreateVisitor();
  if (me.state !== 'claimed') return NextResponse.json({ error: 'not_claimed' }, { status: 401 });
  const { id } = await ctx.params;
  if (!allow(`live_save:${me.id}`, 60, 60_000)) return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  let json: unknown;
  try { json = await req.json(); } catch { return NextResponse.json({ error: 'invalid_json' }, { status: 400 }); }
  const parsed = setSaveSchema.safeParse(json);
  if (!parsed.success) return NextResponse.json({ error: 'invalid_payload' }, { status: 400 });
  await setSave(me.id, id, new Date().toISOString(), parsed.data.value);
  const saved = await hasSave(me.id, id);
  return NextResponse.json({ ok: true, saved });
}
