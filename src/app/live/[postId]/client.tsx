'use client';

/**
 * Deep-link client — wraps a single PostCard with the same comment /
 * more UX as the feed. Separate from FeedViewer so we don't fetch a page
 * of posts just to show one. The right-rail's former Tip button is now
 * a Sponsor button owned by RightRail itself (owner-sealed 2026-12-23),
 * so no tip-disclosure plumbing is required here.
 *
 * Owner-sealed 2026-12-24: the deep-link page is a Live feed page and
 * therefore MUST mount the FooterPlacementRail — the 2026-12-23 page-
 * binding rule requires one product footer on every feed page. The rail
 * is passed the current post id as `pageKey` so the footer resolves the
 * same way it would in the main feed.
 */
import { useState } from 'react';
import type { FeedPostView } from '@/lib/live/types';
import PhoneFrame from '@/components/PhoneFrame';
import { PostCard } from '@/components/live/PostCard';
import { CommentsDrawer } from '@/components/live/CommentsDrawer';
import { MoreMenu } from '@/components/live/MoreMenu';
import { FooterPlacementRail } from '@/components/live/footer/FooterPlacementRail';

interface Props {
  initial: FeedPostView;
  isClaimed: boolean;
  viewerUserId: string | null;
}

export function DeepLinkClient({ initial, isClaimed, viewerUserId }: Props) {
  const [item, setItem] = useState(initial);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

  function patch(p: Partial<FeedPostView['viewerState']>) {
    setItem((prev) => ({ ...prev, viewerState: { ...prev.viewerState, ...p } }));
  }

  // Layout policy (owner directive, sealed): on desktop this deep-link
  // post renders inside the iPhone chassis via <PhoneFrame/> with the
  // single PostCard sized to the frame's inner 760px. On mobile the
  // chassis is dropped and the post fills the viewport. The
  // CommentsDrawer and MoreMenu are `fixed inset-0` modals so they
  // remain full-viewport overlays on both breakpoints — that matches
  // their usage in the main feed.
  return (
    <div className="bg-black text-white sm:bg-ink-100/40 sm:min-h-screen">
      <div className="fixed inset-0 bg-black sm:static sm:bg-transparent">
        <PhoneFrame ariaLabel="NEX Live post — mobile preview" transparentInner>
          <div className="relative bg-black text-white h-[100dvh] sm:h-[760px] [--live-post-h:100dvh] sm:[--live-post-h:760px] overflow-hidden">
            <PostCard
              item={item}
              active={true}
              isClaimed={isClaimed}
              onCommentClick={() => setCommentsOpen(true)}
              onMoreClick={() => setMoreOpen(true)}
            />

            <FooterPlacementRail
              pageKey={item.post.id}
              pageCreatorUserId={item.creator.userId}
            />
          </div>
        </PhoneFrame>
      </div>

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
    </div>
  );
}
