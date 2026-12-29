/**
 * /me/sponsorship/advertiser/[advertiserId] — advertiser-side view of
 * their active sponsorship agreements, showing LOCKED vs CURRENT rate
 * side-by-side + renewal action.
 *
 * Server component — always fetches fresh state so refresh + back-nav
 * never show stale records.
 */

import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { isDemoEnabled } from '@/lib/live/demo/enabled';
import {
  SponsorshipPageShell,
  DemoDisabledNotice,
} from '@/components/live/sponsorship/DemoShell';
import { advertiserSponsorshipView } from '@/lib/live/sponsorship/demo/agreements';
import { listDemoCreators } from '@/lib/live/sponsorship/demo/catalog';
import { ensureDemoSeed } from '@/lib/live/sponsorship/store/demo-bootstrap';
import { AdvertiserAgreements } from '@/components/live/sponsorship/AdvertiserAgreements';
import type { PerformanceMetrics } from '@/lib/live/sponsorship/types';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'NEX Live · My sponsorship — advertiser (DEMO)',
};

interface Props {
  readonly params: Promise<{ advertiserId: string }>;
}

export default async function AdvertiserSponsorshipPage(
  props: Props,
) {
  const { advertiserId } = await props.params;

  if (!isDemoEnabled()) {
    return (
      <SponsorshipPageShell title="My sponsorship" subtitle="Not available">
        <DemoDisabledNotice />
      </SponsorshipPageShell>
    );
  }
  await ensureDemoSeed();
  const view = await advertiserSponsorshipView(advertiserId);
  if (!view) notFound();

  const creators = await listDemoCreators();
  const creatorMetricsById: Record<string, PerformanceMetrics> = {};
  for (const c of creators) creatorMetricsById[c.id] = c.metrics;

  return (
    <SponsorshipPageShell
      title={view.advertiser.displayName}
      subtitle="Your sponsorship agreements and renewal options."
      rightSlot={
        <Link
          href="/me/sponsorship"
          className="text-xs font-medium text-brand-600 underline underline-offset-2"
        >
          Switch identity
        </Link>
      }
    >
      <AdvertiserAgreements
        view={view}
        creatorMetricsById={creatorMetricsById}
      />
    </SponsorshipPageShell>
  );
}
