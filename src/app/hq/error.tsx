'use client';
/**
 * HQ-scoped error boundary.
 *
 * Catches unhandled errors inside /hq/* without bouncing the admin to
 * the public NEX fallback. Preserves the HQ dark chrome. Reports to
 * /api/hq/error-report with severity=fatal via the `fatal` flag so it
 * lands in the on-call webhook.
 */
import { useEffect, useMemo } from 'react';
import Link from 'next/link';

export default function HqError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const correlationId = useMemo(
    () => error.digest ?? Math.random().toString(36).slice(2, 12),
    [error.digest],
  );

  useEffect(() => {
    try {
      void fetch('/api/hq/error-report', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          correlationId,
          message: error.message?.slice(0, 200) ?? 'unknown',
          digest: error.digest ?? null,
          location: typeof window !== 'undefined' ? window.location.pathname : null,
          fatal: true,
        }),
      });
    } catch {
      // never block the fallback on telemetry
    }
  }, [correlationId, error]);

  return (
    <div style={{ padding: 32, textAlign: 'center' }}>
      <h1 style={{ fontSize: 20, marginBottom: 8 }}>HQ ran into an error</h1>
      <p style={{ color: '#9ca3af', fontSize: 13, marginBottom: 16 }}>
        The failure is logged with severity fatal and will fire an alert
        if the webhook is configured.
      </p>
      <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
        <button
          onClick={() => reset()}
          style={{
            background: '#111827',
            color: '#e5e7eb',
            border: '1px solid #1f2937',
            padding: '8px 16px',
            borderRadius: 6,
            cursor: 'pointer',
          }}
        >
          Retry
        </button>
        <Link
          href="/hq"
          style={{
            background: 'transparent',
            color: '#9ca3af',
            border: '1px solid #1f2937',
            padding: '8px 16px',
            borderRadius: 6,
            textDecoration: 'none',
          }}
        >
          HQ Overview
        </Link>
      </div>
      <p style={{ marginTop: 16, fontSize: 11, color: '#6b7280' }}>
        Reference: <code style={{ fontFamily: 'monospace' }}>{correlationId}</code>
      </p>
    </div>
  );
}
