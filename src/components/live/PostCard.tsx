'use client';

/**
 * NEX Live — single post card.
 *
 * Full-height vertical layout:
 *   - Background: video (loop + autoplay on viewport) / image / text.
 *   - Bottom-left: creator identity + caption + music strip.
 *   - Bottom-right: right-rail actions (passed as children).
 *
 * View-pings fire once when the card first mounts AND once per
 * 2-second window while visible (handled by the FeedViewer intersection
 * observer — PostCard is identity-agnostic).
 */
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import type { FeedPostView } from '@/lib/live/types';
import { RightRail } from './RightRail';
import { CreatorPostExplorer } from './CreatorPostExplorer';

interface Props {
  item: FeedPostView;
  active: boolean;
  isClaimed: boolean;
  onCommentClick: () => void;
  onMoreClick: () => void;
}

export function PostCard({ item, active, isClaimed, onCommentClick, onMoreClick }: Props) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [showCaption, setShowCaption] = useState(false);
  // Creator Post Explorer — collapsed by default (owner-sealed
  // 2026-12-24) so the feed stays visually clean. Expands inline
  // beneath the creator identity line via an animated chevron.
  const [explorerOpen, setExplorerOpen] = useState(false);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    if (active) {
      v.currentTime = 0;
      void v.play().catch(() => undefined);
    } else {
      v.pause();
    }
  }, [active]);

  const creatorHref = item.creator.slug ? `/${item.creator.slug}` : `/${item.creator.nexId}`;
  const bg = item.post.media.backgroundColor ?? '#111';

  return (
    <section
      className="relative w-full snap-start overflow-hidden text-white"
      // Post height is driven by `--live-post-h` so an ancestor scroll
      // container (FeedViewer) can size posts to its own box (used on
      // desktop when the feed is framed inside PhoneFrame). Default
      // fallback is `100dvh` so any caller rendering PostCard outside
      // the framed feed still gets full-viewport sizing.
      style={{ backgroundColor: bg, height: 'var(--live-post-h, 100dvh)' }}
      aria-label={`${item.creator.displayName}'s Live post`}
    >
      {/* Media layer */}
      {item.post.kind === 'video' && item.post.media.src && (
        <video
          ref={videoRef}
          src={item.post.media.src}
          poster={item.post.media.posterSrc ?? undefined}
          className="absolute inset-0 h-full w-full object-cover"
          playsInline
          muted
          loop
          preload="metadata"
          aria-label={item.post.caption ?? 'Live post video'}
        />
      )}
      {item.post.kind === 'image' && item.post.media.src && (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          src={item.post.media.src}
          alt={item.post.caption ?? 'Live post image'}
          className="absolute inset-0 h-full w-full object-cover"
          loading="lazy"
        />
      )}
      {item.post.kind === 'text' && (
        <div className="absolute inset-0 flex items-center justify-center p-8">
          <p className="max-w-[28ch] text-center text-3xl font-semibold leading-snug sm:text-4xl">
            {item.post.caption}
          </p>
        </div>
      )}

      {/* Scrim for legibility */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/70 via-black/30 to-transparent" />

      {/* Bottom-left: identity + caption + music.
          Owner-sealed 2026-12-23: creator avatar + displayName MUST remain
          in the FOREGROUND above the footer product card. The footer rail
          is pinned to the bottom ~88px, so identity sits at bottom-24
          (~96px) to clear it with margin. z-20 keeps it above the footer
          rail's z-10 stack. */}
      <div className="absolute bottom-24 left-4 right-20 z-20 flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <Link
            href={creatorHref}
            prefetch={false}
            className="group flex items-center gap-2 text-white hover:opacity-90"
          >
            {item.creator.profileImage ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={item.creator.profileImage}
                alt=""
                className="h-10 w-10 rounded-full border border-white/40 object-cover"
              />
            ) : (
              <span className="flex h-10 w-10 items-center justify-center rounded-full border border-white/40 bg-black/40 text-sm font-semibold">
                {item.creator.displayName.slice(0, 1).toUpperCase()}
              </span>
            )}
            <div className="flex flex-col text-sm leading-tight">
              <span className="font-semibold">{item.creator.displayName}</span>
              {item.creator.tagline && <span className="text-xs text-white/80">{item.creator.tagline}</span>}
            </div>
          </Link>
          {/* Creator Post Explorer toggle — animated chevron. Collapsed
              by default. Positioned immediately alongside the name so
              the affordance is obvious without competing with the
              right-rail actions. */}
          <button
            type="button"
            onClick={() => setExplorerOpen((v) => !v)}
            aria-expanded={explorerOpen}
            aria-controls={`creator-explorer-${item.post.id}`}
            aria-label={explorerOpen ? `Hide more posts from ${item.creator.displayName}` : `Show more posts from ${item.creator.displayName}`}
            data-testid="creator-explorer-toggle"
            data-state={explorerOpen ? 'expanded' : 'collapsed'}
            className="flex h-7 w-7 items-center justify-center rounded-full bg-black/40 text-white ring-1 ring-white/20 backdrop-blur hover:bg-black/60 focus:outline-none focus:ring-2 focus:ring-white/70"
          >
            <svg
              viewBox="0 0 24 24"
              className={`h-4 w-4 fill-current transition-transform duration-200 ${explorerOpen ? 'rotate-180' : ''}`}
              aria-hidden
            >
              <path d="M12 8l-6 6h12l-6-6z" />
            </svg>
          </button>
        </div>

        {/* Expanded strip — slides in beneath the creator identity. */}
        <div id={`creator-explorer-${item.post.id}`}>
          <CreatorPostExplorer
            creatorUserId={item.creator.userId}
            excludePostId={item.post.id}
            expanded={explorerOpen}
          />
        </div>

        {item.post.caption && item.post.kind !== 'text' && (
          <button
            type="button"
            onClick={() => setShowCaption((s) => !s)}
            className="max-w-full text-left text-sm leading-snug text-white/95 focus:outline-none"
            aria-expanded={showCaption}
          >
            <span className={showCaption ? '' : 'line-clamp-2'}>{item.post.caption}</span>
          </button>
        )}

        {item.post.music && (
          <div className="flex items-center gap-2 text-xs text-white/85">
            <span aria-hidden>♪</span>
            <span className="truncate">{item.post.music.label}</span>
          </div>
        )}
      </div>

      {/* Bottom-right: right-rail. Raised above the footer rail (which
          occupies the bottom ~88px) so action buttons stay reachable and
          the creator identity never competes with the product card. */}
      <div className="absolute bottom-24 right-2 z-20 flex flex-col items-center">
        <RightRail
          item={item}
          isClaimed={isClaimed}
          onCommentClick={onCommentClick}
          onMoreClick={onMoreClick}
        />
      </div>
    </section>
  );
}
