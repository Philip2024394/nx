'use client';
/**
 * NotificationsUnreadPill — the red unread-count badge shown next to
 * the Notifications icon in the GlobalFooter and in the Notifications
 * Centre header.
 *
 * Owner decision (this task): a prominent red pill that
 *   • renders nothing at count 0;
 *   • shows the numeric count when count > 0;
 *   • shows "99+" above 99;
 *   • uses red background + white text for unmistakable visibility;
 *   • stays synchronised everywhere it is rendered.
 *
 * Synchronisation strategy: this component polls
 * `/api/notifications/summary` (the one authoritative source) every
 * 30s, on mount, and on window focus. It additionally listens for the
 * custom DOM event `nx:notifications-refresh` — any page that changes
 * unread state (mark-all-as-read, mark-one, accept/decline a contact
 * request) fires that event, and every mounted pill refetches
 * immediately. Two renders on the same page share the same poll
 * schedule but never drift because they fetch against the same
 * server source.
 *
 * Silent network behaviour: transient fetch failures are swallowed;
 * the previous known count stays on screen. The pill never displays
 * a fabricated number (spec §7, owner decision §3). If the first
 * fetch after mount fails the pill stays hidden (count=0 default)
 * rather than flashing a guessed badge.
 */
import { useEffect, useRef, useState } from 'react';

const POLL_MS = 30_000;

/** Event any page can dispatch to force every mounted pill to refetch. */
export const NOTIFICATIONS_REFRESH_EVENT = 'nx:notifications-refresh';

export function dispatchNotificationsRefresh(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(NOTIFICATIONS_REFRESH_EVENT));
}

interface SummaryResponse {
  unreadMessages?: number;
  pendingContactRequests?: number;
  total?: number;
}

interface Props {
  /**
   * Visual variant.
   *   • `footer` — small pill sized for the bottom-nav tab icon.
   *   • `header` — larger pill for the Notifications Centre H1.
   */
  variant?: 'footer' | 'header';
  /** Extra classes (positioning overrides, etc). */
  className?: string;
}

function formatCount(n: number): string {
  if (n > 99) return '99+';
  return String(n);
}

export default function NotificationsUnreadPill({
  variant = 'footer',
  className,
}: Props) {
  const [count, setCount] = useState(0);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function fetchCount() {
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      try {
        const r = await fetch('/api/notifications/summary', {
          credentials: 'include',
          cache: 'no-store',
          signal: ctrl.signal,
        });
        if (!r.ok) return;
        const data = (await r.json()) as SummaryResponse;
        if (cancelled) return;
        const next = typeof data.total === 'number' ? data.total : 0;
        setCount(Math.max(0, Math.floor(next)));
      } catch {
        // Network blips stay silent; keep the last known count.
      }
    }

    void fetchCount();
    const interval = setInterval(fetchCount, POLL_MS);
    const onFocus = () => { void fetchCount(); };
    const onRefresh = () => { void fetchCount(); };
    window.addEventListener('focus', onFocus);
    window.addEventListener(NOTIFICATIONS_REFRESH_EVENT, onRefresh);

    return () => {
      cancelled = true;
      abortRef.current?.abort();
      clearInterval(interval);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener(NOTIFICATIONS_REFRESH_EVENT, onRefresh);
    };
  }, []);

  if (count === 0) return null;

  const label = `${count} unread notification${count === 1 ? '' : 's'}`;
  const text = formatCount(count);

  if (variant === 'header') {
    return (
      <span
        aria-label={label}
        className={
          className ??
          'inline-flex items-center justify-center min-w-[24px] h-6 px-2 rounded-full bg-red-600 text-white text-xs font-bold leading-none tabular-nums shadow-[0_1px_4px_rgba(220,38,38,0.5)]'
        }
      >
        {text}
      </span>
    );
  }

  // footer variant — compact pill anchored to the top-right of the
  // icon slot. Parent must be `relative`. Slightly taller than wide
  // for single digits (shape stays a pill, not a circle) so "99+"
  // fits without reshaping.
  return (
    <span
      aria-label={label}
      className={
        className ??
        'absolute -top-1 -right-2 inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold leading-none tabular-nums ring-2 ring-black/60 shadow-[0_1px_3px_rgba(0,0,0,0.6)]'
      }
    >
      {text}
    </span>
  );
}
