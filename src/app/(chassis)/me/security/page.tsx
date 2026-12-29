/**
 * /me/security — "Security and privacy" destination.
 *
 * Reached from the Settings hub. Hosts:
 *   - Profile visibility chooser (Public / Contacts / Hidden), which is
 *     the primary cross-surface access control for the user's profile
 *     page and directory presence.
 *   - Hide online status toggle.
 *   - Display currency (Language & region → currency selector lives
 *     here because the user's country is edited on /me/account).
 *
 * Guests redirected to /claim — these controls only mean something for
 * a claimed identity.
 */
import { redirect } from 'next/navigation';
import { getOrCreateVisitor } from '@/lib/session/session';
import PageShell from '@/components/PageShell';
import BackToSettings from '@/components/BackToSettings';
import SecurityClient from './SecurityClient';

export const dynamic = 'force-dynamic';

export default async function SecurityPage() {
  const me = await getOrCreateVisitor();
  if (me.state !== 'claimed') {
    redirect('/claim?returnTo=/me/security');
  }

  return (
    <PageShell
      title="Security and privacy"
      subtitle="Who can view your profile, your online presence, and display currency."
    >
      <BackToSettings />
      <SecurityClient user={me} />
    </PageShell>
  );
}
