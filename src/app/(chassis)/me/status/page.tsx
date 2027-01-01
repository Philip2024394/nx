/**
 * /me/status — "Status settings" destination.
 *
 * Reached from the Settings hub. Hosts the Status ON/OFF toggle.
 *
 * Owner directive 2026-12-22 explicitly excluded a "view / manage my
 * statuses" link from this surface until a user-facing status
 * management page exists ("Keep the existing ON/OFF setting, but
 * don't link to a management page until a proper user-facing page
 * exists."). We honour that here: this page is the toggle only, and
 * the completion summary reports the missing management page.
 */
import { redirect } from 'next/navigation';
import { getOrCreateVisitor } from '@/lib/session/session';
import PageShell from '@/components/PageShell';
import BackToSettings from '@/components/BackToSettings';
import StatusSettingsClient from './StatusSettingsClient';

export const dynamic = 'force-dynamic';

export default async function StatusSettingsPage() {
  const me = await getOrCreateVisitor();
  if (me.state !== 'claimed') {
    redirect('/claim?returnTo=/me/status');
  }

  return (
    <PageShell
      title="Status settings"
      subtitle="Pause new posts. Existing unexpired statuses are hidden while off."
      wallpaperSrc="/nex-wallpaper-phone.png?v=2"
    >
      <BackToSettings />
      <StatusSettingsClient user={me} />
    </PageShell>
  );
}
