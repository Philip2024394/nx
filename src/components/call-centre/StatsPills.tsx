'use client';
/**
 * StatsPills — honest stat pills for the Call Centre:
 *
 *   • Talk time — pure clock arithmetic from `callStartedAt`. No API,
 *     works everywhere. When `callStartedAt` is null the pill shows
 *     `—:—` muted (no fabricated history, no "estimated" value).
 *   • Battery  — real value on Chromium (`navigator.getBattery`).
 *     On iOS Safari + modern Firefox the API is absent, so the pill
 *     renders the literal word `Unavailable` with a `title` tooltip
 *     explaining why. NEVER interpolated. NEVER estimated.
 *   • Call time left — OPTIONAL, only rendered when a parent passes a
 *     measured `estimate` from `useCallDiagnostics`. Shows:
 *       - `Learning…`   while <2 min elapsed OR <0.5% drop observed
 *       - `Charging`    while the device is plugged in
 *       - `Unavailable` when the Battery API is absent
 *       - `~Xm` / `~Xh Ym` when ≥2 min AND ≥0.5% drop measured
 *     Separate voice / video measurement is the HOOK's responsibility
 *     (samples reset on mode change); this pill just reflects state.
 *
 * The seal (PIC Launch-2 → Launch-1 carve-out, 2026-12-31) explicitly
 * forbids battery-% × guessed-mW interpolation as an estimate. The
 * measured path is permitted because the `Learning…` and `Unavailable`
 * states refuse to invent a number.
 *
 * Visual language matches the NEX Directory tile — 2px brand rim,
 * tinted-black gradient, orange icon chip, orange ambient glow.
 */
import { useEffect, useState } from 'react';
import { useBattery, type BatteryStatus } from './useBattery';
import { formatMinutesRemaining, type EstimateStatus } from './useBatteryEstimate';

interface Props {
  /** Epoch-ms when the current call went live, or null if no active call. */
  callStartedAt: number | null;
  /** Compact variant for tight budgets (CallStageClient header). */
  compact?: boolean;
  /**
   * Optional externally-supplied battery status. When provided, the
   * pill reflects this instead of calling `useBattery` internally — so
   * the parent and the pills share one subscription (one `levelchange`
   * event stream, one truth). When omitted, the pill subscribes on
   * its own (used by MenuView where no estimate is needed).
   */
  battery?: BatteryStatus;
  /**
   * Optional measured call-time estimate. When provided and not
   * `idle`, renders a third "Call time left" pill. Honest states
   * (`learning` / `charging` / `unsupported`) are shown as-is; a
   * numeric value is only rendered in `ready`.
   */
  estimate?: EstimateStatus;
}

function pad(n: number): string {
  return n < 10 ? '0' + n : String(n);
}

function formatElapsed(startedAt: number | null, _tick: number): string {
  if (startedAt == null) return '—:—';
  const seconds = Math.max(0, Math.floor((Date.now() - startedAt) / 1000));
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

export default function StatsPills({
  callStartedAt,
  compact = false,
  battery: batteryProp,
  estimate,
}: Props) {
  // Share one battery subscription when the parent passes one; otherwise
  // subscribe locally. We intentionally call the hook unconditionally to
  // satisfy the rules of hooks, then ignore the local value when the
  // prop is supplied.
  const localBattery = useBattery();
  const battery = batteryProp ?? localBattery;

  const [tick, setTick] = useState(0);

  // Tick every second only while a call is active. The `_tick` arg to
  // formatElapsed exists solely to make React recompute the string.
  useEffect(() => {
    if (callStartedAt == null) return;
    const id = setInterval(() => setTick((t) => (t + 1) % 3600), 1000);
    return () => clearInterval(id);
  }, [callStartedAt]);

  const talkDisplay = formatElapsed(callStartedAt, tick);
  const talkActive = callStartedAt != null;

  let batteryDisplay: string;
  let batteryTitle: string;
  let batteryActive = false;
  let charging = false;

  switch (battery.status) {
    case 'loading':
      batteryDisplay = '…';
      batteryTitle = 'Reading battery status';
      break;
    case 'unsupported':
      batteryDisplay = 'Unavailable';
      batteryTitle =
        'Battery Status API is not supported on this browser (iOS Safari and modern Firefox do not expose it). Shown on Chromium-based browsers only.';
      break;
    case 'error':
      batteryDisplay = 'Unavailable';
      batteryTitle = 'Battery status could not be read on this device.';
      break;
    case 'ready': {
      const pct = Math.round(battery.level * 100);
      batteryDisplay = `${pct}%`;
      charging = battery.charging;
      batteryTitle = charging ? `Battery ${pct}% · charging` : `Battery ${pct}%`;
      batteryActive = true;
      break;
    }
  }

  // Resolve the optional "Call time left" pill. Render only when a
  // measured estimate is in play (idle collapses the pill completely
  // so MenuView keeps its 2-pill row).
  let remainingDisplay: string | null = null;
  let remainingTitle = '';
  let remainingActive = false;
  if (estimate && estimate.status !== 'idle') {
    switch (estimate.status) {
      case 'unsupported':
        remainingDisplay = 'Unavailable';
        remainingTitle =
          'Call-time estimate requires the Battery Status API, which is not supported on iOS Safari / modern Firefox.';
        break;
      case 'charging':
        remainingDisplay = 'Charging';
        remainingTitle =
          'Battery is charging — measured drain estimate pauses while plugged in and resumes once unplugged.';
        break;
      case 'learning':
        remainingDisplay = 'Learning…';
        remainingTitle = `Measuring battery drain — need ≥2 minutes elapsed and ≥0.5% drop (current ${estimate.measuredMinutes.toFixed(1)} min, ${estimate.samples} samples).`;
        remainingActive = true;
        break;
      case 'ready':
        remainingDisplay = formatMinutesRemaining(estimate.minutesRemaining);
        remainingTitle = `Based on measured drain ${estimate.drainPercentPerHour.toFixed(1)}%/hr over ${estimate.measuredMinutes.toFixed(1)} min — not a device-model prediction.`;
        remainingActive = true;
        break;
    }
  }

  const rowClass = compact ? 'flex gap-2' : 'flex gap-2 px-1';
  const pillBase =
    'flex flex-1 min-w-0 items-center gap-2 rounded-xl border-2 border-brand-500/80 ' +
    'bg-gradient-to-b from-ink-700 via-ink-800 to-black ' +
    (compact ? 'px-2 py-1 ' : 'px-2.5 py-1.5 ') +
    'shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_2px_8px_rgba(255,114,0,0.18)]';
  const chipBase =
    (compact ? 'w-6 h-6 ' : 'w-7 h-7 ') +
    'shrink-0 grid place-items-center rounded-lg bg-black/55 ring-1 ring-brand-500/40 text-brand-500';
  const labelClass =
    (compact ? 'text-[8.5px] ' : 'text-[9px] ') +
    'uppercase tracking-wider text-ink-400 leading-tight';
  const valueBase =
    (compact ? 'text-[12.5px] ' : 'text-sm ') +
    'font-bold leading-tight tabular-nums';

  return (
    <div className={rowClass} role="status" aria-label="Call statistics">
      <div className={pillBase} title={talkActive ? 'Live call duration' : 'No active call'}>
        <span aria-hidden className={chipBase}>
          <svg
            width={compact ? '14' : '16'}
            height={compact ? '14' : '16'}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <circle cx="12" cy="12" r="9" />
            <path d="M12 7.5v5l3 2" />
          </svg>
        </span>
        <span className="flex min-w-0 flex-col">
          <span className={labelClass}>Talk time</span>
          <span
            aria-label={talkActive ? `Talk time ${talkDisplay}` : 'No active call'}
            className={valueBase + ' ' + (talkActive ? 'text-white' : 'text-ink-500')}
          >
            {talkDisplay}
          </span>
        </span>
      </div>

      <div className={pillBase} title={batteryTitle}>
        <span aria-hidden className={chipBase}>
          {charging ? (
            <svg
              width={compact ? '14' : '16'}
              height={compact ? '14' : '16'}
              viewBox="0 0 24 24"
              fill="currentColor"
            >
              <path d="M13 2 4 14h6l-1 8 10-13h-6l1-7z" />
            </svg>
          ) : (
            <svg
              width={compact ? '16' : '18'}
              height={compact ? '16' : '18'}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect x="2" y="7.5" width="16" height="9" rx="2" />
              <path d="M20 10.5v3" />
              {battery.status === 'ready' && (
                <rect
                  x="3.5"
                  y="9"
                  width={Math.max(1, 13 * battery.level)}
                  height="6"
                  rx="1"
                  fill="currentColor"
                  stroke="none"
                />
              )}
            </svg>
          )}
        </span>
        <span className="flex min-w-0 flex-col">
          <span className={labelClass}>Battery</span>
          <span
            aria-label={`Battery ${batteryDisplay}`}
            className={
              valueBase +
              ' truncate ' +
              (batteryActive ? 'text-white' : 'text-ink-500')
            }
          >
            {batteryDisplay}
          </span>
        </span>
      </div>

      {remainingDisplay !== null && (
        <div className={pillBase} title={remainingTitle}>
          <span aria-hidden className={chipBase}>
            <svg
              width={compact ? '15' : '17'}
              height={compact ? '15' : '17'}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="12" cy="12" r="9" />
              <path d="M12 7v5l4 2" />
              <path d="M19.5 4.5l1.5 1.5" opacity="0.65" />
            </svg>
          </span>
          <span className="flex min-w-0 flex-col">
            <span className={labelClass}>Call time left</span>
            <span
              aria-label={`Estimated call time left: ${remainingDisplay}`}
              className={
                valueBase +
                ' truncate ' +
                (remainingActive && estimate?.status === 'ready'
                  ? 'text-white'
                  : 'text-ink-300')
              }
            >
              {remainingDisplay}
            </span>
          </span>
        </div>
      )}
    </div>
  );
}
