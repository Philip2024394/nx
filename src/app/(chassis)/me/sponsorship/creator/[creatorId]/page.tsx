/**
 * /me/sponsorship/creator/[creatorId] — creator-side view of active
 * sponsorship agreements against this creator. Read-only: creator sees
 * the advertisers currently sponsoring them, the locked rate each is
 * paying, and lock expiry windows.
 */

import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { isDemoEnabled } from '@/lib/live/demo/enabled';
import {
  SponsorshipPageShell,
  DemoDisabledNotice,
  DemoBadge,
} from '@/components/live/sponsorship/DemoShell';
import { creatorSponsorshipView } from '@/lib/live/sponsorship/demo/agreements';
import { ensureDemoSeed } from '@/lib/live/sponsorship/store/demo-bootstrap';
import { SPONSORSHIP_COPY } from '@/lib/live/sponsorship/config';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'NEX Live · My sponsorship — creator (DEMO)',
};

interface Props {
  readonly params: Promise<{ creatorId: string }>;
}

export default async function CreatorSponsorshipPage(
  props: Props,
) {
  const { creatorId } = await props.params;

  if (!isDemoEnabled()) {
    return (
      <SponsorshipPageShell title="My sponsorship" subtitle="Not available">
        <DemoDisabledNotice />
      </SponsorshipPageShell>
    );
  }
  await ensureDemoSeed();
  const view = await creatorSponsorshipView(creatorId);
  if (!view) notFound();

  return (
    <SponsorshipPageShell
      title={view.creator.displayName}
      subtitle={SPONSORSHIP_COPY.creatorAvailableForSponsorship.heading}
      rightSlot={
        <Link
          href="/me/sponsorship"
          className="text-xs font-medium text-brand-600 underline underline-offset-2"
        >
          Switch identity
        </Link>
      }
    >
      <section
        aria-label="Lock honesty"
        className="rounded-xl2 bg-white/90 p-3 shadow-soft"
      >
        <header className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-ink-900">
            How Early Bird works for you
          </h2>
          <DemoBadge />
        </header>
        <p className="mt-1 text-[11px] leading-snug text-ink-700">
          {SPONSORSHIP_COPY.creatorAvailableForSponsorship.lockHonestyLine}
        </p>
      </section>

      <section
        aria-label="Active sponsors"
        data-testid="creator-active-sponsors"
        className="space-y-3"
      >
        {view.agreements.length === 0 ? (
          <div className="rounded-xl2 bg-white/90 p-4 text-sm text-ink-700 shadow-soft">
            <p className="font-medium">No active sponsors yet.</p>
            <p className="mt-1 text-xs text-ink-400">
              Advertisers can book your Early Bird positions from the
              discovery page.
            </p>
          </div>
        ) : (
          view.agreements.map((a) => (
            <article
              key={a.campaignId}
              data-testid="creator-sponsor-row"
              data-campaign-id={a.campaignId}
              data-advertiser-id={a.advertiserId}
              className="rounded-xl2 bg-white/90 p-3 shadow-soft"
            >
              <header className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-ink-900">
                    {a.advertiserDisplayName}
                  </h3>
                  <p
                    className="text-[11px] uppercase tracking-wide text-ink-400"
                    data-testid="sponsor-status"
                  >
                    {a.status}
                  </p>
                </div>
                <DemoBadge />
              </header>
              <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-lg bg-surface-mist px-2 py-1.5">
                  <dt className="text-[10px] uppercase tracking-wide text-ink-400">
                    Sponsor&apos;s locked rate
                  </dt>
                  <dd
                    data-testid="sponsor-locked-rate"
                    className="text-base font-semibold text-ink-900"
                  >
                    {a.lockedMonthlyRate.toLocaleString('en-US')}
                  </dd>
                  <p className="mt-0.5 text-[10px] text-ink-400">
                    at {a.lockedBandLabel}
                  </p>
                </div>
                <div className="rounded-lg bg-surface-mist px-2 py-1.5">
                  <dt className="text-[10px] uppercase tracking-wide text-ink-400">
                    Lock expires
                  </dt>
                  <dd className="font-medium text-ink-900">
                    {a.lockExpiresAt}
                  </dd>
                </div>
              </dl>
              <p className="mt-2 text-[11px] leading-snug text-ink-700">
                The locked rate protects the sponsor&apos;s price for the full
                3-month term. When renewing, they would be offered the
                current rate; you are not committing to that renewal.
              </p>
            </article>
          ))
        )}
      </section>
    </SponsorshipPageShell>
  );
}
