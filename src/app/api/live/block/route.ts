/** POST /api/live/block { blockedUserId, value } — toggle a Live-scoped block. */
import { NextResponse } from 'next/server';
import { getOrCreateVisitor } from '@/lib/session/session';
import { checkSameOrigin } from '@/lib/security/same-origin';
import { allow } from '@/lib/ratelimit';
import { ensureLoaded, setBlock, hasBlock } from '@/lib/live/store';
import { setBlockSchema } from '@/lib/live/validation';
import { getUser } from '@/lib/data/store';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const origin = checkSameOrigin(req);
  if (!origin.allow) return NextResponse.json({ error: 'forbidden_origin' }, { status: 403 });
  await ensureLoaded();
  const me = await getOrCreateVisitor();
  if (me.state !== 'claimed') return NextResponse.json({ error: 'not_claimed' }, { status: 401 });
  if (!allow(`live_block:${me.id}`, 30, 60_000)) return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  let json: unknown;
  try { json = await req.json(); } catch { return NextResponse.json({ error: 'invalid_json' }, { status: 400 }); }
  const parsed = setBlockSchema.safeParse(json);
  if (!parsed.success) return NextResponse.json({ error: 'invalid_payload' }, { status: 400 });
  const target = await getUser(parsed.data.blockedUserId);
  if (!target) return NextResponse.json({ error: 'user_not_found' }, { status: 404 });
  await setBlock(me.id, target.id, new Date().toISOString(), parsed.data.value);
  const blocked = await hasBlock(me.id, target.id);
  return NextResponse.json({ ok: true, blocked });
}
