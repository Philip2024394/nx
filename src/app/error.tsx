/**
 * NEX route-segment error boundary.
 *
 * Catches unhandled exceptions thrown anywhere in the app subtree that
 * is NOT the root layout. Pairs with `global-error.tsx` which catches
 * errors that escape the root layout itself.
 *
 * Owner directive 2026-12-21: users must never see a raw stack trace
 * or a Next.js default error page. This screen shows a calm, branded
 * fallback with:
 *   • A short friendly line that acknowledges the failure.
 *   • The correlation id so the HQ log entry can be found quickly.
 *   • A retry button (Next.js provides `reset()`).
 *   • A link back to a safe starting point.
 *
 * This is a client component (required by Next.js app router error
 * boundaries). It does NOT import the server-only logger — the server
 * logger has already recorded the error (via `captureRouteError`) by
 * the time this component is rendered on a server-generated error
 * page; for client-thrown errors we record via a tiny fire-and-forget
 * fetch to `/api/hq/error-report` which the server-side logger owns.
 */
'use client';
import { useEffect, useMemo } from 'react';
import Link from 'next/link';

export default function RouteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  // A stable correlation id for display. Next.js provides `digest`
  // when the error was produced on the server; we use it when present
  // so the HQ log row and the user-visible id match.
  const correlationId = useMemo(
    () => error.digest ?? Math.random().toString(36).slice(2, 12),
    [error.digest],
  );

  useEffect(() => {
    // Best-effort client-side report. Server errors are already in the
    // HQ log via `captureRouteError`; this captures client-only
    // rendering crashes that would otherwise be invisible.
    try {
      void fetch('/api/hq/error-report', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          correlationId,
          message: error.message?.slice(0, 200) ?? 'unknown',
          digest: error.digest ?? null,
          location:
            typeof window !== 'undefined' ? window.location.pathname : null,
        }),
      });
    } catch {
      // never block the fallback on telemetry
    }
  }, [correlationId, error]);

  return (
    <main className="min-h-screen bg-white flex items-center justify-center px-6">
      <div className="max-w-sm w-full text-center">
        <div
          aria-hidden
          className="mx-auto w-14 h-14 rounded-full bg-ink-100 flex items-center justify-center text-2xl text-ink-700"
        >
          ⚠
        </div>
        <h1 className="mt-4 text-xl font-semibold text-ink-900">
          Something went wrong on our side
        </h1>
        <p className="mt-2 text-sm text-ink-600 leading-relaxed">
          We hit an error loading this page. It&apos;s been recorded and the
          NEX team will see it. You can try again, or head back to a safe
          place.
        </p>

        <div className="mt-6 flex flex-col gap-2">
          <button
            type="button"
            onClick={() => reset()}
            className="w-full rounded-md bg-ink-900 text-white py-2 text-sm font-medium hover:bg-ink-800 active:bg-ink-700"
            data-nex-error-retry="true"
          >
            Try again
          </button>
          <Link
            href="/welcome"
            className="w-full rounded-md border border-ink-200 text-ink-700 py-2 text-sm font-medium hover:bg-ink-50"
            data-nex-error-home="true"
          >
            Back to NEX
          </Link>
        </div>

        <p className="mt-6 text-[11px] text-ink-400">
          Reference: <code className="font-mono">{correlationId}</code>
        </p>
      </div>
    </main>
  );
}
