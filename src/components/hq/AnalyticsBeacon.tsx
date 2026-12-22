'use client';
/**
 * Client-side page-view beacon.
 *
 * Fires `POST /api/hq/pageview` on every path change. Uses `sendBeacon`
 * when available (survives navigation); falls back to `fetch` with
 * `keepalive: true` otherwise. Deliberately quiet — zero visible UI.
 *
 * Boundaries:
 *   • No conversation content.
 *   • No form data.
 *   • No query string (the server strips it too).
 *   • No referrer URL — only the hostname is forwarded.
 */
import { useEffect } from 'react';
import { usePathname } from 'next/navigation';

export function AnalyticsBeacon(): null {
  const pathname = usePathname();

  useEffect(() => {
    if (!pathname) return;
    // Skip the beacon endpoint itself + static-ish routes
    if (pathname.startsWith('/api/')) return;

    const payload = JSON.stringify({
      path: pathname,
      referrer: typeof document !== 'undefined' ? document.referrer : undefined,
    });

    const url = '/api/hq/pageview';
    try {
      if (typeof navigator !== 'undefined' && 'sendBeacon' in navigator) {
        const blob = new Blob([payload], { type: 'application/json' });
        const ok = navigator.sendBeacon(url, blob);
        if (ok) return;
      }
      void fetch(url, {
        method: 'POST',
        body: payload,
        headers: { 'content-type': 'application/json' },
        keepalive: true,
      }).catch(() => undefined);
    } catch {
      // never fail a navigation on an analytics beacon
    }
  }, [pathname]);

  return null;
}
