/**
 * GET /api/billing/history — list purchases + active subscriptions +
 * granted capabilities for the caller.
 *
 * Reads are owner-scoped. Writes do not happen here.
 */
import { NextResponse } from 'next/server';
import { getVisitorOrNull } from '@/lib/session/session';
import { admin } from '@/lib/server/supabase-admin';
import { packageByCode, formatPackagePrice } from '@/lib/billing/catalog';
import { CAPABILITY_LABELS, type CapabilityCode } from '@/lib/billing/capabilities';

export const dynamic = 'force-dynamic';

export async function GET(): Promise<NextResponse> {
  const me = await getVisitorOrNull();
  if (!me) return NextResponse.json({ error: 'no_session' }, { status: 401 });

  const client = admin();

  const [purchases, subscriptions, grants] = await Promise.all([
    client.from('purchases')
      .select('id, package_code, amount_minor, currency, status, transaction_reference, created_at')
      .eq('owner_id', me.id)
      .order('created_at', { ascending: false })
      .limit(100),
    client.from('subscriptions')
      .select('provider_subscription_id, plan_code, status, current_period_end, expired_at, updated_at')
      .eq('owner_id', me.id)
      .order('updated_at', { ascending: false })
      .limit(50),
    client.from('entitlement_grants')
      .select('capability_code, source, source_ref, state, active_until, grace_until, updated_at')
      .eq('owner_id', me.id)
      .order('updated_at', { ascending: false }),
  ]);

  const purchaseRows = (purchases.data ?? []).map((r) => {
    const pkg = packageByCode(r.package_code);
    return {
      id: r.id,
      packageCode: r.package_code,
      name: pkg?.name ?? r.package_code,
      amountMinor: Number(r.amount_minor),
      currency: r.currency,
      displayAmount: pkg
        ? formatPackagePrice({ ...pkg, priceMinor: Number(r.amount_minor), currency: r.currency as 'GBP' | 'EUR' | 'USD' })
        : `${(Number(r.amount_minor) / 100).toFixed(2)} ${r.currency}`,
      status: r.status,
      transactionReference: r.transaction_reference,
      createdAt: r.created_at,
    };
  });

  const subscriptionRows = (subscriptions.data ?? []).map((r) => ({
    id: r.provider_subscription_id,
    planCode: r.plan_code,
    status: r.status,
    currentPeriodEnd: r.current_period_end,
    expiredAt: r.expired_at,
    updatedAt: r.updated_at,
  }));

  const grantRows = (grants.data ?? []).map((r) => ({
    capabilityCode: r.capability_code as CapabilityCode,
    capabilityLabel: CAPABILITY_LABELS[r.capability_code as CapabilityCode] ?? r.capability_code,
    source: r.source,
    sourceRef: r.source_ref,
    state: r.state,
    activeUntil: r.active_until,
    graceUntil: r.grace_until,
    updatedAt: r.updated_at,
  }));

  return NextResponse.json({
    purchases: purchaseRows,
    subscriptions: subscriptionRows,
    grants: grantRows,
  });
}
