'use client';

/**
 * StatusViewer — real, wired full-screen viewer for the NEX Status feature.
 *
 * Replaces the flow-mock viewer that currently lives inside
 * PersonalDestination.tsx (the `StatusViewer` nested function around
 * line 715 and the `ALEX_MOCK_STATUSES` mock at line 69). This
 * component speaks to the live Batch 1 routes via
 * `src/lib/status/client.ts` — no mock data, no fabricated
 * timestamps.
 *
 * Shape (mirrors the existing mock so the integration diff later is
 * small):
 *  - Segmented progress bar (one segment per status in the group).
 *  - Header: owner avatar, display name, posted-ago, expires-in.
 *  - Body: media renderer (text | image | video) with real caption +
 *    overlays positioned at normalised x/y.
 *  - Tap zones: left 1/3 = prev, right 1/3 = next. Keyboard
 *    Esc/Left/Right. Closes after last frame.
 *  - Chassis containment: `preview ? absolute : fixed` — identical to
 *    the mock so the landing-page preview never escapes the iPhone
 *    chassis.
 *  - View recording: records a view via `recordStatusView` on every
 *    frame change, but only once per frame-id per mount (so repeat
 *    renders of the same frame during progress ticks don't spam the
 *    endpoint; the server is also upsert-not-append so this is
 *    defence-in-depth).
 *  - Self-owner: server returns `{ view: null, self: true }` and we
 *    expose an `onOpenViewers` callback — Batch 2 does not render the
 *    list inline; StatusViewersList is a sibling component rendered
 *    by the dev playground / future container.
 *
 * NOT in Batch 2:
 *  - Reactions, reply composer, long-press pause, mentions pill,
 *    contribution attribution header, music track.
 *  - Mid-frame "viewed by N" hover expansion — that's the
 *    StatusViewersList component in a separate overlay.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import Avatar from '@/components/Avatar';
import { usePreviewMode } from '@/lib/preview-mode';
import type { Status } from '@/lib/types';
import { recordStatusView, type StatusFeedGroup } from '@/lib/status/client';

export type StatusViewerProps = {
  group: StatusFeedGroup;
  onClose: () => void;
  /**
   * Fired when the owner (self) taps the "Viewed by N" footer on one
   * of their own frames. Parent component mounts a StatusViewersList
   * overlay for the current status id.
   */
  onOpenViewers?: (statusId: string) => void;
  /**
   * Called every time a view is successfully recorded on a non-self
   * status, so the parent can optimistically mark its feed group as
   * read / decrement an unread dot. Sent AFTER the server response
   * so parents can trust the id.
   */
  onViewed?: (statusId: string) => void;
  /**
   * Fired when the viewer taps "Add to their Status (+)" on a frame
   * they are permitted to contribute to. Parent opens StatusCreator
   * in contribution mode scoped to this parent statusId. The button
   * is only visible when `group.canContributeByStatusId[frame.id]`
   * is true (owner directive 2026-12-20 SHARED STATUS CONTRIBUTIONS).
   */
  onStartContribute?: (parentStatusId: string) => void;
};

const FRAME_IMAGE_MS = 5000;
const FRAME_TEXT_MS = 4500;
const FRAME_VIDEO_FALLBACK_MS = 15000;
const TICK_MS = 50;

/**
 * Compact "2h ago" / "3m ago" relative-time string. Returns "just
 * now" for anything under a minute and falls back to date for >7d.
 * Kept inline — one caller, no reason to create a util module.
 */
function postedAgo(iso: string): string {
  const then = Date.parse(iso);
  if (!Number.isFinite(then)) return '';
  const ms = Date.now() - then;
  if (ms < 60_000) return 'just now';
  const mins = Math.floor(ms / 60_000);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(then).toLocaleDateString();
}

/**
 * "expires in 4h 12m" — rendered relative to now. Returns "expired"
 * once past; the server will have flipped `lifecycle` already, so
 * seeing this string implies a stale fetch.
 */
function expiresIn(iso: string): string {
  const until = Date.parse(iso);
  if (!Number.isFinite(until)) return '';
  const ms = until - Date.now();
  if (ms <= 0) return 'expired';
  const mins = Math.floor(ms / 60_000);
  if (mins < 60) return `expires in ${mins}m`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  if (hrs < 24) return rem > 0 ? `expires in ${hrs}h ${rem}m` : `expires in ${hrs}h`;
  const days = Math.floor(hrs / 24);
  return `expires in ${days}d`;
}

function frameDurationMs(media: Status['media']): number {
  if (media.kind === 'video') {
    return media.durationMs && media.durationMs > 0
      ? media.durationMs
      : FRAME_VIDEO_FALLBACK_MS;
  }
  if (media.kind === 'image') return FRAME_IMAGE_MS;
  return FRAME_TEXT_MS;
}

export default function StatusViewer({
  group,
  onClose,
  onOpenViewers,
  onViewed,
  onStartContribute,
}: StatusViewerProps) {
  const { preview } = usePreviewMode();
  const frames = group.statuses;
  const [idx, setIdx] = useState(0);
  const [progress, setProgress] = useState(0);
  const [paused, setPaused] = useState(false);
  const viewedSetRef = useRef<Set<string>>(new Set());

  // Safe frame access — group might be empty mid-close. Return a null
  // frame and let the dialog unmount; parents can render-gate on
  // `group.statuses.length > 0` to avoid mounting this at all.
  const frame = frames[idx] ?? null;
  const duration = frame ? frameDurationMs(frame.media) : FRAME_TEXT_MS;

  // Advance timer. Reset on every idx change, pauseable via the
  // long-press affordance below (Batch 2 only pauses; the real
  // long-press is Batch 4).
  useEffect(() => {
    if (!frame || paused) return;
    setProgress(0);
    const start = Date.now();
    const timer = window.setInterval(() => {
      const pct = Math.min(1, (Date.now() - start) / duration);
      setProgress(pct);
      if (pct >= 1) {
        window.clearInterval(timer);
        if (idx < frames.length - 1) setIdx((i) => i + 1);
        else onClose();
      }
    }, TICK_MS);
    return () => window.clearInterval(timer);
  }, [idx, frames.length, onClose, duration, paused, frame]);

  // Keyboard navigation. Match the mock's shortcuts so the muscle
  // memory from the preview survives into the real feature.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') setIdx((i) => Math.min(frames.length - 1, i + 1));
      if (e.key === 'ArrowLeft') setIdx((i) => Math.max(0, i - 1));
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [frames.length, onClose]);

  // Record a view once per unique frame id per mount. Self-owned
  // statuses are skipped locally too (defence-in-depth — the server
  // also returns `{view:null, self:true}` for owners).
  useEffect(() => {
    if (!frame || group.isSelf) return;
    const seen = viewedSetRef.current;
    if (seen.has(frame.id)) return;
    seen.add(frame.id);
    let cancelled = false;
    (async () => {
      const result = await recordStatusView(frame.id);
      if (cancelled) return;
      if (result.ok && result.data.view && onViewed) {
        onViewed(frame.id);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [frame, group.isSelf, onViewed]);

  const overlays = useMemo(() => (frame ? frame.overlays : []), [frame]);

  if (!frame) return null;

  function onLeftTap() {
    setIdx((i) => Math.max(0, i - 1));
  }
  function onRightTap() {
    if (idx < frames.length - 1) setIdx((i) => i + 1);
    else onClose();
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${group.owner.displayName}'s status`}
      className={`${preview ? 'absolute' : 'fixed'} inset-0 z-50 flex flex-col`}
      style={{
        paddingTop: 'env(safe-area-inset-top)',
        paddingBottom: 'env(safe-area-inset-bottom)',
        paddingLeft: 'env(safe-area-inset-left)',
        paddingRight: 'env(safe-area-inset-right)',
      }}
    >
      {/* Page background wallpaper — identical to the first (self)
          status page in PersonalDestination.tsx:898-915. Owner directive
          2026-12-20: every contact's status page uses the same UI layout
          as the first one — no divert to a new page look. */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          top: 0, right: 0, bottom: 0, left: 0,
          pointerEvents: 'none',
          zIndex: 0,
          backgroundImage: "image-set(url('/nex-wallpaper-phone.webp') type('image/webp'), url('/nex-wallpaper-phone.png') type('image/png'))",
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          backgroundRepeat: 'no-repeat',
        }}
      />

      {/* Content layer sits on the wallpaper. */}
      <div className="relative flex-1 flex flex-col z-[1]">

      {/* Segmented progress bar — one segment per frame. */}
      <div className="px-3 pt-3 flex gap-1.5">
        {frames.map((f, i) => (
          <div key={f.id} className="flex-1 h-0.5 bg-white/25 rounded overflow-hidden">
            <div
              className="h-full bg-white"
              style={{
                width: i < idx ? '100%' : i === idx ? `${Math.round(progress * 100)}%` : '0%',
              }}
            />
          </div>
        ))}
      </div>

      {/* Header */}
      <div className="px-4 pt-3 pb-2 flex items-center gap-3 text-white">
        <Avatar name={group.owner.displayName} src={group.owner.profileImage} size={32} />
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold truncate">{group.owner.displayName}</div>
          <div className="text-[11px] text-white/70">
            {postedAgo(frame.publishedAt ?? frame.createdAt)} · {expiresIn(frame.expiresAt)}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close status"
          className="w-9 h-9 grid place-items-center rounded-full hover:bg-white/10"
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          >
            <line x1="6" y1="6" x2="18" y2="18" />
            <line x1="18" y1="6" x2="6" y2="18" />
          </svg>
        </button>
      </div>

      {/* Frame body — wrapped in the same rounded container the first
          status page uses (see PersonalDestination.tsx StatusViewer).
          Status PLAYS INSIDE the container; header + footer live on the
          wallpaper outside it. */}
      <div
        className="flex-1 mx-3 my-2 relative rounded-xl2 overflow-hidden ring-1 ring-ink-200/60"
        onPointerDown={() => setPaused(true)}
        onPointerUp={() => setPaused(false)}
        onPointerLeave={() => setPaused(false)}
      >
        <div
          className="absolute inset-0 flex items-center justify-center"
          style={{ backgroundColor: frame.media.backgroundColor ?? '#0a0a1a' }}
        >
          {frame.media.kind === 'image' && frame.media.src && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={frame.media.src}
              alt={frame.caption ?? 'status image'}
              className="max-w-full max-h-full object-contain"
            />
          )}
          {frame.media.kind === 'video' && frame.media.src && (
            <video
              key={frame.id}
              src={frame.media.src}
              className="max-w-full max-h-full object-contain"
              autoPlay
              muted
              playsInline
            />
          )}
          {frame.media.kind === 'text' && (
            <p className="text-white text-xl font-semibold leading-snug whitespace-pre-wrap text-center max-w-sm px-8">
              {frame.caption ?? ''}
            </p>
          )}

          {/* Overlays — positioned at normalised (x,y) within the frame.
              Only text overlays rendered in Batch 2 (sticker + image
              overlays wait for Batch 3 media pipeline). */}
          {overlays
            .filter((o) => o.kind === 'text' && o.text)
            .map((o) => (
              <div
                key={o.id}
                className="absolute pointer-events-none"
                style={{
                  left: `${o.x * 100}%`,
                  top: `${o.y * 100}%`,
                  transform: `translate(-50%, -50%) rotate(${o.rotationDeg}deg) scale(${o.scale})`,
                  fontFamily: o.fontFamily ?? 'system-ui',
                  fontSize: o.fontSizePx ? `${o.fontSizePx}px` : '20px',
                  color: o.color ?? '#ffffff',
                  backgroundColor: o.backgroundColor ?? 'transparent',
                  padding: o.backgroundColor ? '4px 10px' : '0',
                  borderRadius: o.backgroundColor ? 8 : 0,
                  maxWidth: '80%',
                  textAlign: 'center',
                  whiteSpace: 'pre-wrap',
                  wordBreak: 'break-word',
                }}
              >
                {o.text}
              </div>
            ))}
        </div>

        {/* Caption overlay for media (image/video) statuses — the
            text-kind case renders caption as the body. */}
        {frame.media.kind !== 'text' && frame.caption && (
          <div className="absolute inset-x-0 bottom-0 px-4 py-3 bg-gradient-to-t from-black/70 to-transparent">
            <p className="text-white text-sm leading-snug whitespace-pre-wrap">
              {frame.caption}
            </p>
          </div>
        )}

        <button
          type="button"
          onClick={onLeftTap}
          aria-label="Previous"
          className="absolute inset-y-0 left-0 w-1/3 focus:outline-none"
        />
        <button
          type="button"
          onClick={onRightTap}
          aria-label="Next"
          className="absolute inset-y-0 right-0 w-1/3 focus:outline-none"
        />
      </div>

      {/* Footer — owner-only "Viewed by N" affordance; non-owner shows
          a flow hint. */}
      {group.isSelf ? (
        <button
          type="button"
          onClick={() => onOpenViewers?.(frame.id)}
          className="w-full px-5 py-3 text-center text-white/90 text-xs hover:bg-white/10 transition"
        >
          <span className="inline-flex items-center gap-2">
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
              <circle cx="12" cy="12" r="3" />
            </svg>
            Viewers
          </span>
        </button>
      ) : (
        <div className="px-5 py-3 text-center text-white/70 text-xs">
          {idx + 1} of {frames.length}
        </div>
      )}
      </div>
    </div>
  );
}
