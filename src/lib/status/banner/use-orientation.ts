/**
 * NEX Banner Studio — orientation hooks (owner direction 2026-12-21,
 * Stage 1 addendum).
 *
 * Owner-approved orientation UX:
 *   • Keep portrait editing fully supported.
 *   • Suggest (never force) landscape when editing Facebook or
 *     Instagram formats, via a dismissible pill.
 *   • Never call `screen.orientation.lock()` — the user's device
 *     setting is authoritative.
 *
 * Both hooks are SSR-safe and dependency-free.
 */

import { useEffect, useState } from 'react';

export type Orientation = 'portrait' | 'landscape';

/**
 * Tracks `(orientation: landscape)` via `matchMedia`. Returns
 * `'portrait'` on the server and before mount so hydration is stable;
 * updates on the first client effect and on every subsequent change.
 */
export function useOrientation(): Orientation {
  const [orientation, setOrientation] = useState<Orientation>('portrait');

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(orientation: landscape)');
    const apply = (match: boolean) => setOrientation(match ? 'landscape' : 'portrait');
    apply(mq.matches);
    const listener = (e: MediaQueryListEvent) => apply(e.matches);
    // Some older browsers only expose `addListener`; `addEventListener`
    // is the modern path. Both are no-ops after component unmount.
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', listener);
      return () => mq.removeEventListener('change', listener);
    }
    // Fallback for very old Safari.
    mq.addListener(listener);
    return () => mq.removeListener(listener);
  }, []);

  return orientation;
}

/* ------------------------------------------------------------------ */
/* Landscape hint dismissal (session-scoped)                           */
/* ------------------------------------------------------------------ */

const DISMISS_KEY = 'nx.banner.landscapeHintDismissed';

function readDismissal(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.sessionStorage.getItem(DISMISS_KEY) === '1';
  } catch {
    // Private browsing / storage blocked — treat as not dismissed.
    return false;
  }
}

/**
 * Session-scoped dismissal for the landscape hint. Returns a tuple
 * `[dismissed, dismiss]`. `dismiss()` writes the sessionStorage flag
 * so the hint stays hidden until the tab is closed.
 */
export function useLandscapeHintDismissed(): [boolean, () => void] {
  const [dismissed, setDismissed] = useState<boolean>(false);

  useEffect(() => {
    setDismissed(readDismissal());
  }, []);

  const dismiss = () => {
    setDismissed(true);
    if (typeof window === 'undefined') return;
    try {
      window.sessionStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // ignore — in-memory state alone is enough for this session.
    }
  };

  return [dismissed, dismiss];
}
