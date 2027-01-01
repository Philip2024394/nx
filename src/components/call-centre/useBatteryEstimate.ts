/**
 * useCallDiagnostics — battery + measured-drain estimate for Call
 * Centre voice/video surfaces.
 *
 * Sealed constraints (`project_nx_phone_intelligence_centre_launch2.md`,
 * 2026-12-31 amendment):
 *   • Measurement only — NEVER a static formula.
 *   • Separate per mode (voice/video) within a call — samples reset
 *     when the caller switches modes.
 *   • `Learning…` until ≥ 2 min elapsed AND ≥ 0.5% drop observed.
 *   • `Unavailable` where Battery API is absent (iOS Safari + Firefox).
 *   • Charging state invalidates the measurement window; samples
 *     reset on charging-start and re-accumulate on charging-stop.
 *   • Within-call only — cross-call drain history is not persisted
 *     in this pass (separate owner decision needed).
 */
import { useEffect, useMemo, useState } from 'react';
import { useBattery, type BatteryStatus } from './useBattery.ts';

export type CallMode = 'voice' | 'video';

export type EstimateStatus =
  | { status: 'unsupported' }
  | { status: 'idle' }
  | { status: 'charging' }
  | { status: 'learning'; measuredMinutes: number; samples: number }
  | {
      status: 'ready';
      minutesRemaining: number;
      drainPercentPerHour: number;
      measuredMinutes: number;
      samples: number;
    };

export interface CallDiagnostics {
  battery: BatteryStatus;
  estimate: EstimateStatus;
}

export interface DrainSample {
  t: number; // epoch ms
  level: number; // 0..1
}

const MIN_MEASURED_MS = 2 * 60 * 1000; // 2 minutes
const MIN_DROP = 0.005; // 0.5 percentage points
const SAMPLE_INTERVAL_MS = 15_000;
const MIN_SAMPLE_GAP_MS = 5_000;

/**
 * Pure computation — decoupled from React so it can be unit tested
 * with deterministic sample sequences.
 *
 * @param samples  Ordered sample buffer for the current (mode, session).
 * @param battery  Current battery status.
 * @param opts     Active flag + mode. When inactive, returns `idle`.
 */
export function computeEstimate(
  samples: readonly DrainSample[],
  battery: BatteryStatus,
  opts: { active: boolean; mode: CallMode | null; now?: number },
): EstimateStatus {
  if (battery.status === 'unsupported' || battery.status === 'error') {
    return { status: 'unsupported' };
  }
  if (battery.status === 'loading') return { status: 'idle' };
  if (!opts.active || opts.mode === null) return { status: 'idle' };
  if (battery.charging) return { status: 'charging' };

  const now = opts.now ?? Date.now();

  if (samples.length < 2) {
    return { status: 'learning', measuredMinutes: 0, samples: samples.length };
  }

  const first = samples[0]!;
  const last = samples[samples.length - 1]!;
  const elapsedMs = Math.max(0, last.t - first.t);
  const elapsedMin = elapsedMs / 60_000;
  const drop = first.level - last.level; // positive when discharging

  if (elapsedMs < MIN_MEASURED_MS || drop < MIN_DROP || elapsedMin <= 0) {
    return {
      status: 'learning',
      measuredMinutes: elapsedMin,
      samples: samples.length,
    };
  }

  // Project from the CURRENT level (battery.level), not from `last.level`,
  // because battery may have ticked further since the last recorded sample.
  const drainPerMin = drop / elapsedMin;
  const drainPercentPerHour = drainPerMin * 60 * 100;
  const currentLevel = battery.level;
  const minutesRemaining = Math.max(0, Math.floor(currentLevel / drainPerMin));

  // Suppress spurious "ready" if the current reading contradicts the
  // trend (e.g., battery jumped up without a chargingchange event).
  if (currentLevel > first.level) {
    return { status: 'learning', measuredMinutes: elapsedMin, samples: samples.length };
  }

  return {
    status: 'ready',
    minutesRemaining,
    drainPercentPerHour,
    measuredMinutes: elapsedMin,
    samples: samples.length,
  };
}

/**
 * Format minutes as `~Xm`, `~Xh Ym` honestly. Rounds minutes
 * remaining down to a 5-minute bucket above an hour to signal
 * measurement uncertainty.
 */
export function formatMinutesRemaining(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes < 0) return '—';
  if (minutes < 1) return '<1m';
  if (minutes < 60) return `~${Math.max(1, Math.floor(minutes))}m`;
  const bucketed = Math.floor(minutes / 5) * 5;
  const h = Math.floor(bucketed / 60);
  const m = bucketed % 60;
  return m === 0 ? `~${h}h` : `~${h}h ${m}m`;
}

/**
 * React hook. Accumulates drain samples while `active && mode !== null`
 * and emits a derived `estimate` per `computeEstimate`. Resets on
 * mode change, call end, and charging transitions.
 */
export function useCallDiagnostics(opts: {
  active: boolean;
  mode: CallMode | null;
}): CallDiagnostics {
  const battery = useBattery();
  const [samples, setSamples] = useState<DrainSample[]>([]);

  // Extract stable scalars for effect deps (discriminated-union-safe).
  const batteryReady = battery.status === 'ready';
  const batteryLevel = batteryReady ? battery.level : null;
  const batteryCharging = batteryReady ? battery.charging : null;

  // Reset whenever the measurement window becomes invalid:
  //   - call ended         (active → false)
  //   - mode changed       (voice ↔ video)
  //   - charging started   (batteryCharging true)
  //   - battery capability gained/lost (status transitions)
  useEffect(() => {
    setSamples([]);
  }, [opts.active, opts.mode, batteryCharging, batteryReady]);

  // Record a sample on every level change while valid.
  useEffect(() => {
    if (!opts.active || opts.mode === null) return;
    if (!batteryReady || batteryLevel === null) return;
    if (batteryCharging) return;
    setSamples((prev) => {
      const t = Date.now();
      if (prev.length > 0 && t - prev[prev.length - 1]!.t < MIN_SAMPLE_GAP_MS) {
        return prev;
      }
      return [...prev, { t, level: batteryLevel }];
    });
  }, [opts.active, opts.mode, batteryReady, batteryLevel, batteryCharging]);

  // Fallback interval — levelchange is infrequent (per-percent), so
  // we poll every 15 s to ensure the "2-minute elapsed" clock keeps
  // moving even on devices that fire few events.
  useEffect(() => {
    if (!opts.active || opts.mode === null) return;
    if (!batteryReady || batteryCharging) return;
    const id = setInterval(() => {
      setSamples((prev) => {
        const t = Date.now();
        if (prev.length > 0 && t - prev[prev.length - 1]!.t < MIN_SAMPLE_GAP_MS) {
          return prev;
        }
        if (batteryLevel === null) return prev;
        return [...prev, { t, level: batteryLevel }];
      });
    }, SAMPLE_INTERVAL_MS);
    return () => clearInterval(id);
  }, [opts.active, opts.mode, batteryReady, batteryLevel, batteryCharging]);

  const estimate = useMemo(
    () => computeEstimate(samples, battery, { active: opts.active, mode: opts.mode }),
    [samples, battery, opts.active, opts.mode],
  );

  return { battery, estimate };
}
