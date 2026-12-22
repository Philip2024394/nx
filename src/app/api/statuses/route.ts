import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getOrCreateVisitor } from '@/lib/session/session';
import {
  createStatus,
  getStatusViewsForViewer,
  getSubscription,
  getUser,
  listContacts,
  listOwnStatuses,
  listPublishedStatuses,
} from '@/lib/data/store';
import { allow } from '@/lib/ratelimit';
import { classifyAccount } from '@/lib/policy/account-class';
import { authorizeWrite } from '@/lib/policy/storage-boundary';
import { checkSameOrigin } from '@/lib/security/same-origin';
import { statusAccess } from '@/lib/policy/status-access';
import { canContribute } from '@/lib/policy/status-contribute';
import { validateCreateMedia } from '@/lib/status/media-validation';
import type { Status } from '@/lib/types';
import { isStatusEnabled } from '@/lib/account/preferences';

// -----------------------------------------------------------------------------
// Request schema for POST /api/statuses.
//
// This is deliberately strict:
// - audience + audienceUserIds is a correlated pair: when audience is
//   'selected' the list must be non-empty; otherwise the list must be
//   empty. The server enforces the correlation after Zod parses the
//   shape.
// - overlays are capped at 20 per status to bound server work and
//   payload size; 20 covers realistic authoring usage.
// - media.kind=='text' requires `src===null`; media.kind!=='text'
//   requires `src` to be a non-empty string. Enforced after parsing.
// - `href` on overlays passes through the social/media allowlist on a
//   later batch (D10 — not yet). For Batch 1 we accept any https URL
//   and reject non-https to avoid mixed-content issues.
// -----------------------------------------------------------------------------

const MAX_CAPTION_CHARS = 2200;
const MAX_OVERLAY_TEXT_CHARS = 140;
const MAX_OVERLAYS = 20;
const MAX_SELECTED_AUDIENCE = 256;
const MAX_CONTRIBUTION_ALLOWLIST = 256;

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

const CreateBody = z.object({
  audience: z.enum(['private', 'contacts', 'selected']),
  audienceUserIds: z.array(z.string().min(1)).max(MAX_SELECTED_AUDIENCE),
  media: MediaSchema,
  caption: z.string().max(MAX_CAPTION_CHARS).nullable(),
  overlays: z.array(OverlaySchema).max(MAX_OVERLAYS),
  link: z.string().url().startsWith('https://').nullable(),
  contributionPolicy: z.enum(['nobody', 'contacts', 'selected']),
  contributionAllowlist: z
    .array(z.string().min(1))
    .max(MAX_CONTRIBUTION_ALLOWLIST),
});

/**
 * POST /api/statuses
 * Create and publish a new status owned by the current user.
 * Server enforces: CSRF, rate-limit, storage-boundary, audience shape,
 * media shape, overlay caps.
 */
export async function POST(req: Request) {
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json(
      { error: 'forbidden_origin', reason: origin.reason },
      { status: 403 },
    );
  }

  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return bad('invalid_json');
  }
  const parsed = CreateBody.safeParse(json);
  if (!parsed.success) return bad('invalid_body');
  const body = parsed.data;

  // Correlated validation the schema cannot express cleanly.
  if (body.audience === 'selected' && body.audienceUserIds.length === 0) {
    return bad('audience_selected_requires_users');
  }
  if (body.audience !== 'selected' && body.audienceUserIds.length !== 0) {
    return bad('audience_user_ids_only_for_selected');
  }
  if (body.contributionPolicy === 'selected' && body.contributionAllowlist.length === 0) {
    return bad('contribution_selected_requires_users');
  }
  if (body.contributionPolicy !== 'selected' && body.contributionAllowlist.length !== 0) {
    return bad('contribution_allowlist_only_for_selected');
  }
  if (body.media.kind === 'text' && body.media.src !== null) {
    return bad('text_status_must_not_have_src');
  }
  if (body.media.kind !== 'text' && (body.media.src === null || body.media.src.length === 0)) {
    return bad('media_src_required');
  }

  // Server-authoritative media validation (owner directive 2026-12-20
  // §9). For image statuses this decodes the data URL, checks magic
  // bytes against the declared MIME, enforces MAX_IMAGE_BYTES, and
  // reads real width/height out of the image header. The returned
  // `media` object is what we persist — any client-asserted dimensions
  // or MIME are overwritten with observed values. Video is hard-
  // rejected here until Batch 8 storage approval lands.
  const mediaCheck = validateCreateMedia(body.media);
  if (!mediaCheck.ok) {
    return bad(mediaCheck.code);
  }
  const verifiedMedia = mediaCheck.media;

  const visitor = await getOrCreateVisitor();

  // Status OFF — the author has disabled new status publishing on their
  // account. Reject BEFORE rate-limit and storage-boundary accounting
  // so the rejection is cheap and does not consume a slot. Existing
  // unexpired statuses are hidden by the GET filter but not deleted.
  const author = await getUser(visitor.id);
  if (author && !isStatusEnabled(author)) {
    return bad('status_disabled', 403);
  }

  // -----------------------------------------------------------------
  // Selected-audience recipient eligibility (owner directive
  // 2026-12-20, Batch 1 referral resolution). The server must verify
  // that every recipient in a selected-audience Status is an
  // accepted contact of the author. Without this check a hand-crafted
  // POST could expose a Status to a non-contact by listing any NEX
  // user id. The check runs AFTER the visitor is known and BEFORE any
  // storage-boundary or rate-limit accounting, so an invalid recipient
  // never consumes a rate-limit slot. Private / contacts audiences
  // skip the check (the schema correlation above already forces
  // `audienceUserIds` to be empty for those).
  // -----------------------------------------------------------------
  if (body.audience === 'selected') {
    const acceptedContacts = await listContacts(visitor.id);
    const eligible = new Set(acceptedContacts.map((c) => c.user.id));
    // Self cannot appear in their own audience — guards against
    // nonsense payloads that would otherwise satisfy the next check
    // only because the author happens to appear in some external
    // identity list.
    if (body.audienceUserIds.includes(visitor.id)) {
      return bad('audience_recipient_is_self');
    }
    const ineligible = body.audienceUserIds.find((uid) => !eligible.has(uid));
    if (ineligible !== undefined) {
      return bad('audience_recipient_not_a_contact');
    }
  }

  // Rate limit: 10 status creations per hour per user. Spec-recommended cap
  // halved from 20 because status creations carry media and are heavier
  // than messages.
  if (!allow(`status-create:${visitor.id}`, 10, 60 * 60_000)) {
    return bad('rate_limited', 429);
  }

  // Storage-boundary: a published status is personal content. Mode is
  // `transitional` for the same reason messaging is — IndexedDB device
  // layer is a separate workstream. When media migrates to Supabase
  // Storage (Batch 8), the destination flips to cloud_business and this
  // call will gate on `paid_shop` account class if required by doctrine.
  const user = await getUser(visitor.id);
  if (!user) return bad('user_not_found', 404);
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

  const row = await createStatus({
    ownerUserId: visitor.id,
    contributorUserId: null,
    parentStatusId: null,
    audience: body.audience,
    audienceUserIds: body.audienceUserIds,
    media: verifiedMedia,
    caption: body.caption,
    overlays: body.overlays,
    link: body.link,
    contributionPolicy: body.contributionPolicy,
    contributionAllowlist: body.contributionAllowlist,
  });

  return NextResponse.json({ status: row });
}

/**
 * GET /api/statuses
 * Status feed for the current user. Returns every published status the
 * caller is permitted to view, grouped by owner. Owner's own statuses
 * are always included (even private).
 *
 * Response shape:
 *   { groups: [{ owner: NexUser, statuses: Status[], unread: boolean }] }
 *
 * "Unread" is computed per-group: true if the group contains at least
 * one status the viewer has no StatusView row for. Computed against
 * `s.statusViews` so a single PATCH isn't required to mark-as-read.
 */
export async function GET(_req: Request) {
  const visitor = await getOrCreateVisitor();

  // Rate limit — feed polling is routine so cap is generous: 120/min.
  if (!allow(`status-feed:${visitor.id}`, 120, 60_000)) {
    return bad('rate_limited', 429);
  }

  const allStatuses = await listPublishedStatuses();

  // Resolve contact set for the viewer once (not per-status).
  const contacts = await listContacts(visitor.id);
  const contactIds = new Set(contacts.map((c) => c.user.id));

  // Group by owner. For each, run audience gate.
  const byOwner = new Map<string, Status[]>();
  for (const st of allStatuses) {
    const actorIsContactOfOwner = contactIds.has(st.ownerUserId);
    const d = statusAccess({
      actorUserId: visitor.id,
      actorIsContactOfOwner,
      status: st,
    });
    if (!d.allow) continue;
    const arr = byOwner.get(st.ownerUserId) ?? [];
    arr.push(st);
    byOwner.set(st.ownerUserId, arr);
  }

  // Ensure the viewer's own row surfaces even if they have no published
  // statuses — the UI will render the "Add your Status" affordance from
  // the own-user entry. Own-row group ALSO carries the contributions
  // others have attached to the viewer's own Statuses — the owner must
  // see those to manage / remove them (directive 2026-12-20 §2
  // "The owner can remove contributed items").
  const ownStatuses = await listOwnStatuses(visitor.id);
  const ownIds = new Set(ownStatuses.map((s) => s.id));
  const contribsAttachedToSelf = allStatuses.filter(
    (s) =>
      s.contributorUserId !== null &&
      s.parentStatusId !== null &&
      ownIds.has(s.parentStatusId) &&
      s.lifecycle === 'published',
  );
  if (ownStatuses.length > 0 || contribsAttachedToSelf.length > 0) {
    byOwner.set(visitor.id, [
      ...ownStatuses.filter((s) => s.lifecycle === 'published'),
      ...contribsAttachedToSelf,
    ]);
  } else if (!byOwner.has(visitor.id)) {
    byOwner.set(visitor.id, []);
  }

  // Resolve owner users for the response, unread flag per group.
  const viewerRows = await getStatusViewsForViewer(visitor.id);
  const seenByViewer = new Set(viewerRows.map((v) => v.statusId));

  // Per-status contribution metadata for the viewer. Computed once per
  // row because `canContribute` is a pure predicate — no cross-group
  // state. We also resolve the contributor summary for every
  // contribution row so the viewer can clearly attribute the item
  // (directive 2026-12-20 §2 "Clearly identify the contributor on
  // every contributed item").
  type ContributorSummary = {
    id: string;
    nexId: string;
    displayName: string;
    profileImage: string | null;
  };

  const groups: Array<{
    owner: { id: string; nexId: string; displayName: string; profileImage: string | null };
    statuses: Status[];
    unread: boolean;
    isSelf: boolean;
    canContributeByStatusId: Record<string, boolean>;
    contributorByStatusId: Record<string, ContributorSummary | null>;
  }> = [];
  for (const [ownerUserId, statuses] of byOwner) {
    const u = await getUser(ownerUserId);
    if (!u) continue;
    const isSelf = ownerUserId === visitor.id;
    // Status OFF — hide this user's statuses from everyone except the
    // owner themselves. Records are preserved; the owner continues to
    // see their own hidden statuses (so they can turn Status back ON
    // and restore visibility).
    if (!isSelf && !isStatusEnabled(u)) continue;
    const unread = !isSelf && statuses.some((s) => !seenByViewer.has(s.id));
    const actorIsContactOfOwner = contactIds.has(ownerUserId);

    const canContributeByStatusId: Record<string, boolean> = {};
    const contributorByStatusId: Record<string, ContributorSummary | null> = {};
    for (const st of statuses) {
      // The actor cannot contribute to their own row; and only own-row
      // (top-level) Statuses accept contributions. The canContribute
      // predicate encodes both rules — we just surface its verdict.
      const dc = canContribute({
        actorUserId: visitor.id,
        actorIsContactOfOwner,
        parent: st,
      });
      canContributeByStatusId[st.id] = dc.allow;

      if (st.contributorUserId !== null) {
        const c = await getUser(st.contributorUserId);
        contributorByStatusId[st.id] = c
          ? {
              id: c.id,
              nexId: c.nexId,
              displayName: c.displayName,
              profileImage: c.profileImage,
            }
          : null;
      } else {
        contributorByStatusId[st.id] = null;
      }
    }

    groups.push({
      owner: {
        id: u.id,
        nexId: u.nexId,
        displayName: u.displayName,
        profileImage: u.profileImage,
      },
      statuses,
      unread,
      isSelf,
      canContributeByStatusId,
      contributorByStatusId,
    });
  }

  // Sort: self first (directive 2.A), then groups with unread, then by
  // most-recent status in the group.
  groups.sort((a, b) => {
    if (a.isSelf !== b.isSelf) return a.isSelf ? -1 : 1;
    if (a.unread !== b.unread) return a.unread ? -1 : 1;
    const aMax = a.statuses[0]?.createdAt ?? '';
    const bMax = b.statuses[0]?.createdAt ?? '';
    return bMax.localeCompare(aMax);
  });

  return NextResponse.json({ groups });
}

function bad(code: string, status = 400) {
  return NextResponse.json({ error: code }, { status });
}
