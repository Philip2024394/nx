import { NextResponse } from 'next/server';
import { getOrCreateVisitor } from '@/lib/session/session';
import { allow } from '@/lib/ratelimit';
import { checkSameOrigin } from '@/lib/security/same-origin';
import {
  deleteLink,
  ensureLoaded,
  updateLink,
} from '@/lib/link-page/store';
import {
  validateLinkCategory,
  validateLinkStyle,
  validateLinkTitle,
  validateLinkUrl,
} from '@/lib/link-page/validation';

export const dynamic = 'force-dynamic';

export async function PATCH(req: Request, ctx: { params: Promise<{ linkId: string }> }) {
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json({ error: 'forbidden_origin', reason: origin.reason }, { status: 403 });
  }
  await ensureLoaded();
  const me = await getOrCreateVisitor();
  if (me.state !== 'claimed') {
    return NextResponse.json({ error: 'not_claimed' }, { status: 401 });
  }
  if (!allow(`link_page_link_patch:${me.id}`, 60, 60_000)) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  }
  const { linkId } = await ctx.params;

  let json: unknown;
  try { json = await req.json(); } catch { return NextResponse.json({ error: 'invalid_json' }, { status: 400 }); }
  const body = (json ?? {}) as Record<string, unknown>;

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
  if ('enabled' in body) {
    if (typeof body.enabled !== 'boolean') {
      return NextResponse.json({ error: 'enabled_invalid' }, { status: 400 });
    }
    patch.enabled = body.enabled;
  }

  const updated = updateLink(me.id, linkId, patch);
  if (!updated) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  return NextResponse.json({ ok: true, link: updated });
}

export async function DELETE(req: Request, ctx: { params: Promise<{ linkId: string }> }) {
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json({ error: 'forbidden_origin', reason: origin.reason }, { status: 403 });
  }
  await ensureLoaded();
  const me = await getOrCreateVisitor();
  if (me.state !== 'claimed') {
    return NextResponse.json({ error: 'not_claimed' }, { status: 401 });
  }
  if (!allow(`link_page_link_delete:${me.id}`, 30, 60_000)) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  }
  const { linkId } = await ctx.params;
  const ok = deleteLink(me.id, linkId);
  if (!ok) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  return NextResponse.json({ ok: true });
}
