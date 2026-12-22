/**
 * POST /api/live/posts/[id]/share — increment shareCount.
 *
 * Called by the client AFTER the Universal Share flow completes
 * (native share sheet confirmed, or destination URL copied). The
 * Universal Share destinations live in src/lib/share/destinations.ts
 * and are consumed by src/components/share/UniversalShareSheet.tsx —
 * this endpoint is the counter write-back only.
 */
import { NextResponse } from 'next/server';
import { getOrCreateVisitor } from '@/lib/session/session';
import { checkSameOrigin } from '@/lib/security/same-origin';
import { allow } from '@/lib/ratelimit';
import { bumpShareCount, ensureLoaded } from '@/lib/live/store';

export const dynamic = 'force-dynamic';

interface Params { params: Promise<{ id: string }> }

export async function POST(req: Request, ctx: Params) {
  const origin = checkSameOrigin(req);
  if (!origin.allow) return NextResponse.json({ error: 'forbidden_origin' }, { status: 403 });
  await ensureLoaded();
  const me = await getOrCreateVisitor();
  const { id } = await ctx.params;
  if (!allow(`live_share:${me.id}`, 60, 60_000)) return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  await bumpShareCount(id);
  return NextResponse.json({ ok: true });
}
