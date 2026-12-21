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
import type { StatusFeedGroup } from '@/lib/status/client';
import Avatar from '@/components/Avatar';

type Props = {
  initial: DailyThoughtPayload;
  /**
   * Stage 1 inline profile strip (owner-approved 2026-12-21). When
   * provided, a compact horizontal avatar row renders at the top of
   * the viewer so the user can still see and switch to other profiles
   * without closing Daily Thought. Tapping an avatar calls
   * `onOpenGroup` (parent decides whether to close this overlay before
   * opening the group viewer).
   *
   * Optional so existing demo/dev mounts that don't have a feed in
   * scope keep working unchanged.
   */
  profileStripGroups?: StatusFeedGroup[];
  onOpenGroup?: (g: StatusFeedGroup) => void;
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

// Owner directive 2026-12-21: hold the daily card for 8 seconds, then
// auto-advance to the next status. Replaces the previous 6s dwell. The
// value is still exposed through the `autoAdvanceMs` prop so tests can
// collapse it to zero.
const DEFAULT_AUTO_ADVANCE_MS = 8000;
// Public NEX marketing URL used by (a) the share payload and (b) the
// in-card watermark. Kept as a constant so both producers stay in sync
// when the brand surface changes.
const SHARE_URL = 'https://asknexapp.com';

export default function DailyThoughtViewer({
  initial,
  profileStripGroups,
  onOpenGroup,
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

  // Countdown number shown inside the ring. Starts at the ceil-seconds
  // value of the dwell and ticks down to 1 — owner directive 2026-12-21
  // ("user knows from 8 seconds 7 6 5 4 3 2 1").
  const [secondsLeft, setSecondsLeft] = useState(() =>
    Math.max(1, Math.ceil(autoAdvanceMs / 1000)),
  );

  // Auto-advance: close after `autoAdvanceMs` — HARD timer per owner
  // directive 2026-12-21. The close button is gone and reactions no
  // longer pause the timer; the card always moves on at the dwell
  // deadline. The ring + number in the top-right corner give the user
  // explicit visibility into the remaining time. Setting
  // `autoAdvanceMs` to <= 0 disables both the timer and the counter
  // (used in tests).
  useEffect(() => {
    if (autoAdvanceMs <= 0) return;
    const closeAt = window.setTimeout(() => onClose(), autoAdvanceMs);
    const tick = window.setInterval(() => {
      setSecondsLeft((s) => Math.max(0, s - 1));
    }, 1000);
    return () => {
      window.clearTimeout(closeAt);
      window.clearInterval(tick);
    };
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
    // Owner directive 2026-12-21: shared cards must carry the public
    // NEX URL so the recipient can find the app. The same string is
    // also rendered as a small watermark on the card so screenshot
    // shares do not drop it.
    const shareText = `${payload.thought.title}\n\n${payload.thought.body}\n\n\u2014 NEX Daily Thought\u2122\n${SHARE_URL}`;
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
          <span className="text-base font-extrabold tracking-[0.15em] text-black uppercase">
            Daily Thought&trade;
          </span>
        </div>
        {/* Countdown ring — owner directive 2026-12-21: no close
            button; the card auto-advances after 8 seconds and the
            viewer should see the time ticking down "8 7 6 5 4 3 2 1".
            Implementation: an SVG rim that drains its stroke-dashoffset
            from 0 to the full circumference over `autoAdvanceMs` using
            a single CSS transition (no per-frame JS), plus a 1-second
            interval for the numeric readout. The entire stack
            `aria-hidden`s because the countdown is decorative — the
            underlying auto-close is already the source of truth. */}
        <CountdownRing
          durationMs={autoAdvanceMs}
          secondsLeft={secondsLeft}
          running={entered && autoAdvanceMs > 0}
        />
      </div>

      {/* Inline profile strip — Stage 1 (owner-approved 2026-12-21).
          Keeps the other profiles visible so the viewer can switch
          without closing the Daily Thought. Only renders when the
          parent supplies the feed; demo/dev mounts without a feed
          simply skip it. Horizontal scroll, compact 44px avatars,
          brand-ring on unread groups. Tap routes through
          `onOpenGroup` which the parent handles (typically closes
          the viewer and opens the status group). */}
      {profileStripGroups && profileStripGroups.length > 0 && (
        <div
          className="px-3 pb-2"
          role="group"
          aria-label="Other statuses"
        >
          <div
            className="flex items-center gap-2 overflow-x-auto no-scrollbar"
            style={{ scrollbarWidth: 'none' }}
          >
            {profileStripGroups.map((g) => (
              <div
                key={g.owner.id}
                className="flex flex-col items-center gap-1 shrink-0"
              >
                <span className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      markInteracted();
                      onOpenGroup?.(g);
                    }}
                    className="focus:outline-none"
                    aria-label={
                      g.isSelf && g.statuses.length === 0
                        ? 'Add your status'
                        : `Open ${g.owner.displayName || g.owner.nexId}'s status`
                    }
                  >
                    <span
                      className={
                        'block rounded-full p-[2px] ' +
                        (g.unread
                          ? 'bg-gradient-to-br from-brand-500 to-brand-400'
                          : 'bg-white/20')
                      }
                    >
                      <span className="block rounded-full bg-black/40 p-[2px]">
                        <Avatar
                          src={g.owner.profileImage ?? null}
                          name={g.owner.displayName || g.owner.nexId}
                          size={40}
                        />
                      </span>
                    </span>
                  </button>
                  {/* Owner-reported 2026-12-21: with the daily card open,
                      the main StatusActionFooter + button is hidden so
                      the user had no visible way to enter the editor.
                      The self tile is the editor menu entry — mirror
                      StatusStrip.SelfTile and overlay a + badge so the
                      affordance is present on this strip too. The badge
                      shares the self tile's onOpenGroup path; for the
                      self group with no statuses, the parent already
                      routes that to opening the creator. */}
                  {g.isSelf && (
                    <button
                      type="button"
                      onClick={() => {
                        markInteracted();
                        onOpenGroup?.(g);
                      }}
                      aria-label="Add status"
                      style={{ touchAction: 'manipulation' }}
                      className="absolute -bottom-1 -right-1 w-[18px] h-[18px] grid place-items-center rounded-full bg-brand-500 text-white ring-2 ring-white hover:bg-brand-600 transition before:absolute before:-inset-3 before:content-[''] before:rounded-full"
                    >
                      <svg
                        width="10"
                        height="10"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="3"
                        strokeLinecap="round"
                        aria-hidden="true"
                      >
                        <line x1="12" y1="5" x2="12" y2="19" />
                        <line x1="5" y1="12" x2="19" y2="12" />
                      </svg>
                    </button>
                  )}
                </span>
                <span className="max-w-[56px] truncate text-[10px] text-white/80">
                  {g.isSelf ? 'You' : (g.owner.displayName || g.owner.nexId)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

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

          {/* Text overlay. Owner directive 2026-12-21: centered on the
              card with black text. A soft white radial wash keeps the
              text legible regardless of exact artwork brightness
              underneath — replaces the previous dark bottom gradient
              which was tuned for white text. */}
          <div
            className="absolute inset-0 flex flex-col items-center justify-center text-center px-5"
            style={{
              backgroundImage:
                'radial-gradient(ellipse at center, rgba(255,255,255,0.85) 0%, rgba(255,255,255,0.72) 45%, rgba(255,255,255,0) 72%)',
            }}
          >
            <span className="text-[10px] uppercase tracking-[0.2em] font-semibold text-black/70 mb-2">
              {payload.thought.categoryLabel}
            </span>
            <h1 className="text-lg font-bold text-black leading-snug mb-2">
              {payload.thought.title}
            </h1>
            <p className="text-[13px] text-black/85 leading-snug">
              {payload.thought.body}
            </p>
            <div className="mt-3 text-[10px] text-black/55">
              A thought from NEX &middot; Today
            </div>
          </div>

          {/* Share watermark — owner directive 2026-12-21. Small,
              positioned at the card's bottom edge so any screenshot
              share of the card also captures the brand URL. Always
              visible (not just at share time) because that's the only
              way to guarantee a screenshot contains it; the visual
              cost is a single line of grey 8px text. */}
          <div
            aria-hidden
            className="absolute bottom-2 inset-x-0 text-center pointer-events-none select-none"
          >
            <span className="text-[9px] font-semibold tracking-[0.18em] text-black/50 uppercase">
              asknexapp.com
            </span>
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
            <HeartIcon filled={hasHeart} className="w-5 h-5 text-red-700" />
          </ReactionButton>

          <ReactionButton
            label={hasSmile ? 'Remove smile' : 'Smile'}
            active={hasSmile}
            onClick={() => onToggle('smile')}
            disabled={reactionPending}
          >
            <SmileIcon filled={hasSmile} className="w-5 h-5 text-yellow-400" />
          </ReactionButton>

          <ReactionButton
            label={shareLabel}
            active={shareState !== 'idle'}
            onClick={onShare}
          >
            <ShareIcon className="w-5 h-5 text-orange-500" />
            <span className="text-[11px] font-semibold text-orange-500">{shareLabel}</span>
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

/**
 * CountdownRing — decorative top-right indicator that replaces the old
 * close button (owner directive 2026-12-21). Two concentric circles in
 * an SVG: a dim rail and an animated progress stroke whose
 * `stroke-dashoffset` transitions from 0 (full ring showing) to the
 * circumference (empty) over the dwell duration. The numeric seconds
 * readout is overlaid in the centre and is driven by the parent's
 * once-per-second tick. Everything is `aria-hidden` because the auto-
 * close is the source of truth; the ring is a visual hint, not an
 * interactive control.
 */
function CountdownRing({
  durationMs,
  secondsLeft,
  running,
}: {
  durationMs: number;
  secondsLeft: number;
  running: boolean;
}) {
  // SVG geometry — radius 13 inside a 32×32 box leaves a 2.5px stroke
  // margin so the rim doesn't clip when rotated. Circumference is used
  // as the strokeDasharray so the full ring = 1 revolution of "progress".
  const RADIUS = 13;
  const CIRC = 2 * Math.PI * RADIUS;
  return (
    <span
      aria-hidden
      className="relative w-8 h-8 inline-grid place-items-center"
    >
      <svg
        className="absolute inset-0 -rotate-90"
        viewBox="0 0 32 32"
        width="32"
        height="32"
      >
        {/* Rail — faint white track so the drain reads even on the
            warm orange background. */}
        <circle
          cx="16"
          cy="16"
          r={RADIUS}
          fill="none"
          stroke="rgba(255,255,255,0.22)"
          strokeWidth="2.5"
        />
        {/* Progress stroke — starts fully drawn (offset 0), transitions
            to empty (offset = CIRC) over `durationMs`. `running` gates
            the transition so the pre-entrance state doesn't animate. */}
        <circle
          cx="16"
          cy="16"
          r={RADIUS}
          fill="none"
          stroke="#FF8A2E"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeDasharray={CIRC}
          strokeDashoffset={running ? CIRC : 0}
          style={{
            transition: running ? `stroke-dashoffset ${durationMs}ms linear` : 'none',
          }}
        />
      </svg>
      <span className="relative text-[11px] font-bold text-white leading-none">
        {Math.max(1, secondsLeft)}
      </span>
    </span>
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
