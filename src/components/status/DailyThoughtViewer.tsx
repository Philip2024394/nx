'use client';

/**
 * NEX Daily Thought™ — dedicated full-screen viewer.
 *
 * Owner directive 2026-12-20 ("NEX DAILY THOUGHT"):
 *   "Open a dedicated Daily Thought status-viewing page."
 *   "The page must clearly communicate that the user has entered the
 *    NEX Daily Thought experience."
 *   "At the top, display: NEX DAILY THOUGHT™"
 *   "Use a visually rewarding introduction, followed by the actual
 *    daily thought."
 *   "The experience should feel positive, uplifting and intentional —
 *    as though the user has found a little reward waiting for them."
 *
 * Follow-up owner directive (same day):
 *   "This is the status card that text will appear on for daily wise
 *    words — Vintage NEX Wisdom Compass Card."
 *   "The card can animate into the screen position and remain for 6
 *    seconds before status moves to next."
 *
 * Implementation:
 *   - The compass-card PNG (941×1672, 9:16 portrait) is the visual
 *     anchor. The thought title + body overlay a readable panel on
 *     top; the compass artwork itself is the surrounding frame.
 *   - On mount the card slides up with a short scale-in — a quiet
 *     "arriving" animation, no bounce, no flash.
 *   - A 6-second auto-advance timer triggers `onClose()`. The timer
 *     is paused if the viewer begins any pointer interaction
 *     (reaction tap, share tap) so the user who is actually engaging
 *     doesn't get yanked out mid-tap. Escape / explicit close are
 *     always honoured.
 *
 * Reactions: heart + smile are server-persisted (toggle); share is a
 * client-only action using the Web Share API with clipboard fallback.
 * No comments, no social feed — owner was explicit.
 *
 * Containment: mounts as `absolute inset-0` to stay inside the parent
 * chassis (same pattern as StatusViewer with preview=true), so the
 * overlay never escapes an iPhone chassis in the playground. In a real
 * app surface it would use `fixed inset-0`; the decision is left to
 * the parent via the `preview` prop.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { DailyThoughtPayload, DailyThoughtReaction } from '@/lib/daily-thought/client';
import {
  markDailyThoughtOpened,
  toggleDailyThoughtReaction,
} from '@/lib/daily-thought/client';

type Props = {
  initial: DailyThoughtPayload;
  onClose: () => void;
  /**
   * When true, the viewer positions itself with `absolute inset-0` so
   * it stays inside a chassis preview (e.g. the dev playground inside
   * PhoneFrame). When false it uses `fixed inset-0`. Default: true
   * because the only current mount point is the playground chassis.
   */
  preview?: boolean;
  /**
   * Called when the viewer records the "opened" flag so the parent can
   * update the strip card from pulsing-unread to calm-viewed without a
   * re-fetch.
   */
  onOpenedChanged?: (opened: boolean) => void;
  /**
   * How long (ms) the card holds on screen before auto-closing. Owner
   * directive 2026-12-20: 6 seconds. Exposed as a prop so tests can
   * drop it without waiting a real six seconds.
   */
  autoAdvanceMs?: number;
};

const DEFAULT_AUTO_ADVANCE_MS = 6000;

export default function DailyThoughtViewer({
  initial,
  onClose,
  preview = true,
  onOpenedChanged,
  autoAdvanceMs = DEFAULT_AUTO_ADVANCE_MS,
}: Props) {
  const [payload, setPayload] = useState<DailyThoughtPayload>(initial);
  const [reactionPending, setReactionPending] = useState(false);
  const [shareState, setShareState] = useState<'idle' | 'copied' | 'shared' | 'failed'>('idle');
  // True after the first paint — drives the slide+scale entrance.
  const [entered, setEntered] = useState(false);
  // True once the user has interacted with any affordance (react /
  // share / close). Stops the auto-advance timer so an engaged viewer
  // is never yanked away mid-tap.
  const interactedRef = useRef(false);

  // Mark as opened the first time the viewer mounts. Idempotent on the
  // server — later remounts are a no-op. We fire-and-forget so the UI
  // never blocks on the round trip; the local state is already correct.
  useEffect(() => {
    if (payload.viewer.opened) return;
    let cancelled = false;
    (async () => {
      const res = await markDailyThoughtOpened();
      if (cancelled) return;
      if (res.ok) {
        setPayload(res.data);
        onOpenedChanged?.(res.data.viewer.opened);
      }
    })();
    return () => {
      cancelled = true;
    };
    // Only run on mount — `payload.viewer.opened` check is a startup
    // guard, not a dependency we want to re-run on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Esc to close for keyboard users.
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);

  // Entrance animation: start in the "pre" state, flip to "entered"
  // on the next frame so the transition fires. requestAnimationFrame
  // guarantees the initial style was committed before we mutate.
  useEffect(() => {
    const raf = requestAnimationFrame(() => setEntered(true));
    return () => cancelAnimationFrame(raf);
  }, []);

  // Auto-advance: close after `autoAdvanceMs` unless the viewer has
  // touched any affordance. Owner directive: hold for 6 seconds, then
  // move on. Setting `autoAdvanceMs` to <= 0 disables the timer (used
  // in tests).
  useEffect(() => {
    if (autoAdvanceMs <= 0) return;
    const t = window.setTimeout(() => {
      if (!interactedRef.current) onClose();
    }, autoAdvanceMs);
    return () => window.clearTimeout(t);
  }, [autoAdvanceMs, onClose]);

  const markInteracted = useCallback(() => {
    interactedRef.current = true;
  }, []);

  const onToggle = useCallback(
    async (reaction: DailyThoughtReaction) => {
      if (reactionPending) return;
      markInteracted();
      setReactionPending(true);
      // Optimistic update so the reaction flips instantly.
      const had = payload.viewer.reactions.includes(reaction);
      const optimistic: DailyThoughtPayload = {
        ...payload,
        viewer: {
          ...payload.viewer,
          reactions: had
            ? payload.viewer.reactions.filter((r) => r !== reaction)
            : [...payload.viewer.reactions, reaction],
        },
      };
      setPayload(optimistic);
      const res = await toggleDailyThoughtReaction(reaction);
      if (res.ok) {
        setPayload(res.data);
      } else {
        // Roll back on failure.
        setPayload(payload);
      }
      setReactionPending(false);
    },
    [payload, reactionPending, markInteracted],
  );

  const onShare = useCallback(async () => {
    markInteracted();
    const shareText = `${payload.thought.title}\n\n${payload.thought.body}\n\n\u2014 NEX Daily Thought\u2122`;
    // Prefer Web Share API when available (mobile). Fall back to
    // clipboard. Both are client-only; no server trip.
    const navAny = navigator as Navigator & {
      share?: (data: { title?: string; text?: string }) => Promise<void>;
    };
    try {
      if (typeof navAny.share === 'function') {
        await navAny.share({ title: 'NEX Daily Thought', text: shareText });
        setShareState('shared');
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareText);
        setShareState('copied');
      } else {
        setShareState('failed');
      }
    } catch {
      // User cancel or permission denied — treat silently as idle.
      setShareState('idle');
      return;
    }
    // Reset the share hint after a couple of seconds so the button
    // returns to its default affordance.
    window.setTimeout(() => setShareState('idle'), 2200);
  }, [payload.thought.body, payload.thought.title, markInteracted]);

  const positioning = preview ? 'absolute inset-0' : 'fixed inset-0';

  const hasHeart = payload.viewer.reactions.includes('heart');
  const hasSmile = payload.viewer.reactions.includes('smile');

  const shareLabel = useMemo(() => {
    switch (shareState) {
      case 'copied':
        return 'Copied';
      case 'shared':
        return 'Shared';
      case 'failed':
        return 'Try again';
      default:
        return 'Share';
    }
  }, [shareState]);

  return (
    <div
      className={`${positioning} z-50 flex flex-col text-white select-none`}
      role="dialog"
      aria-modal="true"
      aria-label="NEX Daily Thought"
      style={{
        // Warm NEX-identity background — deep navy base with a soft
        // orange glow in the upper third, evoking dawn. Pure CSS; no
        // image asset dependency.
        backgroundImage:
          'radial-gradient(ellipse at 50% 20%, rgba(255,138,46,0.35) 0%, rgba(255,114,0,0.15) 30%, rgba(10,21,38,0.98) 70%, #0A1526 100%)',
      }}
    >
      {/* Top bar — identity + close */}
      <div className="flex items-center justify-between px-4 pt-3 pb-2">
        <div className="flex items-center gap-2">
          <span
            aria-hidden
            className="grid place-items-center w-7 h-7 rounded-[8px] bg-brand-500 shadow-[inset_0_1px_0_rgba(255,255,255,0.3)]"
            style={{ backgroundImage: 'linear-gradient(135deg,#FF8A2E 0%, #FF7200 55%, #E66300 100%)' }}
          >
            <MiniBulbIcon className="w-4 h-4 text-white" />
          </span>
          <span className="text-[10px] font-bold tracking-[0.15em] text-brand-400 uppercase">
            NEX Daily Thought&trade;
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="w-8 h-8 grid place-items-center rounded-full bg-white/10 hover:bg-white/20 transition"
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
          >
            <line x1="6" y1="6" x2="18" y2="18" />
            <line x1="18" y1="6" x2="6" y2="18" />
          </svg>
        </button>
      </div>

      {/* Thought card — Vintage NEX Wisdom Compass Card as the visual
          anchor, with the day's thought composited on top. 9:16 aspect
          (941×1672) matches the rest of the NEX frame assets. Slides
          up and scales in on mount. */}
      <div className="flex-1 flex items-center justify-center px-5 py-2">
        <div
          className="relative w-full max-w-[300px] aspect-[941/1672] rounded-xl overflow-hidden transition-all duration-500 ease-out"
          style={{
            transform: entered ? 'translateY(0) scale(1)' : 'translateY(16px) scale(0.96)',
            opacity: entered ? 1 : 0,
            boxShadow:
              '0 20px 50px rgba(0,0,0,0.5), 0 0 0 1px rgba(255,138,46,0.15)',
          }}
        >
          {/* The compass-card artwork fills the card. loading="eager"
              because this is the focal element — a lazy fetch would
              show a blank frame during the entrance animation. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/status/daily-thought/compass-card.png"
            alt=""
            loading="eager"
            decoding="async"
            draggable={false}
            className="absolute inset-0 w-full h-full object-cover pointer-events-none select-none"
          />

          {/* Text overlay. Positioned in the lower-middle of the card
              where the compass artwork has calm space. A subtle gradient
              wash keeps the text legible regardless of exact artwork
              brightness. */}
          <div
            className="absolute inset-0 flex flex-col justify-end px-5 pb-6"
            style={{
              backgroundImage:
                'linear-gradient(to top, rgba(10,21,38,0.85) 0%, rgba(10,21,38,0.55) 25%, rgba(10,21,38,0.0) 55%)',
            }}
          >
            <span className="text-[10px] uppercase tracking-[0.2em] font-semibold text-brand-300 mb-2">
              {payload.thought.categoryLabel}
            </span>
            <h1 className="text-lg font-bold text-white leading-snug mb-2">
              {payload.thought.title}
            </h1>
            <p className="text-[13px] text-white/90 leading-snug">
              {payload.thought.body}
            </p>
            <div className="mt-3 text-[10px] text-white/50">
              A thought from NEX &middot; Today
            </div>
          </div>
        </div>
      </div>

      {/* Reactions bar */}
      <div className="px-4 pb-4">
        <div
          className="flex items-center justify-center gap-2 rounded-2xl bg-white/5 backdrop-blur-sm border border-white/10 px-2 py-2"
          role="group"
          aria-label="Reactions"
        >
          <ReactionButton
            label={hasHeart ? 'Remove heart' : 'Heart'}
            active={hasHeart}
            onClick={() => onToggle('heart')}
            disabled={reactionPending}
          >
            <HeartIcon filled={hasHeart} className="w-5 h-5" />
          </ReactionButton>

          <ReactionButton
            label={hasSmile ? 'Remove smile' : 'Smile'}
            active={hasSmile}
            onClick={() => onToggle('smile')}
            disabled={reactionPending}
          >
            <SmileIcon filled={hasSmile} className="w-5 h-5" />
          </ReactionButton>

          <ReactionButton
            label={shareLabel}
            active={shareState !== 'idle'}
            onClick={onShare}
          >
            <ShareIcon className="w-5 h-5" />
            <span className="text-[11px] font-semibold">{shareLabel}</span>
          </ReactionButton>
        </div>

        <div className="mt-2 text-center text-[10px] text-white/40">
          One thought a day. Come back tomorrow for the next one.
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Reaction button + icons                                             */
/* ------------------------------------------------------------------ */

function ReactionButton({
  label,
  active,
  onClick,
  disabled,
  children,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      aria-pressed={active}
      className={
        'flex items-center gap-1.5 px-3 h-9 rounded-xl transition disabled:opacity-60 ' +
        (active
          ? 'bg-brand-500/90 text-white shadow-[0_2px_10px_rgba(255,114,0,0.4)]'
          : 'bg-white/5 text-white/80 hover:bg-white/10')
      }
    >
      {children}
    </button>
  );
}

function MiniBulbIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M9 18h6" />
      <path d="M10 22h4" />
      <path d="M12 2a7 7 0 0 0-4 12.8c.6.5 1 1.2 1 2V18h6v-1.2c0-.8.4-1.5 1-2A7 7 0 0 0 12 2z" />
    </svg>
  );
}

function BigBulbIcon({ className }: { className?: string }) {
  return <MiniBulbIcon className={className} />;
}

function HeartIcon({ filled, className }: { filled: boolean; className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
    </svg>
  );
}

function SmileIcon({ filled, className }: { filled: boolean; className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <circle cx="12" cy="12" r="10" />
      <path d="M8 14s1.5 2 4 2 4-2 4-2" />
      <line x1="9" y1="9" x2="9.01" y2="9" />
      <line x1="15" y1="9" x2="15.01" y2="9" />
    </svg>
  );
}

function ShareIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <circle cx="18" cy="5" r="3" />
      <circle cx="6" cy="12" r="3" />
      <circle cx="18" cy="19" r="3" />
      <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
      <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
    </svg>
  );
}
