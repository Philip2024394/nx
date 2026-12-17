import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getOrCreateVisitor } from '@/lib/session/session';
import { claimGuest } from '@/lib/data/store';

const Body = z.object({
  displayName: z.string().min(1).max(80),
  slug: z.string().regex(/^[a-z0-9][a-z0-9-]{1,30}$/, 'slug_invalid'),
  country: z.string().length(2).optional(),
  about: z.string().max(500).optional(),
});

/**
 * POST /api/claim — convert a guest identity into a claimed one.
 * Preserves the user id (and therefore all conversations) and records the
 * original NG- id as guestLineageNexId.
 *
 * SECURITY: only the caller's own guest session can be claimed. A guest
 * cannot claim someone else's identity.
 */
export async function POST(req: Request) {
  const visitor = await getOrCreateVisitor();
  if (visitor.state !== 'guest') return NextResponse.json({ error: 'already_claimed' }, { status: 400 });

  let json: unknown;
  try { json = await req.json(); } catch { return NextResponse.json({ error: 'invalid_json' }, { status: 400 }); }
  const parsed = Body.safeParse(json);
  if (!parsed.success) return NextResponse.json({ error: 'invalid_body', issues: parsed.error.flatten() }, { status: 400 });

  try {
    const claimed = await claimGuest(visitor.id, {
      displayName: parsed.data.displayName,
      slug: parsed.data.slug,
      country: parsed.data.country ?? null,
      about: parsed.data.about ?? null,
    });
    if (!claimed) return NextResponse.json({ error: 'cannot_claim' }, { status: 400 });
    return NextResponse.json({ user: claimed });
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'claim_failed';
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
