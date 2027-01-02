/**
 * HQ layout — sibling of the public NEX layout.
 *
 * Opaque-404 discipline (owner 2026-12-22 verification):
 *   The HQ chrome ("NEX HQ" branding, nav links) is a signal that HQ
 *   exists. We must not render it to unauthenticated or non-admin
 *   visitors — otherwise a `notFound()` from a nested page still leaks
 *   the HQ identity through the surrounding layout.
 *
 *   Pages still run `requireAdminForPage()` themselves (so denial
 *   produces an opaque 404 body too). The layout performs a parallel
 *   check solely to decide whether to render branded chrome.
 *
 *   Layouts cannot call `notFound()` without breaking streaming of
 *   nested children; so when the parallel check denies, we render a
 *   bare passthrough — the nested page's `notFound()` then yields the
 *   (now also bare) /hq/not-found.tsx.
 *
 * Presentation (owner directive, sealed 2026-12-29):
 *   HQ is an administrative surface that must render **full desktop
 *   width** with **white containers on an image background theme**.
 *   This is a scoped override of the mobile-first phone-frame rule
 *   that applies to NX user surfaces — admin tables need the width.
 *   `PhoneFrame` is intentionally not used here.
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
        // Image background theme with a soft white veil so white
        // containers read cleanly on top. The gradient overlay sits
        // above the image and keeps text readable at every scroll
        // position.
        backgroundImage:
          'linear-gradient(rgba(255,255,255,0.88), rgba(255,255,255,0.92)), url(/nex-directory-bg.png)',
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundAttachment: 'fixed',
        backgroundRepeat: 'no-repeat',
        color: '#0f172a',
        fontFamily: 'system-ui, sans-serif',
      }}
    >
      <header
        style={{
          display: 'flex',
          alignItems: 'center',
          padding: '14px 32px',
          borderBottom: '1px solid #e5e7eb',
          gap: 32,
          background: 'rgba(255,255,255,0.75)',
          backdropFilter: 'saturate(140%) blur(8px)',
          WebkitBackdropFilter: 'saturate(140%) blur(8px)',
          position: 'sticky',
          top: 0,
          zIndex: 10,
        }}
      >
        <strong style={{ letterSpacing: 2, color: '#0f172a' }}>NEX HQ</strong>
        <nav style={{ display: 'flex', gap: 20, fontSize: 14 }}>
          <Link href="/hq" style={navLink}>Overview</Link>
          <Link href="/hq/accounts" style={navLink}>Accounts</Link>
          <Link href="/hq/registrations" style={navLink}>Registrations</Link>
          <Link href="/hq/users" style={navLink}>Users</Link>
          <Link href="/hq/geo" style={navLink}>Geo</Link>
          <Link href="/hq/funnel" style={navLink}>Funnel</Link>
          <Link href="/hq/errors" style={navLink}>Errors</Link>
          <Link href="/hq/audit" style={navLink}>Audit</Link>
          <Link href="/hq/city-category-mismatch" style={navLink}>City reviews</Link>
        </nav>
      </header>
      <main
        style={{
          maxWidth: 1440,
          margin: '0 auto',
          padding: '24px 32px 48px',
        }}
      >
        {children}
      </main>
    </div>
  );
}

const navLink: React.CSSProperties = {
  color: '#334155',
  textDecoration: 'none',
  fontWeight: 500,
};
