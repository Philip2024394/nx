/**
 * Identity-preview lookup for the Connect-with-NEX-user flow.
 *
 *   GET /api/contacts/lookup?nexId=NX-123456
 *     → { user: { nexId, displayName, state, country, profileImage, slug } }
 *     200 on hit, 400 invalid format, 404 unknown, 403 if the caller is
 *     trying to look up themselves (so the UI can show a friendly error
 *     instead of letting the user "send a request to yourself").
 *
 * Returns a minimal public-safe projection — only what the confirm card
 * needs to render ("Send connection request to <name> (<nexId>, <country>)?").
 * No about/location/socials/phone are surfaced here.
 */
import { NextResponse } from 'next/server';
import { getOrCreateVisitor } from '@/lib/session/session';
import { findUserByNexId } from '@/lib/data/store';
import { allow } from '@/lib/ratelimit';

const NEX_ID_RX = /^(NX|NG)-\d{6}$/;

export async function GET(req: Request) {
  const me = await getOrCreateVisitor();
  if (!allow(`contacts-lookup:${me.id}`, 60, 60_000)) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  }

  const url = new URL(req.url);
  const raw = url.searchParams.get('nexId')?.trim().toUpperCase() ?? '';
  if (!raw) return NextResponse.json({ error: 'missing_nex_id' }, { status: 400 });
  if (!NEX_ID_RX.test(raw)) return NextResponse.json({ error: 'invalid_nex_id' }, { status: 400 });

  const user = await findUserByNexId(raw);
  if (!user) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  if (user.id === me.id) return NextResponse.json({ error: 'self' }, { status: 403 });

  return NextResponse.json({
    user: {
      userId: user.id,
      nexId: user.nexId,
      slug: user.slug,
      displayName: user.displayName,
      state: user.state,
      country: user.country,
      profileImage: user.profileImage,
    },
  });
}
