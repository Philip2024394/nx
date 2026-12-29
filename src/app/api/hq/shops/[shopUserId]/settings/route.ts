/**
 * PATCH /api/hq/shops/[shopUserId]/settings
 *
 * Save the shop-level ShopProfile (currency, independent delivery
 * flags, home country, local/export delivery zones, pickup) for an
 * HQ-managed shop account.
 *
 * Owner-sealed 2026-12-29 (corrections 1–4 applied). Shares validation,
 * migration, and normalisation with the seller surface at
 * /api/shop/settings via `@/lib/shop/shop-profile-schema`. HQ writes on
 * behalf of the shop owner and does not enforce commercial gates.
 *
 * PATCH semantics are COMPLETE-PROFILE — the body must carry the full
 * ShopProfile shape. Partial bodies are rejected by the shared schema.
 */
import 'server-only';
import { NextResponse, type NextRequest } from 'next/server';
import { requireHqPermission } from '@/lib/hq/server/require-hq-permission';
import {
  updateHqManagedUser,
  type HqProfilePatch,
} from '@/lib/hq/accounts/store';
import { appendHqAuditEvent } from '@/lib/hq/audit/write';
import { parseShopProfileBody } from '@/lib/shop/shop-profile-schema';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ shopUserId: string }> },
): Promise<NextResponse> {
  const { shopUserId } = await params;
  const gate = await requireHqPermission(req, {
    // Shop basics govern every product upload — reuse the products:write
    // gate so HQ staff who can edit products can also edit basics.
    permission: 'hq:products:write',
    targetUserId: shopUserId,
  });
  if (!gate.ok) return gate.response;

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: 'bad_json' }, { status: 400 });
  }
  const result = parseShopProfileBody(raw);
  if (!result.ok || !result.data) {
    return NextResponse.json(
      { error: 'validation', issues: result.errors ?? [] },
      { status: 400 },
    );
  }

  const profile = result.data;
  const patch: HqProfilePatch = { shopProfile: profile };
  const updated = await updateHqManagedUser(shopUserId, patch, gate.ctx.user.id);
  if (!updated) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }

  await appendHqAuditEvent({
    req,
    actorNexId: gate.ctx.user.id,
    actorRole: gate.ctx.role,
    action: 'shop.settings.updated_by_hq',
    target: { table: 'users', id: shopUserId },
    details: {
      account_user_id: shopUserId,
      baseCurrency: profile.baseCurrency,
      baseCurrencyIsExplicit: profile.baseCurrencyIsExplicit,
      homeCountry: profile.homeCountry,
      offersLocalDelivery: profile.offersLocalDelivery,
      offersInternationalShipping: profile.offersInternationalShipping,
      offersPickup: profile.offersPickup,
      localScope: profile.localScope,
      cityZones_count: profile.cityZones.length,
      exportCountries_count: profile.exportCountries.length,
      pickupIsFree: profile.pickupIsFree,
    },
  });
  return NextResponse.json({ ok: true, shopProfile: profile });
}
