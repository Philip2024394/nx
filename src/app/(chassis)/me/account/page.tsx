/**
 * /me/account — "Account details" destination.
 *
 * Reached from the Settings hub (ACCOUNT → Account details). Hosts the
 * editable profile form (display name, tagline, occupation, country,
 * phone, about, socials, avatar). All mutations flow through the
 * existing PATCH /api/profile endpoint — this page adds no new API
 * surface, only a dedicated screen so the Settings hub can stay
 * link-only.
 *
 * Guests are bounced to /claim: the fields on this page require a
 * claimed identity to mean anything.
 */
import { redirect } from 'next/navigation';
import { getOrCreateVisitor } from '@/lib/session/session';
import PageShell from '@/components/PageShell';
import BackToSettings from '@/components/BackToSettings';
import AccountDetailsClient from './AccountDetailsClient';

export const dynamic = 'force-dynamic';

export default async function AccountDetailsPage() {
  const me = await getOrCreateVisitor();
  if (me.state !== 'claimed') {
    // Guests have nothing to edit yet — send them to the claim flow.
    redirect('/claim?returnTo=/me/account');
  }

  return (
    <PageShell
      title="Account details"
      subtitle="Your public profile — display name, country, phone, about, socials."
      wallpaperSrc="/nex-wallpaper-phone.png?v=2"
    >
      <BackToSettings />
      <AccountDetailsClient user={me} />
    </PageShell>
  );
}
