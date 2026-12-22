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
import { getSubscription, updateProfile } from '@/lib/data/store';
import { allow } from '@/lib/ratelimit';
import { normaliseSocialUrl } from '@/lib/socials';
import { classifyAccount } from '@/lib/policy/account-class';
import { authorizeWrite } from '@/lib/policy/storage-boundary';
import { checkSameOrigin } from '@/lib/security/same-origin';
import { PROFILE_VISIBILITY_VALUES } from '@/lib/types';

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
  // Optional external social links. Each slot is either:
  //   - a full https?://… URL (length-capped; we never dereference it)
  //   - '' or null → clear that slot
  // We store one coarse network per field; no per-handle parsing, no
  // follower/metadata fetches. The whole object may also be `null` to
  // clear all slots at once.
  socials: z.union([
    z.object({
      instagram: z.union([z.string().max(300), z.null()]).optional(),
      tiktok:    z.union([z.string().max(300), z.null()]).optional(),
      x:         z.union([z.string().max(300), z.null()]).optional(),
      facebook:  z.union([z.string().max(300), z.null()]).optional(),
      youtube:   z.union([z.string().max(300), z.null()]).optional(),
    }),
    z.null(),
  ]).optional(),
  // Owner-volunteered coarse location. City/region are free text,
  // length-capped. No coordinates, no precise address — the destination
  // explicitly surfaces "shared voluntarily by the account owner". The
  // whole object may be `null` to clear sharing entirely, matching the
  // NexUser.location: null case. `enabled` is the authoritative gate for
  // whether the location is shown to visitors; empty city+region with
  // enabled=true is allowed (owner may enable before typing).
  location: z.union([
    z.object({
      city: z.union([z.string().max(80), z.null()]).optional(),
      region: z.union([z.string().max(80), z.null()]).optional(),
      enabled: z.boolean(),
      // Optional city-centre coords. Latitude bound to [-90, 90] and
      // longitude to [-180, 180]. Added 2026-12-20 so the inline
      // editor can round-trip without wiping a wordmark / map pin
      // already present on the record. Not user-editable through
      // this endpoint yet — passing it through unchanged is enough.
      coords: z.union([
        z.object({
          lat: z.number().min(-90).max(90),
          lng: z.number().min(-180).max(180),
        }),
        z.null(),
      ]).optional(),
    }),
    z.null(),
  ]).optional(),
  // Tier A — editable fields already on NexUser.
  //   currencyPref      display currency used by this user's session.
  //   tagline           one-line profile tagline (null clears).
  //   occupation        short occupation / role line (null clears).
  hideOnline: z.boolean().optional(),
  currencyPref: z.enum(['GBP', 'USD', 'IDR', 'EUR']).optional(),
  tagline: z.union([z.string().max(120), z.null()]).optional(),
  occupation: z.union([z.string().max(120), z.null()]).optional(),
  // Tier B — Account preferences backed by migration 0009 (REVIEW ONLY).
  //   These fields are accepted by the API and persisted in the in-process
  //   store today. The matching Supabase columns land when migration 0009
  //   is applied. Defaults preserve current behaviour (true / 'public').
  shopEnabled: z.boolean().optional(),
  statusEnabled: z.boolean().optional(),
  acceptsEnquiries: z.boolean().optional(),
  profileVisibility: z.enum(PROFILE_VISIBILITY_VALUES).optional(),
});

// URL validation + per-platform host allow-lists live in @/lib/socials
// so they can be tested and reused without pulling the whole Next API
// route graph.

export async function PATCH(req: Request) {
  // CSRF: reject cross-origin PATCH before any state read.
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json({ error: 'forbidden_origin', reason: origin.reason }, { status: 403 });
  }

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

  // ─── Storage-boundary gate ────────────────────────────────────────────
  // profileImage is personal content (the user's face). Only an inline
  // data URL (not a `preset:*` reference) triggers a persisted blob,
  // so only that case needs the gate. Mode is `transitional` because
  // the image lands in store.json today; strict mode will require it
  // to live on the device alongside other personal content.
  const uploadsImageBlob = typeof patch.profileImage === 'string' && patch.profileImage.startsWith('data:');
  if (uploadsImageBlob) {
    const sub = await getSubscription(me.id);
    const accountClass = classifyAccount(sub);
    const decision = authorizeWrite({
      accountClass,
      resource: 'personal_attachment',
      destination: 'local_server_mock',
      mode: 'transitional',
    });
    if (!decision.allow) {
      return NextResponse.json(
        { error: 'storage_boundary', code: decision.code },
        { status: 403 },
      );
    }
  }

  const normalisedCountry = patch.country === undefined
    ? undefined
    : patch.country === null ? null : patch.country.toUpperCase();
  // Collapse whitespace and treat empty-string as "clear the field" so
  // the editor can send a blank input without needing an explicit null.
  const normalisedPhone = patch.phone === undefined
    ? undefined
    : patch.phone === null ? null : (patch.phone.trim() === '' ? null : patch.phone.trim());

  // Socials either arrives as a (possibly partial) object whose values we
  // normalise individually, or as explicit null meaning "clear them all".
  const normalisedSocials = patch.socials === undefined
    ? undefined
    : patch.socials === null
      ? null
      : {
          instagram: normaliseSocialUrl('instagram', patch.socials.instagram),
          tiktok:    normaliseSocialUrl('tiktok',    patch.socials.tiktok),
          x:         normaliseSocialUrl('x',         patch.socials.x),
          facebook:  normaliseSocialUrl('facebook',  patch.socials.facebook),
          youtube:   normaliseSocialUrl('youtube',   patch.socials.youtube),
        };

  // Normalise location. Trim city/region strings; treat empty string the
  // same as null so an owner clearing the input does not persist "". A
  // whole `null` means "stop sharing and clear fields" — consistent with
  // how socials: null clears all social slots.
  const normalisedLocation = patch.location === undefined
    ? undefined
    : patch.location === null
      ? null
      : {
          city:
            patch.location.city === undefined
              ? undefined
              : patch.location.city === null
                ? undefined
                : (patch.location.city.trim() === '' ? undefined : patch.location.city.trim()),
          region:
            patch.location.region === undefined
              ? undefined
              : patch.location.region === null
                ? undefined
                : (patch.location.region.trim() === '' ? undefined : patch.location.region.trim()),
          enabled: patch.location.enabled,
          coords:
            patch.location.coords === undefined
              ? undefined
              : patch.location.coords,
        };

  // Normalise optional trimmed strings — treat empty as null so clearing
  // the input persists as "absent" rather than "".
  const normaliseOptionalTrim = (v: string | null | undefined): string | null | undefined => {
    if (v === undefined) return undefined;
    if (v === null) return null;
    const t = v.trim();
    return t === '' ? null : t;
  };

  const next = await updateProfile(me.id, {
    displayName: patch.displayName,
    country: normalisedCountry,
    phone: normalisedPhone,
    about: patch.about,
    profileImage: patch.profileImage,
    socials: normalisedSocials,
    location: normalisedLocation,
    hideOnline: patch.hideOnline,
    currencyPref: patch.currencyPref,
    tagline: normaliseOptionalTrim(patch.tagline),
    occupation: normaliseOptionalTrim(patch.occupation),
    shopEnabled: patch.shopEnabled,
    statusEnabled: patch.statusEnabled,
    acceptsEnquiries: patch.acceptsEnquiries,
    profileVisibility: patch.profileVisibility,
  });
  if (!next) return NextResponse.json({ error: 'update_failed' }, { status: 400 });
  return NextResponse.json({ user: next });
}
