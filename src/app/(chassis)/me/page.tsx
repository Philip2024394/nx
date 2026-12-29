/**
 * /me — the Settings landing page.
 *
 * Owner directive 2026-12-22: Settings is a navigation hub, not a form.
 * This page therefore does one job — render the hub (AccountClient) —
 * and nothing else. The previous "Shop plan" and "Your shop" summary
 * sections have been retired: they duplicated the hub's "My shop" and
 * "Packages and upgrades" rows, and the owner directive is explicit
 * that Settings should be a single predictable list of links, not a
 * scatter of cards.
 */
import { getOrCreateVisitor } from '@/lib/session/session';
import AccountClient from '@/components/AccountClient';
import PageShell from '@/components/PageShell';

export const dynamic = 'force-dynamic';

export default async function MePage() {
  const me = await getOrCreateVisitor();
  const isClaimed = me.state === 'claimed';

  return (
    <PageShell
      title="Settings"
      subtitle={isClaimed ? 'Manage your profile, your shop and your access.' : 'Review your NEX Guest identity or claim it to make it yours.'}
      hideInboxLink
    >
      <AccountClient user={me} />
    </PageShell>
  );
}
