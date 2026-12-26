/**
 * GET  /api/link-page        — fetch the caller's Link Page (create on demand).
 * PATCH /api/link-page       — patch header/profile/theme.
 *
 * v5.2 scope changes vs prior:
 *   - `state !== 'claimed'` gate removed. Guests can create and
 *     personalise before claim (Create-First doctrine). Publish /
 *     unpublish still require a claimed identity.
 *   - Monotonic client-sequence CAS: body may carry `clientSeq`;
 *     stale writes return 409 `stale_write` + echo so the client
 *     re-seeds without data loss.
 *   - Partitioned audit emit on success / rate-limit / stale.
 *   - Persistent daily write-op bucket per session (defence in depth
 *     over the process-local `allow()` rate limiter).
 *   - `runtime = 'nodejs'` pinned — these routes depend on `node:fs`
 *     via the data stores and must never run on Edge.
 *
 * Identity is ALWAYS server-resolved from the session cookie. Never
 * accept `ownerUserId` in the request body — a hostile caller could
 * otherwise read or mutate a different owner's page.
 */
import { NextResponse } from 'next/server';
import { getOrCreateVisitorWithSid } from '@/lib/session/session';
import { allow } from '@/lib/ratelimit';
import { checkSameOrigin } from '@/lib/security/same-origin';
import {
  consumeClientSeq,
  ensureLoaded,
  getLinkPageByOwner,
  getOrCreateLinkPage,
  sweepExpiredLinkPageDrafts,
  updateLinkPage,
} from '@/lib/link-page/store';
import {
  validateAvatarOverride,
  validateBackgroundChoice,
  validateDescription,
  validateDisplayName,
  validateFontFamily,
  validateFontScale,
  validateIntro,
  validateLocationLabel,
} from '@/lib/link-page/validation';
import { isBackgroundLibraryEnabled } from '@/lib/link-page/backgrounds/flag';
import { markReplaced } from '@/lib/link-page/backgrounds/uploads/lifecycle';
import { getDefaultUploadLedger } from '@/lib/link-page/backgrounds/uploads/ledger';
import { getThemeDefinition, isThemeAllowed } from '@/lib/link-page/themes';
import { linkPageTierForOwner } from '@/lib/link-page/entitlement';
import { getSession } from '@/lib/data/store';
import { tryConsumeWriteOp } from '@/lib/session/write-bucket';
import {
  emitLinkPageOperation,
  emitLinkPageRateLimit,
  emitLinkPageStaleWrite,
} from '@/lib/link-page/audit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  await ensureLoaded();
  const { visitor: me } = await getOrCreateVisitorWithSid();
  sweepExpiredLinkPageDrafts(me.displayName ?? 'Your NEX page');
  const page = getOrCreateLinkPage({
    ownerUserId: me.id,
    displayName: me.displayName ?? 'Your NEX page',
  });
  return NextResponse.json({ ok: true, page });
}

export async function PATCH(req: Request) {
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json({ error: 'forbidden_origin', reason: origin.reason }, { status: 403 });
  }
  await ensureLoaded();
  const { visitor: me, sid } = await getOrCreateVisitorWithSid();
  if (!sid) return NextResponse.json({ error: 'no_session' }, { status: 401 });
  sweepExpiredLinkPageDrafts(me.displayName ?? 'Your NEX page');

  if (!allow(`link_page_patch:${me.id}`, 30, 60_000)) {
    void emitLinkPageRateLimit({ sid, ownerUserId: me.id, rateLimitKey: 'patch_header' });
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  }
  const session = await getSession(sid);
  if (session) {
    const bucket = tryConsumeWriteOp(session);
    if (!bucket.accepted) {
      void emitLinkPageRateLimit({ sid, ownerUserId: me.id, rateLimitKey: 'daily_write_cap' });
      return NextResponse.json({ error: 'daily_cap_reached', cap: bucket.cap }, { status: 429 });
    }
  }

  let json: unknown;
  try { json = await req.json(); } catch { return NextResponse.json({ error: 'invalid_json' }, { status: 400 }); }
  const body = (json ?? {}) as Record<string, unknown>;

  const clientSeqRaw = body.clientSeq;
  const clientSeq = typeof clientSeqRaw === 'number' ? clientSeqRaw : undefined;

  // Each field is validated independently so a single bad input doesn't
  // reject an otherwise-valid patch.
  const patch: Parameters<typeof updateLinkPage>[1] = {};

  if ('displayName' in body) {
    const r = validateDisplayName(body.displayName);
    if (!r.ok) return NextResponse.json({ error: r.reason }, { status: 400 });
    patch.displayName = r.value;
  }
  if ('intro' in body) {
    const r = validateIntro(body.intro);
    if (!r.ok) return NextResponse.json({ error: r.reason }, { status: 400 });
    patch.intro = r.value;
  }
  if ('description' in body) {
    const r = validateDescription(body.description);
    if (!r.ok) return NextResponse.json({ error: r.reason }, { status: 400 });
    patch.description = r.value;
  }
  if ('locationLabel' in body) {
    const r = validateLocationLabel(body.locationLabel);
    if (!r.ok) return NextResponse.json({ error: r.reason }, { status: 400 });
    patch.locationLabel = r.value;
  }
  if ('avatarOverride' in body) {
    const r = validateAvatarOverride(body.avatarOverride);
    if (!r.ok) return NextResponse.json({ error: r.reason }, { status: 400 });
    patch.avatarOverride = r.value;
  }
  if ('background' in body) {
    if (!isBackgroundLibraryEnabled()) {
      return NextResponse.json({ error: 'background_feature_disabled' }, { status: 403 });
    }
    const r = validateBackgroundChoice(body.background);
    if (!r.ok) return NextResponse.json({ error: r.reason }, { status: 400 });
    patch.background = r.value;
  }
  if ('fontFamily' in body) {
    const r = validateFontFamily(body.fontFamily);
    if (!r.ok) return NextResponse.json({ error: r.reason }, { status: 400 });
    patch.fontFamily = r.value;
  }
  if ('fontScale' in body) {
    const r = validateFontScale(body.fontScale);
    if (!r.ok) return NextResponse.json({ error: r.reason }, { status: 400 });
    patch.fontScale = r.value;
  }
  if ('themeId' in body) {
    if (typeof body.themeId !== 'string') {
      return NextResponse.json({ error: 'theme_invalid' }, { status: 400 });
    }
    const resolvedId = getThemeDefinition(body.themeId).id;
    const tier = linkPageTierForOwner(me.id);
    if (!isThemeAllowed(resolvedId, tier)) {
      return NextResponse.json(
        { error: 'theme_locked', themeId: resolvedId, tier },
        { status: 403 },
      );
    }
    patch.themeId = resolvedId;
  }

  getOrCreateLinkPage({
    ownerUserId: me.id,
    displayName: me.displayName ?? 'Your NEX page',
  });

  const seqResult = consumeClientSeq(me.id, clientSeq);
  if (!seqResult.accepted) {
    const echo = getLinkPageByOwner(me.id);
    void emitLinkPageStaleWrite({
      sid,
      ownerUserId: me.id,
      incomingSeq: clientSeq ?? -1,
      currentSeq: seqResult.current,
    });
    return NextResponse.json(
      { error: 'stale_write', currentSeq: seqResult.current, page: echo },
      { status: 409 },
    );
  }

  // Upload lifecycle: if the previous background was an upload and the
  // owner is swapping to a different ref (or removing it), flip the
  // previous ledger row to 'replaced' so no orphan accumulates.
  if (patch.background !== undefined) {
    const prev = getLinkPageByOwner(me.id);
    const prevBg = prev?.background;
    const nextBg = patch.background;
    if (
      prevBg?.kind === 'upload' && prevBg.ref &&
      (nextBg.kind !== 'upload' || nextBg.ref !== prevBg.ref)
    ) {
      markReplaced(me.id, prevBg.ref, getDefaultUploadLedger());
    }
  }

  const updated = updateLinkPage(me.id, patch);
  if (!updated) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  void emitLinkPageOperation({ sid, ownerUserId: me.id, kind: 'patch_header', patch });
  return NextResponse.json({ ok: true, page: updated });
}
