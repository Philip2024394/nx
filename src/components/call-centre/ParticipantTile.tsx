'use client';
/**
 * ParticipantTile — one tile in the Call Centre mesh grid.
 *
 * Contract (mirrors nexapp calls-chrome/types.ts invariants):
 *   • `stream == null` OR `videoOff === true` → monogram card (no
 *     frozen poster, no fabricated face).
 *   • `imageUrl == null` → first-letter monogram over a brand-tinted
 *     disc. Never fabricate an avatar.
 *   • `muted` is surfaced via a small mic pill in the corner.
 *   • `isSelf` tiles mirror horizontally and mute their audio element
 *     so the user doesn't hear themselves.
 *   • `quality` renders a thin ring:
 *       good → emerald, fair → amber, poor → red, reconnecting → pulse.
 *       null → no ring (measurement not yet available).
 */
import { useEffect, useRef } from 'react';

export type CallsTileSize = 'primary' | 'medium' | 'small';
export type CallsConnectionQuality = 'good' | 'fair' | 'poor' | 'reconnecting';

export interface ParticipantTileProps {
  id: string;
  name: string;
  imageUrl?: string | null;
  stream?: MediaStream | null;
  muted?: boolean;
  videoOff?: boolean;
  isSelf?: boolean;
  size?: CallsTileSize;
  quality?: CallsConnectionQuality | null;
  /** Honest label for a tile that has no peer wired yet. */
  honestFootnote?: string | null;
}

export default function ParticipantTile({
  name,
  imageUrl = null,
  stream = null,
  muted = false,
  videoOff = false,
  isSelf = false,
  size = 'medium',
  quality = null,
  honestFootnote = null,
}: ParticipantTileProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    if (stream && !videoOff) {
      v.srcObject = stream;
      v.play().catch(() => undefined);
    } else {
      v.srcObject = null;
    }
  }, [stream, videoOff]);

  const ringClass =
    quality === 'good'
      ? 'ring-emerald-400/70'
      : quality === 'fair'
        ? 'ring-amber-400/70'
        : quality === 'poor'
          ? 'ring-red-500/70'
          : quality === 'reconnecting'
            ? 'ring-brand-500/60 animate-pulse'
            : 'ring-white/10';

  const showVideo = !!stream && !videoOff;

  const sizeClass =
    size === 'primary'
      ? 'min-h-[260px]'
      : size === 'small'
        ? 'min-h-[110px]'
        : 'min-h-[170px]';

  const monogram = name.trim().slice(0, 1).toUpperCase() || '·';

  return (
    <div
      className={
        'relative isolate overflow-hidden rounded-2xl bg-ink-900 ring-1 ' +
        ringClass +
        ' ' +
        sizeClass
      }
    >
      {showVideo ? (
        <video
          ref={videoRef}
          playsInline
          muted={isSelf}
          className={
            'h-full w-full object-cover ' +
            (isSelf ? 'scale-x-[-1]' : '')
          }
        />
      ) : (
        <div className="absolute inset-0 grid place-items-center bg-gradient-to-b from-ink-700 via-ink-800 to-black">
          {imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={imageUrl}
              alt=""
              className="h-20 w-20 rounded-full object-cover ring-2 ring-brand-500/50"
            />
          ) : (
            <div
              aria-hidden
              className="grid h-20 w-20 place-items-center rounded-full bg-brand-500/20 text-3xl font-black text-brand-400 ring-2 ring-brand-500/50"
            >
              {monogram}
            </div>
          )}
        </div>
      )}

      {/* Name pill — bottom-left */}
      <div className="pointer-events-none absolute inset-x-2 bottom-2 flex items-end justify-between gap-2">
        <span className="rounded-full bg-black/55 px-2 py-0.5 text-[11px] font-semibold text-white ring-1 ring-white/10 backdrop-blur-sm">
          {isSelf ? 'You' : name}
        </span>
        {muted && (
          <span
            aria-label="Microphone muted"
            className="grid h-6 w-6 place-items-center rounded-full bg-red-600/90 text-white ring-1 ring-black/40"
          >
            <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="currentColor" aria-hidden>
              <path d="M12 2a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3zm7 9a1 1 0 0 0-2 0 5 5 0 0 1-10 0 1 1 0 1 0-2 0 7 7 0 0 0 6 6.92V21h2v-3.08A7 7 0 0 0 19 11zM3.3 2.3 2 3.6 20.4 22l1.3-1.3L3.3 2.3z" />
            </svg>
          </span>
        )}
      </div>

      {honestFootnote && (
        <div className="pointer-events-none absolute left-2 top-2 rounded-full bg-black/55 px-2 py-0.5 text-[10px] font-medium text-white/80 ring-1 ring-brand-500/30 backdrop-blur-sm">
          {honestFootnote}
        </div>
      )}
    </div>
  );
}
