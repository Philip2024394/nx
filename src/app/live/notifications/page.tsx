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
import { ConnectInbox } from '@/components/live/ConnectInbox';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Live notifications — NEX',
};

export default async function LiveNotificationsPage() {
  const me = await getVisitorOrNull();
  if (!me || me.state !== 'claimed') {
    redirect('/claim?from=/live/notifications');
  }
  return (
    <div className="min-h-screen bg-white">
      <header className="flex items-center gap-4 border-b border-gray-200 px-4 py-3">
        <Link href="/live" prefetch={false} className="text-sm text-gray-600 hover:text-gray-900">← Back</Link>
        <h1 className="text-sm font-semibold text-gray-900">Notifications</h1>
      </header>
      <ConnectInbox />
    </div>
  );
}
