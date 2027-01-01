/**
 * /me/vault — NEX Vault Settings entry.
 *
 * Owner-sealed scope (2026-12-21, memory
 * `project_nx_vault_v1_scope.md`): "Settings entry (NOT hamburger),
 * six-digit PIN, Photos/Videos only, hold-3s-to-move, free-browse /
 * entitlement-gated-storage."
 *
 * Before 2026-12-22 the Vault was only reachable from the hamburger
 * menu overlay in PersonalDestination.tsx. This page is the Settings
 * entry the directive required: a dedicated route under /me, reached
 * from the Settings hub (YOUR NEX → NEX Vault).
 *
 * Security preservation:
 *   - The VaultOverlay component is unchanged. It still calls the
 *     same /api/vault/* endpoints, which are the only code paths
 *     that touch service-role credentials.
 *   - PIN setup / unlock / cooldown / recovery branches are owned by
 *     the overlay; no PIN state leaks into this route.
 *   - Entitlement (business-only storage, free-browse access) is
 *     enforced server-side by /api/vault/entitlement; the overlay
 *     renders whatever the server reports.
 *
 * Guests redirected to /claim — Vault requires a claimed identity so
 * the PIN can be bound to a stable user id.
 */
import { redirect } from 'next/navigation';
import { getOrCreateVisitor } from '@/lib/session/session';
import PageShell from '@/components/PageShell';
import BackToSettings from '@/components/BackToSettings';
import VaultOverlay from '@/components/vault/VaultOverlay';

export const dynamic = 'force-dynamic';

export default async function VaultPage() {
  const me = await getOrCreateVisitor();
  if (me.state !== 'claimed') {
    redirect('/claim?returnTo=/me/vault');
  }

  return (
    // Owner directive 2027-01-01: the Vault chrome now joins the
    // orange-on-dark NX visual family. `wallpaperSrc` switches
    // PageShell to its dark-scrim branch (stormy wallpaper + tinted
    // sticky header + orange brand chrome), matching the rest of
    // /me/*. VaultOverlay itself is recoloured inline below.
    <PageShell
      title="NEX Vault"
      subtitle="Private PIN-protected media storage."
      wallpaperSrc="/nex-wallpaper-stormy.png"
    >
      <BackToSettings />
      <VaultOverlay />
    </PageShell>
  );
}
