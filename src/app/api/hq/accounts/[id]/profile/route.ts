/**
 * PATCH /api/hq/accounts/[id]/profile
 *
 * Edit HQ-managed user profile fields: displayName, tagline, occupation,
 * about, country, currencyPref, location (city/region/enabled/coords),
 * socials, wordmark.
 */
import 'server-only';
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { requireHqPermission } from '@/lib/hq/server/require-hq-permission';
import {
  updateHqManagedUser,
  type HqProfilePatch,
} from '@/lib/hq/accounts/store';
import { appendHqAuditEvent, hashRecord } from '@/lib/hq/audit/write';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const ProfilePatchSchema = z
  .object({
    displayName: z.string().min(1).max(80).optional(),
    tagline: z.string().max(120).nullable().optional(),
    occupation: z.string().max(120).nullable().optional(),
    about: z.string().max(4000).nullable().optional(),
    country: z.string().length(2).nullable().optional(),
    currencyPref: z.enum(['GBP', 'USD', 'IDR', 'EUR']).optional(),
    location: z
      .object({
        city: z.string().max(80).optional(),
        region: z.string().max(80).optional(),
        enabled: z.boolean(),
        coords: z
          .object({ lat: z.number().finite(), lng: z.number().finite() })
          .nullable()
          .optional(),
      })
      .nullable()
      .optional(),
    socials: z
      .object({
        instagram: z.string().url().nullable().optional(),
        tiktok: z.string().url().nullable().optional(),
        x: z.string().url().nullable().optional(),
        facebook: z.string().url().nullable().optional(),
        youtube: z.string().url().nullable().optional(),
      })
      .nullable()
      .optional(),
    wordmark: z.string().max(400).nullable().optional(),
  })
  .strict();

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const { id } = await params;
  const gate = await requireHqPermission(req, {
    permission: 'hq:users:profile:edit',
    targetUserId: id,
  });
  if (!gate.ok) return gate.response;
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: 'bad_json' }, { status: 400 });
  }
  const parsed = ProfilePatchSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'validation', issues: parsed.error.issues },
      { status: 400 },
    );
  }
  const before = gate.ctx.target!;
  const updated = await updateHqManagedUser(
    id,
    parsed.data as HqProfilePatch,
    gate.ctx.user.id,
  );
  if (!updated) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }
  await appendHqAuditEvent({
    req,
    actorNexId: gate.ctx.user.id,
    actorRole: gate.ctx.role,
    action: 'account.profile.updated_by_hq',
    target: { table: 'users', id },
    beforeHash: hashRecord({
      displayName: before.displayName,
      tagline: before.tagline ?? null,
      occupation: before.occupation ?? null,
      about: before.about ?? null,
      country: before.country,
    }),
    afterHash: hashRecord({
      displayName: updated.displayName,
      tagline: updated.tagline ?? null,
      occupation: updated.occupation ?? null,
      about: updated.about ?? null,
      country: updated.country,
    }),
    details: { changed_keys: Object.keys(parsed.data) },
  });
  return NextResponse.json({ ok: true, user: updated });
}
