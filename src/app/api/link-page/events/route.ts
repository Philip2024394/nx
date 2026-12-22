/**
 * POST /api/link-page/events — record a pageview or click.
 *
 * Open to any signed-in visitor (claimed OR guest cookie). The event
 * target (pageId) is resolved from the published-slug lookup server-
 * side so a hostile caller can't log events against a different page.
 */
import { NextResponse } from 'next/server';
import { getOrCreateVisitor } from '@/lib/session/session';
import { allow } from '@/lib/ratelimit';
import { checkSameOrigin } from '@/lib/security/same-origin';
import {
  ensureLoaded,
  getPublishedLinkPageBySlug,
  recordLinkPageEvent,
} from '@/lib/link-page/store';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json({ error: 'forbidden_origin', reason: origin.reason }, { status: 403 });
  }
  await ensureLoaded();
  const me = await getOrCreateVisitor();
  // Rate-limit per viewer id. 60 events/minute is enough for a noisy
  // page without letting a bot scribble indefinitely.
  if (!allow(`link_page_event:${me.id}`, 60, 60_000)) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  }

  let json: unknown;
  try { json = await req.json(); } catch { return NextResponse.json({ error: 'invalid_json' }, { status: 400 }); }
  const body = (json ?? {}) as Record<string, unknown>;

  const slug = typeof body.slug === 'string' ? body.slug : '';
  const kindRaw = body.kind;
  const linkIdRaw = body.linkId;

  if (!slug) return NextResponse.json({ error: 'slug_required' }, { status: 400 });
  if (kindRaw !== 'pageview' && kindRaw !== 'click') {
    return NextResponse.json({ error: 'kind_invalid' }, { status: 400 });
  }
  const linkId = kindRaw === 'click'
    ? (typeof linkIdRaw === 'string' && linkIdRaw.length > 0 ? linkIdRaw : null)
    : null;
  if (kindRaw === 'click' && !linkId) {
    return NextResponse.json({ error: 'link_id_required' }, { status: 400 });
  }

  const page = getPublishedLinkPageBySlug(slug);
  if (!page) return NextResponse.json({ error: 'not_found' }, { status: 404 });

  const event = recordLinkPageEvent({
    pageId: page.id,
    ownerUserId: page.ownerUserId,
    kind: kindRaw,
    linkId,
    viewerUserId: me.id,
  });
  if (!event) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  return NextResponse.json({ ok: true, eventId: event.id });
}
