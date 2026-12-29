/**
 * /me/sponsorship — identity picker hub for the DEMO.
 *
 * No real auth is wired to the sponsorship surface; the hub lets a
 * demo operator switch between "I am this advertiser" and "I am this
 * creator" views. Real signed-in identity is Batch G.
 */

import Link from 'next/link';
import type { Metadata } from 'next';
import { isDemoEnabled } from '@/lib/live/demo/enabled';
import {
  SponsorshipPageShell,
  DemoDisabledNotice,
} from '@/components/live/sponsorship/DemoShell';
import {
  listDemoAdvertisers,
  listDemoCreators,
} from '@/lib/live/sponsorship/demo/catalog';
import { ensureDemoSeed } from '@/lib/live/sponsorship/store/demo-bootstrap';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'NEX Live · My sponsorship (DEMO)',
};

export default async function MySponsorshipHubPage() {
  if (!isDemoEnabled()) {
    return (
      <SponsorshipPageShell title="My sponsorship" subtitle="Not available">
        <DemoDisabledNotice />
      </SponsorshipPageShell>
    );
  }
  await ensureDemoSeed();
  const [advertisers, creators] = await Promise.all([
    listDemoAdvertisers(),
    listDemoCreators(),
  ]);

  return (
    <SponsorshipPageShell
      title="My sponsorship"
      subtitle="Pick a demo identity to view agreements. Real signed-in identity is not wired in this stage."
      rightSlot={
        <Link
          href="/live/sponsorship"
          className="text-xs font-medium text-brand-600 underline underline-offset-2"
        >
          Discovery
        </Link>
      }
    >
      <section
        aria-label="Advertiser identities"
        data-testid="advertiser-identities"
        className="rounded-xl2 bg-white/90 p-3 shadow-soft"
      >
        <h2 className="text-sm font-semibold text-ink-900">
          I am an advertiser
        </h2>
        <ul className="mt-2 divide-y divide-ink-100">
          {advertisers.map((a) => (
            <li key={a.id}>
              <Link
                href={`/me/sponsorship/advertiser/${a.id}`}
                data-testid="advertiser-identity-link"
                data-advertiser-id={a.id}
                className="flex items-center justify-between py-2 text-sm text-ink-900 hover:bg-ink-50"
              >
                <span>{a.displayName}</span>
                <span className="text-[10px] text-ink-400">View →</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section
        aria-label="Creator identities"
        data-testid="creator-identities"
        className="rounded-xl2 bg-white/90 p-3 shadow-soft"
      >
        <h2 className="text-sm font-semibold text-ink-900">I am a creator</h2>
        <ul className="mt-2 divide-y divide-ink-100">
          {creators.map((c) => (
            <li key={c.id}>
              <Link
                href={`/me/sponsorship/creator/${c.id}`}
                data-testid="creator-identity-link"
                data-creator-id={c.id}
                className="flex items-center justify-between py-2 text-sm text-ink-900 hover:bg-ink-50"
              >
                <span>{c.displayName}</span>
                <span className="text-[10px] text-ink-400">View →</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </SponsorshipPageShell>
  );
}
