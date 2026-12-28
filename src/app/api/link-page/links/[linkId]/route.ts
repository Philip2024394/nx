/**
 * PATCH  /api/link-page/links/[linkId]  — patch a link.
 * DELETE /api/link-page/links/[linkId]  — delete a link.
 *
 * v5.2: guest-accessible; CAS + audit + daily write-bucket.
 */
import { NextResponse } from 'next/server';
import { getOrCreateVisitorWithSid } from '@/lib/session/session';
import { allow } from '@/lib/ratelimit';
import { checkSameOrigin } from '@/lib/security/same-origin';
import {
  consumeClientSeq,
  deleteLink,
  ensureLoaded,
  getLinkPageByOwner,
  sweepExpiredLinkPageDrafts,
  updateLink,
} from '@/lib/link-page/store';
import {
  validateButtonColor,
  validateLinkCategory,
  validateLinkStyle,
  validateLinkTitle,
  validateLinkUrl,
} from '@/lib/link-page/validation';
import { getSession } from '@/lib/data/store';
import { tryConsumeWriteOp } from '@/lib/session/write-bucket';
import {
  emitLinkPageOperation,
  emitLinkPageRateLimit,
  emitLinkPageStaleWrite,
} from '@/lib/link-page/audit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function PATCH(req: Request, ctx: { params: Promise<{ linkId: string }> }) {
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json({ error: 'forbidden_origin', reason: origin.reason }, { status: 403 });
  }
  await ensureLoaded();
  const { visitor: me, sid } = await getOrCreateVisitorWithSid();
  if (!sid) return NextResponse.json({ error: 'no_session' }, { status: 401 });
  sweepExpiredLinkPageDrafts(me.displayName ?? 'Your NEX page');

  if (!allow(`link_page_link_patch:${me.id}`, 60, 60_000)) {
    void emitLinkPageRateLimit({ sid, ownerUserId: me.id, rateLimitKey: 'patch_link' });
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
  const { linkId } = await ctx.params;

  let json: unknown;
  try { json = await req.json(); } catch { return NextResponse.json({ error: 'invalid_json' }, { status: 400 }); }
  const body = (json ?? {}) as Record<string, unknown>;

  const clientSeqRaw = body.clientSeq;
  const clientSeq = typeof clientSeqRaw === 'number' ? clientSeqRaw : undefined;

  const patch: Parameters<typeof updateLink>[2] = {};

  if ('title' in body) {
    const r = validateLinkTitle(body.title);
    if (!r.ok) return NextResponse.json({ error: r.reason }, { status: 400 });
    patch.title = r.value;
  }
  if ('url' in body) {
    const r = validateLinkUrl(body.url);
    if (!r.ok) return NextResponse.json({ error: r.reason }, { status: 400 });
    patch.url = r.value;
  }
  if ('category' in body) {
    const r = validateLinkCategory(body.category);
    if (!r.ok) return NextResponse.json({ error: r.reason }, { status: 400 });
    patch.category = r.value;
  }
  if ('style' in body) {
    const r = validateLinkStyle(body.style);
    if (!r.ok) return NextResponse.json({ error: r.reason }, { status: 400 });
    patch.style = r.value;
  }
  if ('color' in body) {
    // Per-link solid colour — reuses validateButtonColor (same sealed
    // catalogue, no tier gate per owner directive 2026-12-26).
    const r = validateButtonColor(body.color);
    if (!r.ok) return NextResponse.json({ error: r.reason }, { status: 400 });
    patch.color = r.value;
  }
  if ('enabled' in body) {
    if (typeof body.enabled !== 'boolean') {
      return NextResponse.json({ error: 'enabled_invalid' }, { status: 400 });
    }
    patch.enabled = body.enabled;
  }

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

  const updated = updateLink(me.id, linkId, patch);
  if (!updated) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  void emitLinkPageOperation({ sid, ownerUserId: me.id, kind: 'patch_link', linkId, patch });
  return NextResponse.json({ ok: true, link: updated });
}

export async function DELETE(req: Request, ctx: { params: Promise<{ linkId: string }> }) {
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json({ error: 'forbidden_origin', reason: origin.reason }, { status: 403 });
  }
  await ensureLoaded();
  const { visitor: me, sid } = await getOrCreateVisitorWithSid();
  if (!sid) return NextResponse.json({ error: 'no_session' }, { status: 401 });
  sweepExpiredLinkPageDrafts(me.displayName ?? 'Your NEX page');

  if (!allow(`link_page_link_delete:${me.id}`, 30, 60_000)) {
    void emitLinkPageRateLimit({ sid, ownerUserId: me.id, rateLimitKey: 'delete_link' });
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
  const { linkId } = await ctx.params;

  // DELETE carries no body by convention; clientSeq can arrive on the URL as
  // ?clientSeq=N for CAS. If absent, we advance by 1 (consumeClientSeq default).
  const url = new URL(req.url);
  const seqParam = url.searchParams.get('clientSeq');
  const clientSeq = seqParam !== null && Number.isFinite(Number(seqParam))
    ? Number(seqParam)
    : undefined;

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

  const ok = deleteLink(me.id, linkId);
  if (!ok) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  void emitLinkPageOperation({ sid, ownerUserId: me.id, kind: 'delete_link', linkId });
  return NextResponse.json({ ok: true });
}
