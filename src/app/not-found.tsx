/**
 * App-router 404 — explicit page so OpenNext's static entry collector
 * resolves `/_not-found`. Added 2026-12-28 as part of the Cloudflare
 * Workers launch bundle; `next build` alone resolved the synthetic
 * entry, but `opennextjs-cloudflare build` requires a real page.
 *
 * `dynamic` export intentionally omitted (2026-12-29 build fix).
 * Next 15.5.x page-data collector emits
 *   "Invariant: no direct app page entry found for /_not-found"
 * when a root not-found carries an explicit `force-static` AND the
 * app also contains nested `not-found.tsx` under `/[slug]` and `/hq`.
 * Letting Next infer static rendering resolves the invariant and
 * preserves the static emission (the file has no runtime inputs).
 */
import Link from 'next/link';

export default function NotFound(): React.ReactElement {
  return (
    <main
      style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '32px',
        textAlign: 'center',
        gap: '12px',
        background: '#0b0d12',
        color: '#f3f4f6',
        fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto',
      }}
    >
      <h1 style={{ fontSize: '28px', fontWeight: 600, margin: 0 }}>Page not found</h1>
      <p style={{ margin: 0, opacity: 0.7, maxWidth: '36ch' }}>
        The page you asked for isn&apos;t here. Check the link, or head back to NEX.
      </p>
      <Link
        href="/"
        style={{
          marginTop: '8px',
          padding: '10px 18px',
          borderRadius: '9999px',
          background: '#60a5fa',
          color: '#0b0d12',
          textDecoration: 'none',
          fontWeight: 600,
        }}
      >
        Return home
      </Link>
    </main>
  );
}
