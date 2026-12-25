'use client';

/**
 * DemoFeedPost — a single feed card for the Creator Services demo.
 *
 * Layout (owner directive 2026-12-25): video post AT THE TOP, Creator
 * Services container directly UNDERNEATH it. Multiple cards stack in a
 * vertical scroll. This is deliberately NOT the fullscreen TikTok-style
 * /live feed — the owner wants to see the service relationship to the
 * video at a glance, without having to pull up a sheet.
 *
 * Auto-play: the video starts playing (muted, looped) the first time the
 * card enters the viewport. Pauses when leaves.
 */
import { useEffect, useRef, useState } from 'react';
import type { DemoCreatorService } from '@/lib/demo/creator-services';
import { CreatorServicesContainer } from './CreatorServicesContainer';

interface Props {
  service: DemoCreatorService;
}

export function DemoFeedPost({ service }: Props) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [showCaption, setShowCaption] = useState(false);
  const [muted, setMuted] = useState(true);

  useEffect(() => {
    const el = cardRef.current;
    const v = videoRef.current;
    if (!el || !v) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting && e.intersectionRatio > 0.5) {
            void v.play().catch(() => undefined);
          } else {
            v.pause();
          }
        }
      },
      { threshold: [0, 0.5, 1] },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const { creator, feedPost } = service;

  return (
    <article
      ref={cardRef}
      data-testid="demo-feed-post"
      className="overflow-hidden rounded-2xl border border-ink-100 bg-white shadow-[0_1px_2px_rgba(10,11,16,0.06),0_8px_24px_rgba(10,11,16,0.06)]"
    >
      {/* Creator identity strip */}
      <header className="flex items-center gap-3 px-4 py-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={creator.profileImage}
          alt=""
          className="h-10 w-10 rounded-full border border-ink-100 object-cover"
        />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold text-ink-900">
            {creator.displayName}
          </div>
          <div className="flex items-center gap-1.5 text-xs text-ink-500">
            <span>{creator.handle}</span>
            <span aria-hidden>·</span>
            <span>{creator.tagline}</span>
          </div>
        </div>
        <button
          type="button"
          className="rounded-full border border-ink-200 px-3 py-1 text-xs font-semibold text-ink-700 hover:bg-ink-50"
        >
          Follow
        </button>
      </header>

      {/* Video — the main attraction */}
      <div
        className="relative bg-ink-900"
        style={{ aspectRatio: '9 / 14' }}
      >
        <video
          ref={videoRef}
          src={feedPost.videoSrc}
          poster={feedPost.posterSrc}
          className="absolute inset-0 h-full w-full object-cover"
          playsInline
          autoPlay
          muted={muted}
          loop
          preload="auto"
          aria-label={feedPost.caption}
        />
        {/* Mute toggle */}
        <button
          type="button"
          onClick={() => setMuted((m) => !m)}
          aria-label={muted ? 'Unmute video' : 'Mute video'}
          className="absolute bottom-3 right-3 flex h-9 w-9 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur-sm hover:bg-black/80"
        >
          {muted ? (
            <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden>
              <path d="M3.63 3.63L2.22 5.05 6.17 9H3v6h4l5 5v-6.17l4.95 4.95a7.4 7.4 0 0 1-2.04 1.02l1.52 1.52a9.3 9.3 0 0 0 2.02-1.1l1.15 1.15 1.41-1.41L3.63 3.63zM19 12c0 .94-.2 1.83-.55 2.64l1.5 1.5A8.95 8.95 0 0 0 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM16.5 12A4.5 4.5 0 0 0 14 7.97v1.79l2.48 2.48c.01-.08.02-.16.02-.24zM12 4L9.91 6.09 12 8.18V4z" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden>
              <path d="M3 10v4h4l5 5V5L7 10H3zm13.5 2A4.5 4.5 0 0 0 14 7.97v8.05A4.5 4.5 0 0 0 16.5 12zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z" />
            </svg>
          )}
        </button>

        {/* Social proof strip (bottom-left overlay) */}
        <div className="pointer-events-none absolute bottom-3 left-3 flex items-center gap-3 text-[11px] font-medium text-white">
          <span className="rounded-full bg-black/55 px-2 py-0.5 backdrop-blur-sm">
            ♥ {feedPost.likeCount.toLocaleString('en-US')}
          </span>
          <span className="rounded-full bg-black/55 px-2 py-0.5 backdrop-blur-sm">
            💬 {feedPost.commentCount.toLocaleString('en-US')}
          </span>
          <span className="rounded-full bg-black/55 px-2 py-0.5 backdrop-blur-sm">
            👁 {feedPost.viewCount.toLocaleString('en-US')}
          </span>
        </div>
      </div>

      {/* Caption */}
      <div className="px-4 pt-3">
        <button
          type="button"
          onClick={() => setShowCaption((s) => !s)}
          className="w-full text-left text-sm leading-snug text-ink-800 focus:outline-none"
          aria-expanded={showCaption}
        >
          <span className={showCaption ? '' : 'line-clamp-2'}>{feedPost.caption}</span>
          {feedPost.caption.length > 100 && (
            <span className="ml-1 text-xs font-semibold text-ink-500">
              {showCaption ? ' Show less' : ' Show more'}
            </span>
          )}
        </button>
      </div>

      {/* Creator Services container — directly underneath the video */}
      <div className="px-4 pb-4">
        <CreatorServicesContainer service={service} />
      </div>
    </article>
  );
}
