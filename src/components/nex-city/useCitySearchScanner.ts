'use client';

/**
 * Shared "NEX City is scanning" signal.
 *
 * Owner directive 2027-01-02 (follow-up to the round submit button
 * restoration): when the visitor submits a product search from the
 * NEX City home command bar, the Explore Nearby button should be
 * overlaid by a brief (~3 s) round orange scanner animation, then
 * the visitor is routed to the product gallery for their query.
 *
 * The command bar and the launcher are mounted as siblings inside a
 * server component (`/nex-city/page.tsx`), so we cannot lift React
 * state above them without converting the page to a client component.
 * Instead we follow the same minimal module-scoped pub/sub used by
 * `useUserLocation` — one value, many listeners, no context plumbing.
 *
 * Honesty (§5/§6): this hook does not invent search results. It only
 * coordinates the visual hand-off between "I just hit submit" and
 * "you are being routed". The actual search destination is owned by
 * the command bar's submitQuery, which retains the same contract as
 * before (no fabricated suggestions, no auto-submit from arrow keys).
 */

import { useEffect, useState } from 'react';

type Listener = (scanning: boolean) => void;

let scanning = false;
let stopTimer: number | null = null;
const listeners = new Set<Listener>();

function emit() {
  for (const l of listeners) l(scanning);
}

/**
 * Begin a bounded scan. The caller is responsible for routing after
 * the same duration; the safety timeout here clears the flag even if
 * the caller crashes or is unmounted mid-delay, so the next visit
 * does not open with a ghost scanner.
 */
export function startCityScan(ms: number = 3000): void {
  if (stopTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(stopTimer);
    stopTimer = null;
  }
  scanning = true;
  emit();
  if (typeof window !== 'undefined') {
    stopTimer = window.setTimeout(() => {
      scanning = false;
      stopTimer = null;
      emit();
    }, ms + 200);
  }
}

/** Force the scan off (used if a surface unmounts before the safety timeout). */
export function stopCityScan(): void {
  if (stopTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(stopTimer);
    stopTimer = null;
  }
  if (scanning) {
    scanning = false;
    emit();
  }
}

/**
 * React hook — subscribes the caller to the scanning flag and
 * re-renders on change. Safe to call from any client component.
 */
export function useCitySearchScanner(): boolean {
  const [v, setV] = useState<boolean>(scanning);
  useEffect(() => {
    const l: Listener = (s) => setV(s);
    listeners.add(l);
    setV(scanning);
    return () => {
      listeners.delete(l);
    };
  }, []);
  return v;
}
