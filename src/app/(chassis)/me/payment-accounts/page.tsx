/**
 * /me/payment-accounts — seller's Payment Cards workspace.
 *
 * Owner directive 2026-12-30: a seller may save multiple bank accounts
 * across currencies/countries. Each row rendered here is a reusable
 * "card" that can be sent into a chat conversation as a snapshot
 * (Workstream A.4). Edits here never retroactively mutate a card
 * already delivered in a conversation — the snapshot inside the
 * message is authoritative. See src/lib/payment-accounts/snapshot.test.ts.
 */
import { redirect } from 'next/navigation';
import { getOrCreateVisitor } from '@/lib/session/session';
import { listPaymentAccountsByOwner } from '@/lib/data/store';
import PageShell from '@/components/PageShell';
import BackToSettings from '@/components/BackToSettings';
import PaymentAccountsManager from './PaymentAccountsManager';

export const dynamic = 'force-dynamic';

export default async function PaymentAccountsPage() {
  const me = await getOrCreateVisitor();
  if (me.state !== 'claimed') {
    redirect('/me');
  }

  const accounts = await listPaymentAccountsByOwner(me.id);

  return (
    <PageShell
      title="Payment Cards"
      subtitle="Saved bank accounts you can share in chats."
    >
      <BackToSettings />
      <PaymentAccountsManager initialAccounts={accounts} />
    </PageShell>
  );
}
