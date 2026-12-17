'use client';
/**
 * ContactsUnreadDot — discreet badge for the Contacts icon.
 *
 * Renders nothing when there are zero incoming pending contact requests;
 * a small orange dot when one or more are waiting. No count number, no
 * animation — the point is awareness, not pressure.
 *
 * Owns its own lightweight polling (mount + window-focus + 45s interval)
 * so any button can drop it in without wiring. Supports a `refreshKey`
 * so parents (e.g. the drawer host) can force an immediate refetch after
 * the user accepts / declines inside the drawer.
 */
import { useEffect, useRef, useState } from 'react';

const POLL_MS = 45_000;

interface Props {
  /** Increment to force an immediate refetch (e.g. after closing the drawer). */
  refreshKey?: number;
  /** Position override — defaults to the top-right corner. */
  className?: string;
}

export default function ContactsUnreadDot({ refreshKey = 0, className }: Props) {
  const [count, setCount] = useState(0);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function fetchCount() {
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      try {
        const r = await fetch('/api/contacts/unread', {
          credentials: 'include',
          signal: ctrl.signal,
          cache: 'no-store',
        });
        if (!r.ok) return;
        const data = (await r.json()) as { incoming?: number };
        if (!cancelled) setCount(data.incoming ?? 0);
      } catch {
        // Network blips are silent — we'll just try again on the next tick.
      }
    }

    void fetchCount();
    const interval = setInterval(fetchCount, POLL_MS);
    const onFocus = () => { void fetchCount(); };
    window.addEventListener('focus', onFocus);

    return () => {
      cancelled = true;
      abortRef.current?.abort();
      clearInterval(interval);
      window.removeEventListener('focus', onFocus);
    };
  }, [refreshKey]);

  if (count === 0) return null;
  return (
    <span
      aria-label={`${count} new contact request${count === 1 ? '' : 's'}`}
      className={
        className ??
        'absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-brand-500 ring-2 ring-white'
      }
    />
  );
}
