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
import Avatar from '../Avatar';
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
  // Right-rail — collapsed by default (owner directive 2026-12-29).
  // Matches the DemoFeedPost / CreatorTrustRail pattern: only a 3-dot
  // trigger shows in the lower right; tapping it expands the five
  // action buttons (Sponsor / Follow / Heart / Comment / Share)
  // vertically above the trigger, exactly like the Creator view.
  const [railOpen, setRailOpen] = useState(false);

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
            {/* Avatar resolves `preset:<id>` strings into the real
                /avatar-presets/* PNG/SVG. Raw `<img>` here broke the HQ
                managed-account avatars (which store `preset:nex-XX`
                literals). Wrapped so the thin white/40 ring + decorative
                a11y treatment are preserved. */}
            <span className="inline-flex h-10 w-10 flex-none rounded-full border border-white/40 overflow-hidden">
              <Avatar
                name={item.creator.displayName}
                src={item.creator.profileImage}
                size={40}
                rounded="full"
                decorative
              />
            </span>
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

      {/* Bottom-right action rail — collapsed by default per owner
          directive 2026-12-29. The rail (Sponsor / Follow / Heart /
          Comment / Share) only mounts when `railOpen` is true; it
          stacks vertically above the 3-dot trigger exactly like the
          CreatorTrustRail on the Creator demo post. */}
      {railOpen && (
        <div className="absolute bottom-[252px] right-3 z-20 flex flex-col items-center">
          <RightRail
            item={item}
            isClaimed={isClaimed}
            onCommentClick={onCommentClick}
            onMoreClick={onMoreClick}
          />
        </div>
      )}

      {/* 3-DOT ACTION TRIGGER — lower right, mirrors the Creator view's
          `creator-trust-rail-toggle` at `right-3 bottom-[199px]` so the
          two surfaces share the same affordance. Dances while
          collapsed to draw attention. */}
      <button
        type="button"
        onClick={() => setRailOpen((v) => !v)}
        aria-expanded={railOpen}
        aria-label={railOpen ? 'Hide post actions' : 'Show post actions'}
        data-testid="live-rail-toggle"
        data-state={railOpen ? 'expanded' : 'collapsed'}
        className="absolute right-3 bottom-[199px] z-20 flex h-11 w-11 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm ring-1 ring-brand-500/40 shadow-[0_3px_10px_rgba(255,114,0,0.25)] transition hover:bg-black/75"
      >
        <span className="flex items-end gap-1" aria-hidden>
          {[0, 150, 300].map((delay) => (
            <span
              key={delay}
              className={`block h-1.5 w-1.5 rounded-full bg-white ${railOpen ? '' : 'dot-dance'}`}
              style={{ animationDelay: `${delay}ms` }}
            />
          ))}
        </span>
      </button>
    </section>
  );
}
