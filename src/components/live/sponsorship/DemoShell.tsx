/**
 * NEX Live Sponsorship — shared DEMO shell.
 *
 * Every sponsorship UI surface MUST visibly carry:
 *   1. A DEMO pill (so the user cannot mistake this for a real booking)
 *   2. The single-instance persistence notice (owner safeguard 2026-12-23)
 *   3. The no-payment / no-reservation disclosure line
 *
 * The shell is a pure presentational wrapper. No data fetching. No
 * identity lookup. Props drive everything so this stays trivially
 * screenshotable in Playwright.
 */

import type { ReactNode } from 'react';
import PhoneFrame from '@/components/PhoneFrame';
import { SPONSORSHIP_COPY } from '@/lib/live/sponsorship/config';

export function DemoBadge() {
  return (
    <span
      data-testid="sponsorship-demo-badge"
      className="shrink-0 text-[10px] font-bold uppercase tracking-wide rounded-full bg-brand-500 text-white px-1.5 py-0.5"
    >
      Demo
    </span>
  );
}

export function PersistenceNotice() {
  return (
    <p
      data-testid="sponsorship-persistence-notice"
      className="text-[11px] leading-snug text-ink-400"
    >
      Development persistence — single server instance, JSON sidecar. Not
      production-safe. Not an approved commercial architecture.
    </p>
  );
}

export function DemoDisclosureBanner() {
  return (
    <div
      data-testid="sponsorship-demo-disclosure"
      className="rounded-xl2 border border-brand-500/30 bg-brand-500/10 px-3 py-2 text-[12px] leading-snug text-ink-800"
    >
      <div className="flex items-start gap-2">
        <DemoBadge />
        <div className="flex-1 space-y-1">
          <p className="font-medium">
            {SPONSORSHIP_COPY.disclosure.demoBanner}
          </p>
          <PersistenceNotice />
        </div>
      </div>
    </div>
  );
}

export function DemoDisabledNotice() {
  return (
    <div className="rounded-xl2 border border-ink-200 bg-white/80 px-3 py-4 text-sm text-ink-700">
      <p className="font-medium">Sponsorship demo is not enabled.</p>
      <p className="mt-1 text-xs text-ink-400">
        Set <code className="font-mono">NEX_LIVE_DEMO=1</code> before starting
        the dev server to enable this surface.
      </p>
    </div>
  );
}

// Layout policy (owner directive, sealed): on desktop every NX surface
// renders inside the iPhone chassis via <PhoneFrame/>; on mobile the
// chassis is dropped and the page uses the full viewport.
export function SponsorshipPageShell({
  title,
  subtitle,
  children,
  rightSlot,
}: {
  readonly title: string;
  readonly subtitle?: string;
  readonly children: ReactNode;
  readonly rightSlot?: ReactNode;
}) {
  return (
    <main className="min-h-dvh bg-surface-beige sm:bg-ink-100/40">
      <PhoneFrame ariaLabel={`${title} — mobile preview`} transparentInner>
        <div className="bg-surface-beige px-3 pb-24 pt-4 sm:px-4 sm:pt-6 sm:h-[760px] sm:overflow-y-auto">
          <div className="w-full space-y-4">
            <header className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h1 className="truncate text-lg font-semibold text-ink-900">
                  {title}
                </h1>
                {subtitle ? (
                  <p className="mt-0.5 text-xs text-ink-400">
                    {subtitle}
                  </p>
                ) : null}
              </div>
              {rightSlot ? <div className="shrink-0">{rightSlot}</div> : null}
            </header>
            <DemoDisclosureBanner />
            {children}
          </div>
        </div>
      </PhoneFrame>
    </main>
  );
}
