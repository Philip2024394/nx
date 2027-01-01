'use client';
/**
 * LowBatteryBanner — factual low-battery notification shown INSIDE an
 * active call stage (voice or video).
 *
 * Owner seal (PIC Launch-2 → Launch-1 carve-out, 2026-12-31):
 *   • Fires at ≤ 20% WHEN NOT CHARGING.
 *   • Suggestions are user-actions (Power Saver, brightness, switch to
 *     voice) — NEVER phrased as something NEX will do. The web
 *     platform has no API to enable Power Saver or dim the screen,
 *     so copy MUST NOT imply NEX can.
 *   • Any numeric "time remaining" is only shown when the hook has a
 *     *measured* estimate (`estimate.status === 'ready'`). Otherwise
 *     the banner omits the number entirely.
 *   • Dismissible, but the component is driven by props — the parent
 *     controls when the banner re-mounts (e.g., on a new call), which
 *     is when `dismissed` resets.
 *   • Passive: setState / render only. Does not touch the MediaStream,
 *     does not raise errors, does not alter call lifecycle.
 *
 * Mode copy is tuned so the "switch from video to voice" suggestion
 * only appears on a video call (switching voice→voice is nonsense).
 */
import { useState } from 'react';
import type { BatteryStatus } from './useBattery';
import { formatMinutesRemaining, type EstimateStatus, type CallMode } from './useBatteryEstimate';

interface Props {
  battery: BatteryStatus;
  estimate: EstimateStatus;
  callMode: CallMode;
  /** Low-battery threshold (0..1). Default 0.20 per sealed spec. */
  threshold?: number;
}

export default function LowBatteryBanner({
  battery,
  estimate,
  callMode,
  threshold = 0.2,
}: Props) {
  const [dismissed, setDismissed] = useState(false);

  // Visibility gate — only fire with a verified Battery API reading,
  // not plugged in, and at-or-below threshold. All other states (iOS
  // unsupported, loading, charging) stay silent — honest.
  if (dismissed) return null;
  if (battery.status !== 'ready') return null;
  if (battery.charging) return null;
  if (battery.level > threshold) return null;

  const pct = Math.round(battery.level * 100);

  // Only surface a numeric projection when it is a MEASURED estimate.
  // `learning` / `charging` / `unsupported` → no number in the banner.
  const measuredTail =
    estimate.status === 'ready'
      ? ` At current drain, ${formatMinutesRemaining(estimate.minutesRemaining)} remain.`
      : '';

  const suggestions = [
    'turn on Power Saver',
    'reduce screen brightness',
    callMode === 'video' ? 'switch from video to voice' : null,
  ].filter((s): s is string => s !== null);

  // Build an Oxford-style comma list ending with "or".
  const suggestionText =
    suggestions.length <= 2
      ? suggestions.join(' or ')
      : suggestions.slice(0, -1).join(', ') + ', or ' + suggestions[suggestions.length - 1];

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={`Battery low at ${pct} percent`}
      className={
        'mx-3 my-2 flex items-start gap-3 rounded-2xl border-2 border-brand-500/80 ' +
        'bg-gradient-to-b from-ink-700 via-ink-800 to-black px-3.5 py-3 text-white ' +
        'shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_3px_10px_rgba(255,114,0,0.3)]'
      }
    >
      <span
        aria-hidden
        className="w-9 h-9 shrink-0 grid place-items-center rounded-xl bg-black/50 ring-1 ring-brand-500/40 text-brand-500 drop-shadow-[0_1px_2px_rgba(255,114,0,0.4)]"
      >
        <svg
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M12 3L2 20h20L12 3z" />
          <line x1="12" y1="10" x2="12" y2="14" />
          <circle cx="12" cy="17" r="0.6" fill="currentColor" />
        </svg>
      </span>

      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <div className="text-[13px] font-bold tracking-tight leading-tight">
          Battery running low — {pct}%
        </div>
        <div className="text-[11.5px] leading-snug text-ink-200">
          Your battery may not last through this call.{measuredTail}
        </div>
        <div className="text-[11.5px] leading-snug text-ink-300">
          Consider {suggestionText}.
        </div>
      </div>

      <button
        type="button"
        onClick={() => setDismissed(true)}
        aria-label="Dismiss low battery notice"
        title="Dismiss"
        className="shrink-0 grid h-7 w-7 place-items-center rounded-full bg-black/55 text-white/85 ring-1 ring-brand-500/30 hover:bg-black/75 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60"
      >
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden
        >
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </button>
    </div>
  );
}
