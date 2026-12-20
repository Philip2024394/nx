/**
 * Live-expiry handling for the Status feed.
 *
 * Owner directive (2026-12-20): a contact's status that expires while
 * the viewer's NEX app is open must disappear WITHOUT a manual refresh
 * or sign-out. The server stops returning expired rows (sweep + 24h
 * window), but the viewer only re-fetches on mount — so without this
 * module the stale row would linger in UI until the next refresh.
 *
 * Two layers:
 *
 *   1. `pruneExpiredFeed(feed, nowIso)` — a pure, headlessly testable
 *      function that filters out any status whose `expiresAt <= now`
 *      and then drops any group whose status list becomes empty.
 *      Preserves the `isSelf` self-tile group only when it still has
 *      at least one unexpired post (the parent handles the "no own
 *      status" case via the strip's self tile).
 *
 *   2. `useLiveStatusFeed()` — a React hook that composes the Status
 *      HTTP client with:
 *        • an initial fetch of feed + contacts,
 *        • a next-expiry setTimeout chain that re-prunes exactly once
 *          per boundary (not a polling loop),
 *        • a visibilitychange/focus listener that triggers a
 *          background refetch so the client re-syncs with server
 *          truth when the tab comes back.
 *
 * The hook deliberately keeps the server-fetched feed verbatim and
 * exposes a derived `prunedFeed` so callers can render against live
 * state. This separation makes the prune behaviour unit-testable
 * without rendering any React.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  listStatusContacts,
  listStatusFeed,
  type StatusContactRow,
  type StatusFeed,
} from './client';
import { msToNextExpiry, pruneExpiredFeed } from './live-prune';

export { msToNextExpiry, pruneExpiredFeed };

export type LiveStatusFeed = {
  feed: StatusFeed | null;
  prunedFeed: StatusFeed | null;
  contacts: StatusContactRow[];
  err: string | null;
  loading: boolean;
  /** Imperative refetch — exposed for a "Refresh" button and for
   *  callers that want to force a re-sync after a create/view round. */
  refresh: () => Promise<void>;
};

export function useLiveStatusFeed(): LiveStatusFeed {
  const [feed, setFeed] = useState<StatusFeed | null>(null);
  const [contacts, setContacts] = useState<StatusContactRow[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  // `tick` is incremented whenever we want the derived `prunedFeed` to
  // re-compute — specifically when a status crosses its expiresAt. The
  // feed itself hasn't changed so we can't key off it; this is the
  // minimal state we need to force a re-render on expiry.
  const [, setTick] = useState<number>(0);
  const expiryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const abortedRef = useRef<boolean>(false);

  const refresh = useCallback(async () => {
    setErr(null);
    const [feedResult, contactsResult] = await Promise.all([
      listStatusFeed(),
      listStatusContacts(),
    ]);
    if (abortedRef.current) return;
    if (!feedResult.ok) {
      setErr(`feed: ${feedResult.status} ${feedResult.code}`);
      setLoading(false);
      return;
    }
    if (!contactsResult.ok) {
      setErr(`contacts: ${contactsResult.status} ${contactsResult.code}`);
      setLoading(false);
      return;
    }
    setFeed(feedResult.data);
    setContacts(contactsResult.data.contacts);
    setLoading(false);
  }, []);

  // Initial fetch + focus / visibility re-sync.
  useEffect(() => {
    abortedRef.current = false;
    void refresh();
    const onVisible = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        void refresh();
      }
    };
    const onFocus = () => {
      void refresh();
    };
    if (typeof window !== 'undefined') {
      document.addEventListener('visibilitychange', onVisible);
      window.addEventListener('focus', onFocus);
    }
    return () => {
      abortedRef.current = true;
      if (typeof window !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisible);
        window.removeEventListener('focus', onFocus);
      }
    };
  }, [refresh]);

  // Next-expiry timer. Fires exactly once per boundary, re-prunes,
  // then re-arms. Not a polling loop.
  useEffect(() => {
    if (!feed) return;
    const now = Date.now();
    const delay = msToNextExpiry(feed, now);
    if (delay === null) return;
    expiryTimer.current = setTimeout(() => {
      // Bump the tick so the derived prunedFeed recomputes for this
      // render, and trigger a background refresh so the server's
      // sweep view reconciles any state we couldn't detect locally
      // (e.g., a deletion by the poster).
      setTick((t) => t + 1);
      void refresh();
    }, delay);
    return () => {
      if (expiryTimer.current) {
        clearTimeout(expiryTimer.current);
        expiryTimer.current = null;
      }
    };
  }, [feed, refresh]);

  const prunedFeed = feed ? pruneExpiredFeed(feed, new Date().toISOString()) : null;

  return { feed, prunedFeed, contacts, err, loading, refresh };
}
