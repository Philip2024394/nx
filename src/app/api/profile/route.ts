/**
 * PATCH /api/profile — update the editable fields on a CLAIMED user.
 *
 * Deliberately narrow in scope: this endpoint can never change the
 * caller's identity (nexId, slug, state, guest lineage). Handle
 * changes, account recovery, deletion — each has its own dedicated
 * endpoint with its own safeguards.
 *
 * Auth: the session cookie resolves to a user; that user is always the
 * target. There is no `userId` body field — a user can only edit
 * themselves.
 */
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getOrCreateVisitor } from '@/lib/session/session';
import { updateProfile } from '@/lib/data/store';
import { allow } from '@/lib/ratelimit';

const Body = z.object({
  displayName: z.string().min(1).max(80).optional(),
  // ISO 3166-1 alpha-2, uppercased. Null explicitly clears the field.
  country: z.union([z.string().length(2), z.null()]).optional(),
  // Phone — stored WITHOUT the dial code (the client strips the prefix
  // before sending). We accept digits, spaces, and separators the user
  // might type, length-capped. Null explicitly clears the field.
  phone: z.union([z.string().max(32).regex(/^[0-9 ()+\-.]*$/), z.null()]).optional(),
  about: z.union([z.string().max(500), z.null()]).optional(),
  // Avatar is one of:
  //   - `preset:<id>` — reference into the built-in preset library
  //   - `data:image/(webp|jpeg|png);base64,…` — user upload, already
  //     resized client-side (we cap at ~200 KB to protect store.json)
  //   - null — explicitly remove the avatar, fall back to initials tile
  // External URLs are intentionally not accepted here: avatar hot-linking
  // leaks the viewer's IP to the host and we have no way to verify the
  // image doesn't change content underneath us.
  profileImage: z.union([
    z.string().max(300_000).regex(/^(preset:[a-z0-9-]{1,40}|data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+)$/),
    z.null(),
  ]).optional(),
});

export async function PATCH(req: Request) {
  const me = await getOrCreateVisitor();
  if (me.state !== 'claimed') {
    // Guests shouldn't reach this endpoint; if they do, be explicit.
    return NextResponse.json({ error: 'not_claimed' }, { status: 400 });
  }
  if (!allow(`profile:${me.id}`, 20, 60_000)) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  }

  let json: unknown;
  try { json = await req.json(); } catch { return NextResponse.json({ error: 'invalid_json' }, { status: 400 }); }
  const parsed = Body.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid_body', issues: parsed.error.flatten() }, { status: 400 });
  }

  const patch = parsed.data;
  const normalisedCountry = patch.country === undefined
    ? undefined
    : patch.country === null ? null : patch.country.toUpperCase();
  // Collapse whitespace and treat empty-string as "clear the field" so
  // the editor can send a blank input without needing an explicit null.
  const normalisedPhone = patch.phone === undefined
    ? undefined
    : patch.phone === null ? null : (patch.phone.trim() === '' ? null : patch.phone.trim());

  const next = await updateProfile(me.id, {
    displayName: patch.displayName,
    country: normalisedCountry,
    phone: normalisedPhone,
    about: patch.about,
    profileImage: patch.profileImage,
  });
  if (!next) return NextResponse.json({ error: 'update_failed' }, { status: 400 });
  return NextResponse.json({ user: next });
}
