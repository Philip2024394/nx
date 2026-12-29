/**
 * /me/shop/settings — the seller's Shop Basics page.
 *
 * Owner-sealed 2026-12-29. Server-rendered loader + a thin client form
 * (ShopSettingsForm) that hosts ShopBasicsEditor. The page performs
 * TWO things of substance server-side:
 *
 *   1. Determines `isExistingProfile` from the AUTHORITATIVE user row —
 *      never from the ShopProfile field values themselves (correction
 *      1, 2026-12-29). If `user.shopProfile != null` we flag true;
 *      otherwise false.
 *
 *   2. Migrates a legacy stored ShopProfile into the current shape on
 *      READ (correction 4). The migration is pure and in-memory — the
 *      seller's next Save is the only path that persists. Legacy
 *      records display correctly even before they are re-saved.
 */
import { redirect } from 'next/navigation';
import { getOrCreateVisitor } from '@/lib/session/session';
import PageShell from '@/components/PageShell';
import BackToSettings from '@/components/BackToSettings';
import {
  EMPTY_SHOP_PROFILE,
  migrateLegacyShopProfile,
} from '@/lib/shop/shop-profile-schema';
import ShopSettingsForm from './ShopSettingsForm';

export const dynamic = 'force-dynamic';

export default async function ShopSettingsPage() {
  const me = await getOrCreateVisitor();
  if (me.state !== 'claimed') {
    redirect('/me');
  }

  // Correction 1: use the authoritative row state for existence, never
  // introspect field values. A legacy record whose currency happens to
  // be GBP still counts as "existing" for the editor's purposes.
  const stored = me.shopProfile;
  const isExistingProfile = stored != null;
  // Correction 4: read-time migration is in-memory only. We do NOT
  // rewrite the stored row from here — the next seller save will.
  const value = isExistingProfile
    ? migrateLegacyShopProfile(stored)
    : { ...EMPTY_SHOP_PROFILE };

  return (
    <PageShell
      title="Shop basics"
      subtitle="Set once. Every new product you add uses these defaults."
    >
      <BackToSettings />
      <ShopSettingsForm value={value} isExistingProfile={isExistingProfile} />
    </PageShell>
  );
}
