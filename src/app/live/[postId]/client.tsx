'use client';

/**
 * Deep-link client — wraps a single PostCard with the same comment /
 * more / tip-disclosure UX as the feed. Separate from FeedViewer so we
 * don't fetch a page of posts just to show one.
 */
import { useState } from 'react';
import type { FeedPostView } from '@/lib/live/types';
import { PostCard } from '@/components/live/PostCard';
import { CommentsDrawer } from '@/components/live/CommentsDrawer';
import { MoreMenu } from '@/components/live/MoreMenu';

interface Props {
  initial: FeedPostView;
  isClaimed: boolean;
  viewerUserId: string | null;
}

export function DeepLinkClient({ initial, isClaimed, viewerUserId }: Props) {
  const [item, setItem] = useState(initial);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [tipNotice, setTipNotice] = useState<{ message: string; remaining: string[] } | null>(null);

  function patch(p: Partial<FeedPostView['viewerState']>) {
    setItem((prev) => ({ ...prev, viewerState: { ...prev.viewerState, ...p } }));
  }

  return (
    <>
      <PostCard
        item={item}
        active={true}
        isClaimed={isClaimed}
        onCommentClick={() => setCommentsOpen(true)}
        onMoreClick={() => setMoreOpen(true)}
        onTipDisclosure={setTipNotice}
      />

      {commentsOpen && (
        <CommentsDrawer
          postId={item.post.id}
          creatorUserId={item.creator.userId}
          isClaimed={isClaimed}
          viewerUserId={viewerUserId}
          open
          onClose={() => setCommentsOpen(false)}
          onCountChange={(delta) => setItem((p) => ({ ...p, post: { ...p.post, commentCount: Math.max(0, p.post.commentCount + delta) } }))}
        />
      )}

      {moreOpen && (
        <MoreMenu
          item={item}
          isClaimed={isClaimed}
          open
          onClose={() => setMoreOpen(false)}
          onChange={patch}
        />
      )}

      {tipNotice && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center sm:justify-center" role="dialog">
          <button type="button" aria-label="Dismiss" onClick={() => setTipNotice(null)} className="absolute inset-0 bg-black/50" />
          <div className="relative z-10 w-full rounded-t-2xl bg-white p-5 text-gray-900 shadow-2xl sm:max-w-md sm:rounded-2xl">
            <h3 className="text-base font-semibold">Tipping isn&apos;t available yet</h3>
            <p className="mt-2 text-sm text-gray-700">{tipNotice.message}</p>
            <div className="mt-4 flex justify-end">
              <button type="button" onClick={() => setTipNotice(null)} className="rounded-full bg-gray-900 px-4 py-2 text-sm font-semibold text-white">Got it</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
