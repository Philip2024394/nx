/**
 * POST /api/live/follow { creatorUserId, value }
 *
 * Principle #2: following a creator MUST NOT create a contact.
 * The follow graph lives in the Live store only.
 */
import { NextResponse } from 'next/server';
import { getOrCreateVisitor } from '@/lib/session/session';
import { checkSameOrigin } from '@/lib/security/same-origin';
import { allow } from '@/lib/ratelimit';
import { ensureLoaded, setFollow, isFollowing } from '@/lib/live/store';
import { setFollowSchema } from '@/lib/live/validation';
import { getUser } from '@/lib/data/store';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const origin = checkSameOrigin(req);
  if (!origin.allow) return NextResponse.json({ error: 'forbidden_origin' }, { status: 403 });
  await ensureLoaded();
  const me = await getOrCreateVisitor();
  if (me.state !== 'claimed') return NextResponse.json({ error: 'not_claimed' }, { status: 401 });
  if (!allow(`live_follow:${me.id}`, 60, 60_000)) return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  let json: unknown;
  try { json = await req.json(); } catch { return NextResponse.json({ error: 'invalid_json' }, { status: 400 }); }
  const parsed = setFollowSchema.safeParse(json);
  if (!parsed.success) return NextResponse.json({ error: 'invalid_payload' }, { status: 400 });
  const creator = await getUser(parsed.data.creatorUserId);
  if (!creator || creator.state !== 'claimed') return NextResponse.json({ error: 'creator_not_found' }, { status: 404 });
  await setFollow(me.id, creator.id, new Date().toISOString(), parsed.data.value);
  const following = await isFollowing(me.id, creator.id);
  return NextResponse.json({ ok: true, following });
}
