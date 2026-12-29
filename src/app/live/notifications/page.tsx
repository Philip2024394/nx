/**
 * /live/notifications — Connect-request inbox.
 *
 * Owner-sealed: Connect requests land here with sender identity + a
 * profile preview. 72h server-side expiry enforced; Accept / Decline /
 * Block options. Acceptance is the ONLY path that creates a contact.
 */
import { redirect } from 'next/navigation';
import type { Metadata } from 'next';
import Link from 'next/link';
import { getVisitorOrNull } from '@/lib/session/session';
import PhoneFrame from '@/components/PhoneFrame';
import { ConnectInbox } from '@/components/live/ConnectInbox';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Live notifications — NEX',
};

// Layout policy (owner directive, sealed): on desktop this page
// renders inside the iPhone chassis via <PhoneFrame/>; on mobile the
// chassis is dropped.
export default async function LiveNotificationsPage() {
  const me = await getVisitorOrNull();
  if (!me || me.state !== 'claimed') {
    redirect('/claim?from=/live/notifications');
  }
  return (
    <main className="min-h-screen bg-white sm:bg-ink-100/40">
      <PhoneFrame ariaLabel="Live notifications — mobile preview" transparentInner>
        <div className="bg-white sm:h-[760px] sm:overflow-y-auto">
          <header className="flex items-center gap-4 border-b border-gray-200 px-4 py-3">
            <Link href="/live" prefetch={false} className="text-sm text-gray-600 hover:text-gray-900">← Back</Link>
            <h1 className="text-sm font-semibold text-gray-900">Notifications</h1>
          </header>
          <ConnectInbox />
        </div>
      </PhoneFrame>
    </main>
  );
}
