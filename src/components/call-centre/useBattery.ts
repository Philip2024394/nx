/**
 * useBattery — honest, feature-detected Battery Status API hook.
 *
 * Sealed constraint (`project_nx_phone_intelligence_centre_launch2.md`,
 * 2026-12-31): the Battery API is Chromium-only; iOS Safari and modern
 * Firefox do NOT expose it. We MUST render `Unavailable` on
 * unsupported browsers — never interpolate, never estimate.
 *
 * Status values:
 *   - `loading`     — pre-mount / promise in-flight (prevents SSR mismatch)
 *   - `unsupported` — `navigator.getBattery` is not a function
 *   - `error`       — the promise rejected (treated as unavailable)
 *   - `ready`       — real value, subscribed to level/charging changes
 *
 * The hook cleans up its `levelchange` / `chargingchange` listeners on
 * unmount and guards against setState-after-unmount via a `cancelled`
 * flag.
 */
import { useEffect, useState } from 'react';

export type BatteryStatus =
  | { status: 'loading' }
  | { status: 'unsupported' }
  | { status: 'error' }
  | { status: 'ready'; level: number; charging: boolean };

type BatteryManager = {
  level: number;
  charging: boolean;
  addEventListener: (event: string, handler: () => void) => void;
  removeEventListener: (event: string, handler: () => void) => void;
};

type NavigatorWithBattery = Navigator & {
  getBattery?: () => Promise<BatteryManager>;
};

export function useBattery(): BatteryStatus {
  const [state, setState] = useState<BatteryStatus>({ status: 'loading' });

  useEffect(() => {
    if (typeof navigator === 'undefined') {
      setState({ status: 'unsupported' });
      return;
    }
    const nav = navigator as NavigatorWithBattery;
    if (typeof nav.getBattery !== 'function') {
      setState({ status: 'unsupported' });
      return;
    }

    let cancelled = false;
    let manager: BatteryManager | null = null;

    const publish = () => {
      if (!manager || cancelled) return;
      setState({
        status: 'ready',
        level: manager.level,
        charging: manager.charging,
      });
    };

    nav.getBattery()
      .then((m) => {
        if (cancelled) return;
        manager = m;
        m.addEventListener('levelchange', publish);
        m.addEventListener('chargingchange', publish);
        publish();
      })
      .catch(() => {
        if (!cancelled) setState({ status: 'error' });
      });

    return () => {
      cancelled = true;
      if (manager) {
        manager.removeEventListener('levelchange', publish);
        manager.removeEventListener('chargingchange', publish);
      }
    };
  }, []);

  return state;
}
