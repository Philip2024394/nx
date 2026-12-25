/**
 * /demo/creator-services — DEMONSTRATION of the NEX Creator Services
 * customer experience.
 *
 * Owner-directive 2026-12-25: a working visual demonstration of the full
 * customer journey — scroll Creator Feed → watch creator video → see
 * Creator Services container → compare packages → select → press
 * Hire Creator → enter NEX Chat with service context.
 *
 * This route uses mock data from `@/lib/demo/creator-services`. Nothing
 * on this page writes to the store, calls Supabase, or affects real
 * customer records. No commissions are collected (Creator Hire is
 * direct between customer and creator — 0% NEX commission).
 */
import type { Metadata } from 'next';
import Link from 'next/link';
import { DemoFeedPost } from '@/components/demo/DemoFeedPost';
import { DEMO_CREATOR_SERVICES } from '@/lib/demo/creator-services';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Demo · Creator Services · NEX',
  description: 'Demonstration of the NEX Creator Services customer experience.',
};

export default function CreatorServicesDemoPage() {
  return (
    <main className="min-h-screen bg-ink-50">
      <DemoHeader />

      <div className="mx-auto max-w-xl space-y-5 px-4 py-6 sm:py-8">
        <IntroCard />

        {DEMO_CREATOR_SERVICES.map((service) => (
          <DemoFeedPost key={service.product.id} service={service} />
        ))}

        <FooterNote />
      </div>
    </main>
  );
}

function DemoHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-ink-100 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-xl items-center justify-between px-4 py-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-lg font-bold text-ink-900">NEX Creator Feed</h1>
            <span className="rounded-full border border-brand-500/50 bg-brand-500/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-brand-600">
              Demo
            </span>
          </div>
          <p className="text-xs text-ink-500">
            Scroll · watch · hire — all with demonstration data
          </p>
        </div>
        <Link
          href="/demo/creator-editor"
          className="rounded-full border border-ink-200 px-3 py-1 text-xs font-semibold text-ink-700 hover:bg-ink-50"
        >
          Creator view →
        </Link>
      </div>
    </header>
  );
}

function IntroCard() {
  return (
    <section
      className="rounded-2xl border border-brand-500/30 bg-brand-500/5 p-4"
      aria-label="Demonstration notice"
    >
      <div className="flex items-start gap-3">
        <div
          aria-hidden
          className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-brand-500 text-sm font-bold text-white"
        >
          i
        </div>
        <div className="min-w-0 text-sm leading-snug text-ink-700">
          <p className="font-semibold text-ink-900">
            This is a demonstration of Creator Services on the NEX Feed.
          </p>
          <p className="mt-1 text-xs text-ink-600">
            Every creator, service, package and price below is example data to show
            the layout and customer journey. Pressing <strong>Hire Creator</strong>{' '}
            opens a local Chat preview — no real messages are sent, no bookings are
            made, no Supabase changes happen. Creator Hire is a direct agreement
            between customer and creator with <strong>0% NEX commission</strong>.
          </p>
        </div>
      </div>
    </section>
  );
}

function FooterNote() {
  return (
    <section className="rounded-2xl border border-ink-100 bg-white p-4 text-xs text-ink-600">
      <h2 className="text-sm font-semibold text-ink-900">Journey you&apos;re demonstrating</h2>
      <ol className="mt-2 list-decimal space-y-1 pl-5">
        <li>Scroll the Creator Feed.</li>
        <li>Watch a creator&apos;s video (taps to unmute).</li>
        <li>See the Creator Services container directly below.</li>
        <li>Compare three packages — the layout handles small and large prices.</li>
        <li>Tap a package to select it (orange highlight).</li>
        <li>Press <strong>Hire Creator</strong>.</li>
        <li>The next screen summarises your package and drafts a first message.</li>
        <li>Send — you land in Chat with the service context attached.</li>
      </ol>
      <p className="mt-3 text-[11px] text-ink-400">
        This demonstration is local-only. It does not write to any real NEX user
        record, conversation, or product.
      </p>
    </section>
  );
}
