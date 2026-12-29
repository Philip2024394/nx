/**
 * /live/publish — publishing flow entry point.
 *
 * Claimed only. Media storage is gated at the upload boundary — the form
 * surfaces the exact gate if `/api/upload/live-media` is not wired on
 * this install. Private/Selected audiences never reach public discovery.
 */
import { redirect } from 'next/navigation';
import type { Metadata } from 'next';
import Link from 'next/link';
import { getVisitorOrNull } from '@/lib/session/session';
import PhoneFrame from '@/components/PhoneFrame';
import { PublishForm } from '@/components/live/PublishForm';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Publish on NEX Live',
};

// Layout policy (owner directive, sealed): on desktop this page
// renders inside the iPhone chassis via <PhoneFrame/>; on mobile the
// chassis is dropped.
export default async function LivePublishPage() {
  const me = await getVisitorOrNull();
  if (!me || me.state !== 'claimed') {
    redirect('/claim?from=/live/publish');
  }
  return (
    <main className="min-h-screen bg-gray-50 sm:bg-ink-100/40">
      <PhoneFrame ariaLabel="Publish on NEX Live — mobile preview" transparentInner>
        <div className="bg-gray-50 sm:h-[760px] sm:overflow-y-auto">
          <header className="flex items-center gap-4 border-b border-gray-200 bg-white px-4 py-3">
            <Link href="/live" prefetch={false} className="text-sm text-gray-600 hover:text-gray-900">← Back</Link>
            <h1 className="text-sm font-semibold text-gray-900">Publish on NEX Live</h1>
          </header>
          <PublishForm />
        </div>
      </PhoneFrame>
    </main>
  );
}
