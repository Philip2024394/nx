'use client';

/**
 * DemoFeedPost — a single feed card for the Creator Services demo.
 *
 * Owner-authorised layout late 2026-12-26: full-viewport, TikTok-style.
 *   - The video (or image) fills the entire viewport — full height AND
 *     width, no card border, no aspect-ratio box.
 *   - Identity overlays the TOP of the video, padded clear of the
 *     iPhone/Android earpiece via `env(safe-area-inset-top)`.
 *   - Service description overlays over the video, immediately above
 *     the gig container.
 *   - Gig container (`CreatorFooterCard`, tinted-black variant) sits
 *     as a bottom overlay on the SAME post — ★ rating · Available ·
 *     Hire price · Hire button · "More from this creator" expand.
 *
 * Auto-play: starts the video (muted, looped) the first time the post
 * enters the viewport; pauses when it leaves. Each post snaps to full
 * viewport so only one plays at a time.
 */
import { useEffect, useRef, useState } from 'react';
import type { DemoCreatorService } from '@/lib/demo/creator-services';
import { CreatorFooterCard } from './CreatorFooterCard';
import { CreatorTrustRail } from './CreatorTrustRail';
import { CreatorTrustPanel, type TrustView } from './CreatorTrustPanel';

interface Props {
  service: DemoCreatorService;
}

export function DemoFeedPost({ service }: Props) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const sectionRef = useRef<HTMLElement | null>(null);
  const [trustView, setTrustView] = useState<TrustView | null>(null);
  const [footerExpanded, setFooterExpanded] = useState(false);

  useEffect(() => {
    const el = sectionRef.current;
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

  const { creator, feedPost, product } = service;

  return (
    <section
      ref={sectionRef}
      data-testid="demo-feed-post"
      className="relative h-[100dvh] w-full snap-start overflow-hidden bg-black text-white"
      style={{ backgroundColor: feedPost.backgroundColor }}
      aria-label={`${creator.displayName} — ${product.name}`}
    >
      {/* Media — full-bleed, behind everything */}
      <video
        ref={videoRef}
        src={feedPost.videoSrc}
        poster={feedPost.posterSrc}
        className="absolute inset-0 h-full w-full object-cover"
        playsInline
        autoPlay
        loop
        preload="auto"
        aria-label={feedPost.caption}
      />

      {/* TOP OVERLAY — identity, earpiece-safe. `pr-16` leaves room for
          the right-side trust rail so identity text never crosses it. */}
      <div
        data-testid="creator-identity-overlay"
        className="absolute inset-x-0 top-0 z-10 flex items-start gap-3 bg-gradient-to-b from-black/60 via-black/30 to-transparent px-4 pb-6 pr-16"
        style={{
          paddingTop: 'max(0.75rem, env(safe-area-inset-top))',
        }}
      >
        {/* Square profile w/ online rim-pulse (green heartbeat) */}
        <div
          className={[
            'flex-none rounded-md p-[2px]',
            creator.online ? 'bg-emerald-500 rim-pulse' : 'bg-white/30',
          ].join(' ')}
          aria-label={creator.online ? 'Online' : 'Offline'}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={creator.profileImage}
            alt=""
            className="h-11 w-11 rounded-[4px] object-cover"
          />
        </div>

        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.6)]">
            {creator.displayName}
          </div>
          <div className="mt-1 flex items-center gap-1.5">
            {/* Dark-red map-pin heartbeat */}
            <span
              className="map-pin-pulse inline-flex h-5 w-5 flex-none items-center justify-center rounded-full bg-red-700 text-white"
              aria-hidden
            >
              <svg viewBox="0 0 24 24" className="h-3 w-3 fill-current">
                <path d="M12 2a7 7 0 0 0-7 7c0 5.25 7 13 7 13s7-7.75 7-13a7 7 0 0 0-7-7zm0 9.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5z" />
              </svg>
            </span>
            <span className="truncate text-xs font-medium text-white/90 drop-shadow-[0_1px_2px_rgba(0,0,0,0.6)]">
              {creator.country}
            </span>
          </div>
        </div>
      </div>

      {/* RIGHT-SIDE TRUST RAIL — Back + Performance/Reviews/Delivery/
          Trust/Projects/About buttons. Each opens a popup over the
          feed without navigating away. Hidden while the footer's
          "More from this creator" panel is expanded so the rail
          doesn't fight the expanded gig list for the same screen. */}
      {!footerExpanded && <CreatorTrustRail onOpen={(v) => setTrustView(v)} />}

      {/* Mid-overlay — social counters, sitting over the gig
          description text in the bottom overlay stack. */}
      <div className="pointer-events-none absolute bottom-[210px] left-3 z-20 flex items-center gap-2 text-[11px] font-medium text-white">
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

      {/* BOTTOM STACK — description overlay + tinted-black gig
          container, pinned to the bottom of the post. */}
      <div
        className="absolute inset-x-0 bottom-0 z-10"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        {/* Description overlay sits immediately above the tinted
            container, so both read as one visual stack on top of the
            video. */}
        <div
          data-testid="creator-description-overlay"
          className="bg-gradient-to-t from-black/70 via-black/35 to-transparent px-4 pb-3 pt-10"
        >
          <p className="line-clamp-2 text-sm font-medium leading-snug text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.65)]">
            {product.description}
          </p>
        </div>

        {/* Tinted-black gig container — inset from screen edges and the
            bottom safe-area so the card floats rather than hugging. */}
        <div className="px-3 pb-3">
          <CreatorFooterCard
            service={service}
            onExpandedChange={setFooterExpanded}
          />
        </div>
      </div>

      {/* Trust & performance popup — opens over the feed, closes back
          to the feed. No navigation. */}
      {trustView && (
        <CreatorTrustPanel
          creator={creator}
          view={trustView}
          onClose={() => setTrustView(null)}
        />
      )}
    </section>
  );
}
