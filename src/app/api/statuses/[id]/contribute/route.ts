import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getOrCreateVisitor } from '@/lib/session/session';
import {
  createStatus,
  findContactInvitationBetween,
  getStatus,
  getSubscription,
  getUser,
} from '@/lib/data/store';
import { allow } from '@/lib/ratelimit';
import { classifyAccount } from '@/lib/policy/account-class';
import { authorizeWrite } from '@/lib/policy/storage-boundary';
import { checkSameOrigin } from '@/lib/security/same-origin';
import { canContribute } from '@/lib/policy/status-contribute';
import { validateCreateMedia } from '@/lib/status/media-validation';

/**
 * POST /api/statuses/:id/contribute
 * Attach a contribution to another user's Status.
 *
 * Owner directive 2026-12-20 (SHARED STATUS CONTRIBUTIONS):
 *
 *  §3 Security — enforcement is server-side and cannot be trusted to the
 *  client. The route resolves parent Status and contributor identity
 *  from session + path, NEVER from the request body. Even if a caller
 *  forges `ownerUserId` or `contributorUserId` in a hand-crafted POST,
 *  those fields are ignored: we use `getStatus(id).ownerUserId` and
 *  `visitor.id` respectively.
 *
 *  §2 Contribution semantics — a contribution is a child Status row
 *  where `contributorUserId = visitor.id` and `parentStatusId = id`.
 *  It INHERITS the parent's audience + expiry. The contributor cannot
 *  set audience / contributionPolicy / contributionAllowlist on the
 *  child (those fields are absent from the request schema, and the
 *  create call hard-codes them).
 *
 *  §4 Integration — this route does NOT publish the contribution to
 *  the contributor's own feed. `ownerUserId` is the parent's owner, so
 *  listOwnStatuses(contributor) will not surface it. (`isSelf` tests
 *  in the feed grouping are owner-only.)
 */

// -----------------------------------------------------------------------------
// Request schema
//
// Narrower than CreateBody in /api/statuses/route.ts: the contributor
// cannot pick audience / audience list / contribution policy. Those
// inherit from the parent. Only media + caption + overlays + link are
// accepted.
// -----------------------------------------------------------------------------

const MAX_CAPTION_CHARS = 2200;
const MAX_OVERLAY_TEXT_CHARS = 140;
const MAX_OVERLAYS = 20;

const MediaSchema = z.object({
  kind: z.enum(['image', 'video', 'text']),
  src: z.string().nullable(),
  mimeType: z.string().nullable(),
  width: z.number().int().positive().nullable(),
  height: z.number().int().positive().nullable(),
  durationMs: z.number().int().nonnegative().nullable(),
  backgroundColor: z.string().nullable(),
});

const OverlaySchema = z.object({
  id: z.string().min(1),
  kind: z.enum(['text', 'sticker', 'image']),
  text: z.string().max(MAX_OVERLAY_TEXT_CHARS).nullable(),
  src: z.string().nullable(),
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
  scale: z.number().positive(),
  rotationDeg: z.number(),
  layer: z.number().int(),
  fontFamily: z.string().max(64).nullable(),
  fontSizePx: z.number().positive().nullable(),
  color: z.string().max(32).nullable(),
  backgroundColor: z.string().max(32).nullable(),
  href: z.string().url().startsWith('https://').nullable(),
});

const ContributeBody = z.object({
  media: MediaSchema,
  caption: z.string().max(MAX_CAPTION_CHARS).nullable(),
  overlays: z.array(OverlaySchema).max(MAX_OVERLAYS),
  link: z.string().url().startsWith('https://').nullable(),
});

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json(
      { error: 'forbidden_origin', reason: origin.reason },
      { status: 403 },
    );
  }
  const { id: parentId } = await params;

  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return bad('invalid_json');
  }
  const parsed = ContributeBody.safeParse(json);
  if (!parsed.success) return bad('invalid_body');
  const body = parsed.data;

  // Shape correlation Zod cannot express — text status cannot carry src,
  // non-text must carry one.
  if (body.media.kind === 'text' && body.media.src !== null) {
    return bad('text_status_must_not_have_src');
  }
  if (
    body.media.kind !== 'text' &&
    (body.media.src === null || body.media.src.length === 0)
  ) {
    return bad('media_src_required');
  }

  // Server-authoritative media check (same validator as /api/statuses).
  const mediaCheck = validateCreateMedia(body.media);
  if (!mediaCheck.ok) {
    return bad(mediaCheck.code);
  }
  const verifiedMedia = mediaCheck.media;

  const visitor = await getOrCreateVisitor();
  const me = await getUser(visitor.id);
  if (!me) return bad('user_not_found', 404);

  // Rate-limit — contributions are heavier than own-posts (identity +
  // attribution bookkeeping), so the hourly cap is intentionally lower.
  if (!allow(`status-contribute:${visitor.id}`, 10, 60 * 60_000)) {
    return bad('rate_limited', 429);
  }

  // Parent must exist, be viewable at the base level, and pass the
  // contribution policy predicate.
  const parent = await getStatus(parentId);
  if (!parent) return bad('not_found', 404);

  const inv = await findContactInvitationBetween(visitor.id, parent.ownerUserId);
  const actorIsContactOfOwner = inv?.status === 'accepted';

  const d = canContribute({
    actorUserId: visitor.id,
    actorIsContactOfOwner,
    parent,
  });
  if (!d.allow) {
    return NextResponse.json(
      { error: 'forbidden', code: d.code },
      { status: 403 },
    );
  }

  // Storage boundary — contributions are personal content attached to
  // someone else's Status. Resource class matches /api/statuses.
  const sub = await getSubscription(visitor.id);
  const decision = authorizeWrite({
    accountClass: classifyAccount(sub),
    resource: verifiedMedia.kind === 'text' ? 'personal_message' : 'personal_attachment',
    destination: 'local_server_mock',
    mode: 'transitional',
  });
  if (!decision.allow) {
    return NextResponse.json(
      { error: 'storage_boundary', code: decision.code },
      { status: 403 },
    );
  }

  // Build the contribution row.
  //  - ownerUserId: parent's owner (never the body's)
  //  - contributorUserId: the authenticated visitor (never the body's)
  //  - parentStatusId: the path param (never the body's)
  //  - audience + audienceUserIds: INHERITED from parent
  //  - contributionPolicy + allowlist: HARD-CODED to 'nobody' / [] so
  //    a contribution is never itself a contribution root
  const row = await createStatus({
    ownerUserId: parent.ownerUserId,
    contributorUserId: visitor.id,
    parentStatusId: parent.id,
    audience: parent.audience,
    audienceUserIds: parent.audienceUserIds,
    media: verifiedMedia,
    caption: body.caption,
    overlays: body.overlays,
    link: body.link,
    contributionPolicy: 'nobody',
    contributionAllowlist: [],
  });

  return NextResponse.json({ status: row });
}

function bad(code: string, status = 400) {
  return NextResponse.json({ error: code }, { status });
}
