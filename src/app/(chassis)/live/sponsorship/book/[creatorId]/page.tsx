/**
 * /live/sponsorship/book/[creatorId] — advertiser booking review +
 * DEMO confirmation page.
 *
 * Server component. Loads the creator detail + availability, then
 * hands off to the client BookingFlow for the submission dance (book
 * → settle → approve → confirm).
 */

import { notFound } from 'next/navigation';
import Link from 'next/link';
import type { Metadata } from 'next';
import { isDemoEnabled } from '@/lib/live/demo/enabled';
import {
  SponsorshipPageShell,
  DemoDisabledNotice,
  DemoBadge,
} from '@/components/live/sponsorship/DemoShell';
import { availabilityForCreator } from '@/lib/live/sponsorship/demo/availability';
import { listDemoAdvertisers } from '@/lib/live/sponsorship/demo/catalog';
import { ensureDemoSeed } from '@/lib/live/sponsorship/store/demo-bootstrap';
import { BookingFlow } from '@/components/live/sponsorship/BookingFlow';
import {
  SPONSOR_DURATION_DEFAULT_DAYS,
  SPONSOR_DURATION_MAX_DAYS,
  SPONSOR_DURATION_MIN_DAYS,
} from '@/lib/live/sponsorship/config';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'NEX Live · Book creator sponsorship (DEMO)',
};

interface Props {
  readonly params: Promise<{ creatorId: string }>;
  readonly searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/**
 * Parse `?days=N` from the deep-link URL. Any value outside
 * `[SPONSOR_DURATION_MIN_DAYS, SPONSOR_DURATION_MAX_DAYS]` or that fails
 * integer parsing silently clamps / falls back to the default — this
 * mirrors the state-machine's `resolveDurationDays` resolver so the
 * UI and the server never disagree on the duration that will actually
 * be written.
 */
function parseDaysSearchParam(raw: string | string[] | undefined): number {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (value === undefined) return SPONSOR_DURATION_DEFAULT_DAYS;
  const n = Number.parseInt(value, 10);
  if (!Number.isFinite(n)) return SPONSOR_DURATION_DEFAULT_DAYS;
  if (n < SPONSOR_DURATION_MIN_DAYS) return SPONSOR_DURATION_MIN_DAYS;
  if (n > SPONSOR_DURATION_MAX_DAYS) return SPONSOR_DURATION_MAX_DAYS;
  return n;
}

/**
 * Parse `?advertiserId=X` from the deep-link URL. Returns a string only
 * if it matches one of the catalogue advertiser ids — this means the
 * composer's selection cannot "silently fall back" to a different
 * advertiser-product pairing on the booking page. If the id is missing,
 * invalid or unknown, we return null and the booking page falls back to
 * the existing `<select>` behaviour (first catalogue entry).
 */
function parseAdvertiserIdSearchParam(
  raw: string | string[] | undefined,
  known: readonly { id: string }[],
): string | null {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value) return null;
  return known.some((a) => a.id === value) ? value : null;
}

export default async function BookCreatorSponsorshipPage(
  props: Props,
) {
  const { creatorId } = await props.params;
  const sp = await props.searchParams;
  const durationDays = parseDaysSearchParam(sp.days);

  if (!isDemoEnabled()) {
    return (
      <SponsorshipPageShell
        title="Book creator sponsorship"
        subtitle="Not available"
      >
        <DemoDisabledNotice />
      </SponsorshipPageShell>
    );
  }

  await ensureDemoSeed();
  const availability = await availabilityForCreator(creatorId);
  if (!availability) notFound();
  const advertisers = await listDemoAdvertisers();
  const preselectedAdvertiserId = parseAdvertiserIdSearchParam(
    sp.advertiserId,
    advertisers,
  );

  return (
    <SponsorshipPageShell
      title={availability.creator.displayName}
      subtitle={availability.creator.tagline}
      rightSlot={
        <Link
          href="/live/sponsorship"
          className="text-xs font-medium text-brand-600 underline underline-offset-2"
        >
          Back to discovery
        </Link>
      }
    >
      <section
        aria-label="Portfolio preview"
        data-testid="portfolio-preview"
        className="rounded-xl2 bg-white/90 p-3 shadow-soft"
      >
        <header className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-ink-900">Portfolio</h2>
          <DemoBadge />
        </header>
        <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
          {availability.creator.portfolioImages.map((color, idx) => (
            <div
              key={idx}
              className="aspect-[9/16] h-28 shrink-0 rounded-lg"
              style={{ backgroundColor: color }}
              aria-hidden
            />
          ))}
        </div>
        <dl className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
          <Stat label="Unique viewers" value={availability.creator.metrics.uniqueViewers} />
          <Stat label="Watch minutes" value={availability.creator.metrics.watchTimeMinutes} />
          <Stat label="Completed watches" value={availability.creator.metrics.completedWatches} />
          <Stat label="Shop clicks" value={availability.creator.metrics.shopClicks} />
          <Stat label="Enquiries" value={availability.creator.metrics.enquiries} />
          <Stat
            label="Verified purchases"
            value={availability.creator.metrics.verifiedPurchases}
            testid="verified-purchases"
          />
        </dl>
        <p className="mt-3 text-[11px] leading-snug text-ink-400">
          Likes, shares and comments are shown on-profile but do NOT drive
          band advancement — verifiable commercial signals only.
        </p>
      </section>

      <BookingFlow
        creatorId={creatorId}
        initialAvailability={availability}
        advertisers={advertisers}
        durationDays={durationDays}
        preselectedAdvertiserId={preselectedAdvertiserId}
      />
    </SponsorshipPageShell>
  );
}

function Stat({
  label,
  value,
  testid,
}: {
  readonly label: string;
  readonly value: number;
  readonly testid?: string;
}) {
  return (
    <div className="rounded-lg bg-surface-mist px-2 py-1.5">
      <dt className="text-[10px] uppercase tracking-wide text-ink-400">
        {label}
      </dt>
      <dd
        data-testid={testid}
        className="font-medium text-ink-900"
      >
        {value.toLocaleString('en-US')}
      </dd>
    </div>
  );
}
