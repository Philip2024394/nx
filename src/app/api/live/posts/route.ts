/**
 * POST /api/live/posts
 *   Create a Live post. Draft by default; pass `publish: true` to go
 *   straight to the public feed when audience permits.
 *
 * GET /api/live/posts?creator=<userId|slug>
 *   List a creator's posts (public endpoint; hidden audiences filtered).
 */
import { NextResponse } from 'next/server';
import { getOrCreateVisitor, getVisitorOrNull } from '@/lib/session/session';
import { allow } from '@/lib/ratelimit';
import { checkSameOrigin } from '@/lib/security/same-origin';
import { internalId } from '@/lib/ids';
import { createPost, ensureLoaded, listPostsByCreator, publishPost } from '@/lib/live/store';
import { createPostSchema, validateMediaShape } from '@/lib/live/validation';
import { getUser, getUserBySlug } from '@/lib/data/store';
import type { FeedPost } from '@/lib/live/types';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json({ error: 'forbidden_origin', reason: origin.reason }, { status: 403 });
  }
  await ensureLoaded();
  const me = await getOrCreateVisitor();
  if (me.state !== 'claimed') {
    return NextResponse.json({ error: 'not_claimed' }, { status: 401 });
  }
  if (!allow(`live_post_create:${me.id}`, 10, 60_000)) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  }

  let json: unknown;
  try { json = await req.json(); } catch { return NextResponse.json({ error: 'invalid_json' }, { status: 400 }); }
  const body = (json ?? {}) as Record<string, unknown>;
  const publishNow = body.publish === true;

  const parsed = createPostSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid_payload', details: parsed.error.flatten() }, { status: 400 });
  }
  const shape = validateMediaShape(parsed.data);
  if (!shape.ok) {
    return NextResponse.json({ error: shape.reason }, { status: 400 });
  }

  // Music licensing hard gate — owner-sealed. Until the catalogue is
  // marked licensed, refuse to attach a track. The schema allows the
  // shape so the UI can be wired, but the API refuses the write.
  if (parsed.data.music !== null) {
    return NextResponse.json(
      { error: 'music_licensing_gate', message: 'Music overlays are not yet enabled while licensing is being resolved.' },
      { status: 409 },
    );
  }

  const now = new Date().toISOString();
  const id = internalId();
  const lifecycle: FeedPost['lifecycle'] = publishNow ? 'published' : 'draft';
  const post = await createPost({
    id,
    creatorUserId: me.id,
    kind: parsed.data.kind,
    caption: parsed.data.caption,
    media: {
      kind: parsed.data.kind,
      src: parsed.data.media.src,
      mimeType: parsed.data.media.mimeType,
      width: parsed.data.media.width,
      height: parsed.data.media.height,
      durationMs: parsed.data.media.durationMs,
      posterSrc: parsed.data.media.posterSrc,
      backgroundColor: parsed.data.media.backgroundColor,
    },
    music: null,
    audience: parsed.data.audience,
    audienceUserIds: parsed.data.audienceUserIds,
    lifecycle,
    createdAt: now,
    publishedAt: publishNow ? now : null,
    removedAt: null,
  });

  return NextResponse.json({ ok: true, post }, { status: 201 });
}

export async function GET(req: Request) {
  await ensureLoaded();
  const url = new URL(req.url);
  const query = url.searchParams.get('creator');
  if (!query) {
    return NextResponse.json({ error: 'creator_required' }, { status: 400 });
  }
  // Primary path: resolve `query` via the identity/claim store (slug or
  // NX-id → claimed NexUser). This is required for real creators whose
  // userId we don't want to leak as a path parameter.
  const identityCreator =
    query.startsWith('NX-') || query.length === 64 || query.length === 32
      ? (await getUser(query)) ?? (await getUserBySlug(query))
      : await getUserBySlug(query);

  // Fallback path: when the query does NOT resolve to a claimed identity
  // but the Live store HAS published posts under that id, serve those.
  // This is what lets the feed's Creator Post Explorer work for demo
  // creators (whose posts are seeded in the Live store without an
  // identity-claim record) and for any pre-claim authored content.
  // Audience filtering below still enforces per-post visibility.
  let resolvedUserId: string | null = null;
  if (identityCreator && identityCreator.state === 'claimed') {
    resolvedUserId = identityCreator.id;
  } else {
    const probe = await listPostsByCreator(query, { onlyPublished: true });
    if (probe.length > 0) {
      resolvedUserId = query;
    }
  }

  if (!resolvedUserId) {
    return NextResponse.json({ error: 'creator_not_found' }, { status: 404 });
  }

  const viewer = await getVisitorOrNull();
  const posts = await listPostsByCreator(resolvedUserId, { onlyPublished: true });
  const isOwner = viewer?.id === resolvedUserId;
  // Filter audience visibility.
  const visible = posts.filter((p) => {
    if (isOwner) return true;
    if (p.audience === 'public') return true;
    if (p.audience === 'private') return false;
    if (p.audience === 'selected') return viewer ? p.audienceUserIds.includes(viewer.id) : false;
    if (p.audience === 'contacts') {
      // Contact-audience visibility is deferred to the contact-graph check
      // the caller should perform; for this list endpoint we hide them to
      // avoid leaking private content via a creator-listing bypass.
      return false;
    }
    return false;
  });
  return NextResponse.json({ ok: true, posts: visible });
}
