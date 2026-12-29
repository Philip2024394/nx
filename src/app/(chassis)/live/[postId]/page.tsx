/**
 * /live/[postId] — deep link to a single Live post.
 *
 * Renders a chassis identical to the main feed with the specific post
 * as the entry point. Public audience only (and owner-view for the
 * creator); other audiences 404 to avoid leaking private content via
 * URL enumeration.
 */
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import Link from 'next/link';
import { getVisitorOrNull } from '@/lib/session/session';
import { ensureLoaded, getPost, hasLiked, hasSave, isFollowing, hasBlock } from '@/lib/live/store';
import { getUser } from '@/lib/data/store';
import type { FeedPostView } from '@/lib/live/types';
import { DeepLinkClient } from './client';
import { isDemoEnabled } from '@/lib/live/demo/enabled';
import { getDemoCreator } from '@/lib/live/demo/registry';
import { seedDemoPostsOnce } from '@/lib/live/demo/seed';

export const dynamic = 'force-dynamic';

interface Params { params: Promise<{ postId: string }> }

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { postId } = await params;
  await ensureLoaded();
  if (isDemoEnabled()) await seedDemoPostsOnce();
  const post = await getPost(postId);
  if (!post) return { title: 'NEX Live' };
  const realCreator = await getUser(post.creatorUserId);
  const demoCreator = !realCreator && isDemoEnabled() ? getDemoCreator(post.creatorUserId) : null;
  const creator = realCreator ?? demoCreator;
  return {
    title: creator ? `${creator.displayName} on NEX Live` : 'NEX Live',
    description: post.caption ?? 'A NEX Live post.',
  };
}

export default async function LivePostPage({ params }: Params) {
  const { postId } = await params;
  await ensureLoaded();
  if (isDemoEnabled()) await seedDemoPostsOnce();
  const post = await getPost(postId);
  if (!post || post.lifecycle !== 'published') return notFound();
  const viewer = await getVisitorOrNull();
  const isOwner = viewer?.id === post.creatorUserId;
  if (post.audience !== 'public' && !isOwner) return notFound();
  const realCreator = await getUser(post.creatorUserId);
  const demoCreator = !realCreator && isDemoEnabled() ? getDemoCreator(post.creatorUserId) : null;
  const creator = realCreator ?? demoCreator;
  if (!creator) return notFound();

  const viewerId = viewer?.id ?? null;
  const liked = viewerId ? await hasLiked(post.id, viewerId) : false;
  const saved = viewerId ? await hasSave(viewerId, post.id) : false;
  const following = viewerId ? await isFollowing(viewerId, creator.id) : false;
  const blockedByMe = viewerId ? await hasBlock(viewerId, creator.id) : false;

  const item: FeedPostView = {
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
      liked, saved, following, blockedByMe,
      reportedByMe: false,
      notInterested: false,
      pendingConnect: false,
    },
  };

  return (
    <div className="fixed inset-0 bg-black text-white">
      <header className="absolute top-0 left-0 right-0 z-20 flex items-center justify-between bg-gradient-to-b from-black/60 to-transparent px-4 py-3">
        <Link href="/live" prefetch={false} className="text-sm text-white/90 hover:text-white">
          ← Back to feed
        </Link>
        <Link href="/live" prefetch={false} className="text-sm font-semibold">NEX Live</Link>
      </header>
      <DeepLinkClient initial={item} isClaimed={viewer?.state === 'claimed'} viewerUserId={viewerId} />
    </div>
  );
}
