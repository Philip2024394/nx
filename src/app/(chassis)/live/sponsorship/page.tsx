/**
 * /live/sponsorship — advertiser discovery of creator sponsorship
 * opportunities (DEMO).
 *
 * Server component. Reads live sponsorship state + static creator
 * catalog; invokes the idempotent demo seed so the Sarah pre-existing
 * locked agreement is in place on first visit.
 */

import Link from 'next/link';
import type { Metadata } from 'next';
import { isDemoEnabled } from '@/lib/live/demo/enabled';
import {
  SponsorshipPageShell,
  DemoDisabledNotice,
  DemoBadge,
} from '@/components/live/sponsorship/DemoShell';
import { availabilityIndex } from '@/lib/live/sponsorship/demo/availability';
import { ensureDemoSeed } from '@/lib/live/sponsorship/store/demo-bootstrap';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'NEX Live · Creator sponsorship (DEMO)',
  description:
    'Development demonstration of the NEX Live creator sponsorship booking flow.',
};

export default async function SponsorshipDiscoveryPage() {
  if (!isDemoEnabled()) {
    return (
      <SponsorshipPageShell title="Creator sponsorship" subtitle="Not available">
        <DemoDisabledNotice />
      </SponsorshipPageShell>
    );
  }

  // Idempotent — only runs if Sarah's seed is missing.
  await ensureDemoSeed();
  const rows = await availabilityIndex();

  return (
    <SponsorshipPageShell
      title="Creator sponsorship"
      subtitle="Advertise alongside a specific creator. Early Bird positions are limited."
      rightSlot={
        <Link
          href="/me/sponsorship"
          className="text-xs font-medium text-brand-600 underline underline-offset-2"
        >
          My sponsorship
        </Link>
      }
    >
      <section
        aria-label="Available creators"
        className="space-y-3"
        data-testid="sponsorship-discovery"
      >
        {rows.length === 0 ? (
          <p className="text-sm text-ink-400">
            No creators are available in the demo catalog.
          </p>
        ) : (
          rows.map((row) => (
            <article
              key={row.creator.id}
              data-testid="creator-availability-card"
              data-creator-id={row.creator.id}
              className="rounded-xl2 bg-white/90 p-3 shadow-soft"
            >
              <header className="flex items-center gap-3">
                <div
                  className="h-11 w-11 shrink-0 rounded-full"
                  style={{ backgroundColor: row.creator.accentColor }}
                  aria-hidden
                />
                <div className="min-w-0 flex-1">
                  <h2 className="truncate text-sm font-semibold text-ink-900">
                    {row.creator.displayName}
                  </h2>
                  <p className="truncate text-xs text-ink-400">
                    {row.creator.tagline}
                  </p>
                </div>
                <DemoBadge />
              </header>

              <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-lg bg-surface-mist px-2 py-1.5">
                  <dt className="text-[10px] uppercase tracking-wide text-ink-400">
                    Current band
                  </dt>
                  <dd
                    data-testid="current-band"
                    className="font-medium text-ink-900"
                  >
                    {row.currentBandLabel}
                  </dd>
                </div>
                <div className="rounded-lg bg-surface-mist px-2 py-1.5">
                  <dt className="text-[10px] uppercase tracking-wide text-ink-400">
                    Current rate / month
                  </dt>
                  <dd
                    data-testid="current-rate"
                    className="font-medium text-ink-900"
                  >
                    {row.currentMonthlyRate.toLocaleString('en-US')}
                  </dd>
                </div>
                <div className="rounded-lg bg-surface-mist px-2 py-1.5">
                  <dt className="text-[10px] uppercase tracking-wide text-ink-400">
                    Early Bird positions
                  </dt>
                  <dd
                    data-testid="remaining-slots"
                    className="font-medium text-ink-900"
                  >
                    {row.remainingSlots} of {row.maxLocks} remaining
                  </dd>
                </div>
                <div className="rounded-lg bg-surface-mist px-2 py-1.5">
                  <dt className="text-[10px] uppercase tracking-wide text-ink-400">
                    Verified purchases
                  </dt>
                  <dd className="font-medium text-ink-900">
                    {row.creator.metrics.verifiedPurchases}
                  </dd>
                </div>
              </dl>

              <div className="mt-3 flex items-center justify-between gap-2">
                <p className="text-[11px] leading-snug text-ink-400">
                  3-month agreement · Price fixed for the full term.
                </p>
                {row.remainingSlots > 0 ? (
                  <Link
                    href={`/live/sponsorship/book/${row.creator.id}`}
                    data-testid="book-link"
                    className="h-8 shrink-0 rounded-full bg-brand-500 px-3 text-xs font-medium leading-8 text-white hover:bg-brand-600"
                  >
                    Review placement
                  </Link>
                ) : (
                  <span
                    data-testid="no-slots-pill"
                    className="h-8 shrink-0 rounded-full bg-ink-100 px-3 text-xs font-medium leading-8 text-ink-400"
                  >
                    Fully booked
                  </span>
                )}
              </div>
            </article>
          ))
        )}
      </section>
    </SponsorshipPageShell>
  );
}
