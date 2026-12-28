/**
 * HQ layout — sibling of the public NEX layout.
 *
 * Opaque-404 discipline (owner 2026-12-22 verification):
 *   The HQ chrome (dark background, "NEX HQ" branding, nav links) is a
 *   signal that HQ exists. We must not render it to unauthenticated or
 *   non-admin visitors — otherwise a `notFound()` from a nested page
 *   still leaks the HQ identity through the surrounding layout.
 *
 *   Pages still run `requireAdminForPage()` themselves (so denial
 *   produces an opaque 404 body too). The layout performs a parallel
 *   check solely to decide whether to render branded chrome.
 *
 *   Layouts cannot call `notFound()` without breaking streaming of
 *   nested children; so when the parallel check denies, we render a
 *   bare passthrough — the nested page's `notFound()` then yields the
 *   (now also bare) /hq/not-found.tsx.
 */
import type { ReactNode } from 'react';
import Link from 'next/link';
import { requireAdminForPage } from '@/lib/hq/server/require-admin';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function HqLayout({ children }: { children: ReactNode }) {
  const ctx = await requireAdminForPage();
  if (!ctx) {
    // Bare passthrough — no HQ branding reaches an unauthorised caller.
    return <>{children}</>;
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        background: '#0b0b0d',
        color: '#e5e7eb',
        fontFamily: 'system-ui, sans-serif',
      }}
    >
      <header
        style={{
          display: 'flex',
          alignItems: 'center',
          padding: '12px 16px',
          borderBottom: '1px solid #1f2937',
          gap: 24,
        }}
      >
        <strong style={{ letterSpacing: 2 }}>NEX HQ</strong>
        <nav style={{ display: 'flex', gap: 16, fontSize: 14 }}>
          <Link href="/hq" style={{ color: '#9ca3af' }}>Overview</Link>
          <Link href="/hq/accounts" style={{ color: '#9ca3af' }}>Accounts</Link>
          <Link href="/hq/users" style={{ color: '#9ca3af' }}>Users</Link>
          <Link href="/hq/geo" style={{ color: '#9ca3af' }}>Geo</Link>
          <Link href="/hq/funnel" style={{ color: '#9ca3af' }}>Funnel</Link>
          <Link href="/hq/errors" style={{ color: '#9ca3af' }}>Errors</Link>
          <Link href="/hq/audit" style={{ color: '#9ca3af' }}>Audit</Link>
        </nav>
      </header>
      <main style={{ padding: 16, maxWidth: 1100, margin: '0 auto' }}>{children}</main>
    </div>
  );
}
