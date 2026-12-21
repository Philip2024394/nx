/**
 * NEX root error boundary.
 *
 * Catches errors that escape even the root layout (e.g. provider
 * crashes, app-shell render failures). Next.js requires this file to
 * render its own `<html><body>` because the root layout may itself be
 * broken.
 *
 * Owner directive 2026-12-21: never surface raw stack traces or
 * default Next.js error pages. This screen is intentionally minimal
 * so it renders even if styling fails.
 */
'use client';
import { useEffect, useMemo } from 'react';

export default function GlobalError({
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
          fatal: true,
          location:
            typeof window !== 'undefined' ? window.location.pathname : null,
        }),
      });
    } catch {
      // swallow
    }
  }, [correlationId, error]);

  return (
    <html lang="en">
      <body
        style={{
          fontFamily:
            'system-ui, -apple-system, Segoe UI, Roboto, sans-serif',
          margin: 0,
          padding: 0,
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#ffffff',
          color: '#111827',
        }}
      >
        <main
          style={{
            maxWidth: '360px',
            width: '100%',
            padding: '24px',
            textAlign: 'center',
          }}
        >
          <div
            aria-hidden
            style={{
              margin: '0 auto',
              width: '56px',
              height: '56px',
              borderRadius: '9999px',
              background: '#f3f4f6',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '28px',
            }}
          >
            ⚠
          </div>
          <h1
            style={{
              marginTop: '16px',
              fontSize: '18px',
              fontWeight: 600,
            }}
          >
            NEX ran into a problem
          </h1>
          <p
            style={{
              marginTop: '8px',
              fontSize: '14px',
              color: '#4b5563',
              lineHeight: 1.5,
            }}
          >
            We&apos;ve recorded the error and the NEX team will see it. Try
            reloading — if the issue continues, come back shortly.
          </p>
          <button
            type="button"
            onClick={() => reset()}
            style={{
              marginTop: '20px',
              width: '100%',
              padding: '10px 16px',
              background: '#111827',
              color: 'white',
              border: 'none',
              borderRadius: '6px',
              fontSize: '14px',
              fontWeight: 500,
              cursor: 'pointer',
            }}
          >
            Reload
          </button>
          <p
            style={{
              marginTop: '20px',
              fontSize: '11px',
              color: '#9ca3af',
            }}
          >
            Reference: <code>{correlationId}</code>
          </p>
        </main>
      </body>
    </html>
  );
}
