/**
 * GET /api/live/feed?tab=for_you|subscribing|creator_hire&limit=&before=
 *
 * Returns one page of FeedPostView rows for the requested tab.
 * - for_you      — public discovery feed, excludes blocked + not-interested.
 * - subscribing  — posts from creators the viewer follows.
 * - creator_hire — only enabled when NEX Hire backs it. Until then
 *                  returns `{ ok: true, items: [], supported: false }` per
 *                  the owner directive 2026-12-23 (header swap replaces
 *                  Matches with Creator Hire; the "do NOT fake Matches"
 *                  rule carries over — do NOT fake Creator Hire either).
 *
 * Viewer identity is server-resolved from the session cookie; `viewerState`
 * is empty for guests. Discovery is open to guests (Principle #1 — public
 * reach beyond existing contacts); interactions require a claimed account.
 */
import { NextResponse } from 'next/server';
import { getVisitorOrNull } from '@/lib/session/session';
import { ensureLoaded, hasLiked, hasSave, isFollowing, hasBlock, listPublicFeed, listSubscribingFeed } from '@/lib/live/store';
import { feedTabSchema } from '@/lib/live/validation';
import { getUser } from '@/lib/data/store';
import type { FeedPost, FeedPostView } from '@/lib/live/types';
import { isDemoEnabled } from '@/lib/live/demo/enabled';
import { getDemoCreator } from '@/lib/live/demo/registry';
import { seedDemoPostsOnce } from '@/lib/live/demo/seed';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  await ensureLoaded();
  if (isDemoEnabled()) {
    await seedDemoPostsOnce();
  }
  const url = new URL(req.url);
  const tabParsed = feedTabSchema.safeParse(url.searchParams.get('tab') ?? 'for_you');
  if (!tabParsed.success) {
    return NextResponse.json({ error: 'invalid_tab' }, { status: 400 });
  }
  const tab = tabParsed.data;
  const limit = Math.min(50, Math.max(1, Number(url.searchParams.get('limit') ?? '20')));
  const before = url.searchParams.get('before') ?? undefined;

  const viewer = await getVisitorOrNull();
  const viewerId = viewer?.id ?? null;

  let posts: FeedPost[] = [];
  let supported = true;
  if (tab === 'for_you') {
    posts = await listPublicFeed(viewerId, { limit, before });
  } else if (tab === 'subscribing') {
    if (!viewerId) return NextResponse.json({ error: 'not_authenticated' }, { status: 401 });
    posts = await listSubscribingFeed(viewerId, { limit, before });
  } else {
    // 'creator_hire' — owner directive 2026-12-23: do NOT fake Creator
    // Hire until a real NEX Hire backend exists (rule inherited from the
    // "do NOT fake Matches" seal). Return empty + supported=false so the
    // UI can dim the tab.
    supported = false;
  }

  const items: FeedPostView[] = [];
  const demoOn = isDemoEnabled();
  for (const post of posts) {
    const realCreator = await getUser(post.creatorUserId);
    const demoCreator = !realCreator && demoOn ? getDemoCreator(post.creatorUserId) : null;
    if (!realCreator && !demoCreator) continue;
    const liked = viewerId ? await hasLiked(post.id, viewerId) : false;
    const saved = viewerId ? await hasSave(viewerId, post.id) : false;
    const following = viewerId ? await isFollowing(viewerId, post.creatorUserId) : false;
    const blockedByMe = viewerId ? await hasBlock(viewerId, post.creatorUserId) : false;
    const creator = realCreator ?? demoCreator!;
    items.push({
      post,
      creator: {
        userId: creator.id,
        displayName: creator.displayName,
        slug: creator.slug,
        nexId: creator.nexId,
        profileImage: creator.profileImage,
        tagline: creator.tagline ?? null,
      },
      viewerState: {
        liked,
        saved,
        following,
        blockedByMe,
        reportedByMe: false, // computed on demand; cheap client-side after first report
        notInterested: false,
        pendingConnect: false, // surfaced via /api/live/connect/incoming
      },
    });
  }

  return NextResponse.json({ ok: true, tab, supported, items });
}
