/**
 * GET /api/billing/catalog — expose the catalogue to the client.
 *
 * Returns packages (available + unavailable) stripped of any server-
 * only fields. `stripePriceEnv` is omitted — the server resolves price
 * ids at session time.
 */
import { NextResponse } from 'next/server';
import { PACKAGES, formatPackagePrice } from '@/lib/billing/catalog';
import { CAPABILITY_LABELS } from '@/lib/billing/capabilities';

export const dynamic = 'force-dynamic';

export async function GET(): Promise<NextResponse> {
  const packages = PACKAGES.map((p) => ({
    code: p.code,
    name: p.name,
    kind: p.kind,
    priceMinor: p.priceMinor,
    currency: p.currency,
    billingPeriod: p.billingPeriod,
    displayPrice: formatPackagePrice(p),
    grants: p.grants,
    grantLabels: p.grants.map((g) => CAPABILITY_LABELS[g] ?? g),
    market: p.market,
    available: p.available,
    receiptDescription: p.receiptDescription,
    disclosure: p.disclosure,
  }));
  return NextResponse.json({ packages });
}
