'use client';

/**
 * NEX Live — right-rail action stack.
 *
 * Owner-sealed icon set (updated 2026-12-23): Sponsor ★ · Heart ·
 * Comment · Share · More. The former Tip £ slot is retired in favour of
 * a Sponsor button that opens a centre pop-up explaining how to become
 * a sponsor of the footer product shown beneath this creator.
 *
 *   - Sponsor → opens a centre dialog describing the footer sponsorship
 *               opportunity + CTA deep-link to /live/sponsorship.
 *   - Heart   → POST /api/live/posts/[id]/like (persistent toggle).
 *   - Comment → opens CommentsDrawer; POST /api/live/posts/[id]/comments.
 *   - Share   → reuses Universal Share (destinations.ts) with a real
 *               post URL.
 *   - More    → MoreMenu: Save / Not interested / Report / Block / Hide.
 *
 * Why the Tip button was retired: payments (Stripe Connect) are still
 * gated and the tipping prereqs are open. Rather than keep a dead-end
 * button, the slot now drives owners toward the already-live commercial
 * surface (Sponsorship). The `/api/live/tip` boundary remains in the
 * codebase — the right-rail simply no longer calls it.
 *
 * Principle #2 reinforced: like / comment / share / save MUST NOT create
 * contacts. Only an accepted Connect request can.
 */
import { useState, useTransition } from 'react';
import type { FeedPostView } from '@/lib/live/types';
import { facebookPlan, whatsAppPlan, instagramPlan, tiktokPlan, canUseNativeShare } from '@/lib/share/destinations';
import { FollowButton } from './FollowButton';
import { PitchDashboard } from './sponsorship/PitchDashboard';

interface Props {
  item: FeedPostView;
  isClaimed: boolean;
  onLiked?: (next: { liked: boolean; likeCount: number }) => void;
  onCommentClick: () => void;
  onMoreClick: () => void;
}

function nFmt(n: number): string {
  if (n < 1000) return String(n);
  if (n < 1_000_000) return `${(n / 1000).toFixed(n < 10000 ? 1 : 0).replace(/\.0$/, '')}K`;
  return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
}

export function RightRail({ item, isClaimed, onLiked, onCommentClick, onMoreClick }: Props) {
  const [liked, setLiked] = useState(item.viewerState.liked);
  const [likeCount, setLikeCount] = useState(item.post.likeCount);
  const [pending, startTransition] = useTransition();
  const [sponsorInfoOpen, setSponsorInfoOpen] = useState(false);

  async function handleLike() {
    if (!isClaimed || pending) return;
    // Optimistic
    const prevLiked = liked;
    const prevCount = likeCount;
    setLiked(!prevLiked);
    setLikeCount(prevCount + (prevLiked ? -1 : 1));
    startTransition(async () => {
      try {
        const r = await fetch(`/api/live/posts/${item.post.id}/like`, { method: 'POST' });
        const j = await r.json();
        if (!r.ok || !j.ok) throw new Error(j.error ?? 'like_failed');
        setLiked(j.liked);
        setLikeCount(j.likeCount);
        onLiked?.({ liked: j.liked, likeCount: j.likeCount });
      } catch {
        setLiked(prevLiked);
        setLikeCount(prevCount);
      }
    });
  }

  async function handleShare() {
    const slug = item.creator.slug ?? item.creator.nexId;
    const url = `${location.origin}/live/${item.post.id}`;
    const title = `${item.creator.displayName} on NEX Live`;
    const text = item.post.caption ? `${item.post.caption}\n${url}` : url;
    const intent = { url, text, title };
    // Native share first.
    if (canUseNativeShare()) {
      try {
        await (navigator as Navigator & { share: (d: ShareData) => Promise<void> }).share({ title, text, url });
        await fetch(`/api/live/posts/${item.post.id}/share`, { method: 'POST' });
        return;
      } catch {
        /* fall through to copy */
      }
    }
    // Fallback: copy.
    try {
      await navigator.clipboard.writeText(url);
      await fetch(`/api/live/posts/${item.post.id}/share`, { method: 'POST' });
      alert('Link copied to clipboard');
    } catch {
      /* best-effort */
    }
    // Side-effect-free destination introspection kept imported so the
    // bundle links; not surfaced here because we have native + copy
    // as the primary paths.
    void facebookPlan(intent); void whatsAppPlan(intent); void instagramPlan(intent); void tiktokPlan(intent);
    void slug;
  }

  return (
    <div className="pointer-events-auto flex flex-col items-center gap-5 text-white">
      {/* Sponsor — centre pop-up explaining how to sponsor the footer
          product. Replaces the former Tip button (Stripe Connect still
          gated). Icon: star-badge. */}
      <button
        type="button"
        onClick={() => setSponsorInfoOpen(true)}
        aria-label="Learn how to sponsor the product shown below"
        aria-haspopup="dialog"
        aria-expanded={sponsorInfoOpen}
        className="flex flex-col items-center gap-1 focus:outline-none focus:ring-2 focus:ring-white/60 rounded-full p-1"
      >
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-black/40 ring-1 ring-white/20 backdrop-blur">
          <svg viewBox="0 0 24 24" className="h-6 w-6 fill-white" aria-hidden>
            <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
          </svg>
        </span>
        <span className="text-[11px] font-medium opacity-90">Sponsor</span>
      </button>

      {/* Follow — reusable, same backend consumed by the Sponsor pitch
          dashboard. Rail variant: compact icon stack matching the other
          icons in this column. Not gated by Stripe — follow is a free
          action and the follow graph lives in the Live store only. */}
      <FollowButton
        creatorUserId={item.creator.userId}
        initialFollowing={item.viewerState.following}
        isClaimed={isClaimed}
        variant="rail"
        creatorLabel={item.creator.displayName}
      />

      {/* Heart */}
      <button
        type="button"
        onClick={handleLike}
        aria-pressed={liked}
        aria-label={liked ? 'Unlike this post' : 'Like this post'}
        disabled={!isClaimed}
        className="flex flex-col items-center gap-1 focus:outline-none focus:ring-2 focus:ring-white/60 rounded-full p-1 disabled:opacity-60"
      >
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-black/40 ring-1 ring-white/20 backdrop-blur">
          <svg viewBox="0 0 24 24" className={liked ? 'h-6 w-6 fill-red-500' : 'h-6 w-6 fill-white'} aria-hidden>
            <path d="M12 21s-7.5-4.5-10-10.2C.5 6.4 3.9 3 7.5 3c2 0 3.6 1.1 4.5 2.6C12.9 4.1 14.5 3 16.5 3 20.1 3 23.5 6.4 22 10.8 19.5 16.5 12 21 12 21z" />
          </svg>
        </span>
        <span className="text-[11px] font-medium opacity-90 tabular-nums">{nFmt(likeCount)}</span>
      </button>

      {/* Comment */}
      <button
        type="button"
        onClick={onCommentClick}
        aria-label="Open comments"
        className="flex flex-col items-center gap-1 focus:outline-none focus:ring-2 focus:ring-white/60 rounded-full p-1"
      >
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-black/40 ring-1 ring-white/20 backdrop-blur">
          <svg viewBox="0 0 24 24" className="h-6 w-6 fill-white" aria-hidden>
            <path d="M4 4h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-6l-5 4v-4H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z" />
          </svg>
        </span>
        <span className="text-[11px] font-medium opacity-90 tabular-nums">{nFmt(item.post.commentCount)}</span>
      </button>

      {/* Share */}
      <button
        type="button"
        onClick={handleShare}
        aria-label="Share this post"
        className="flex flex-col items-center gap-1 focus:outline-none focus:ring-2 focus:ring-white/60 rounded-full p-1"
      >
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-black/40 ring-1 ring-white/20 backdrop-blur">
          <svg viewBox="0 0 24 24" className="h-6 w-6 fill-white" aria-hidden>
            <path d="M14 3l7 7-7 7v-4c-5 0-8 1.8-10 5 .5-6 4.5-10 10-11V3z" />
          </svg>
        </span>
        <span className="text-[11px] font-medium opacity-90">Share</span>
      </button>

      {/* More */}
      <button
        type="button"
        onClick={onMoreClick}
        aria-label="More actions"
        className="flex flex-col items-center gap-1 focus:outline-none focus:ring-2 focus:ring-white/60 rounded-full p-1"
      >
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-black/40 ring-1 ring-white/20 backdrop-blur">
          <svg viewBox="0 0 24 24" className="h-6 w-6 fill-white" aria-hidden>
            <circle cx="5" cy="12" r="2" />
            <circle cx="12" cy="12" r="2" />
            <circle cx="19" cy="12" r="2" />
          </svg>
        </span>
      </button>

      {/* Sponsor composer — single compact container with day-based
          DurationStepper, live projected-unique-viewers + projected
          cost, and an Add-product landscape picker over the existing
          advertiser catalogue. Deep-links to
          `/live/sponsorship/book/[creatorId]?days=N&advertiserId=X`
          for the actual state-mutating booking flow. */}
      <PitchDashboard
        creatorUserId={item.creator.userId}
        creatorDisplayName={item.creator.displayName}
        creatorAvatarUrl={item.creator.profileImage ?? null}
        initialFollowing={item.viewerState.following}
        isClaimed={isClaimed}
        open={sponsorInfoOpen}
        onClose={() => setSponsorInfoOpen(false)}
      />
    </div>
  );
}
