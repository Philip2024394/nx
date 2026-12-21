/**
 * Resolve Stripe price ids from the catalogue — SERVER ONLY.
 *
 * Every paid package names its price-id env var in `catalog.ts`.
 * This module reads that env at call time so a rotation or a
 * test↔live flip never touches application code.
 *
 * The sole live-mode promotion gate stays in `stripe.ts`
 * (NEX_ALLOW_STRIPE_LIVE=1). This helper refuses to serve a price
 * whose env var is unset — protecting the checkout route from
 * silently binding `undefined` into a Stripe session.
 */
import 'server-only';
import type { Package } from '@/lib/billing/catalog';
import { stripeClient } from './stripe';

if (typeof window !== 'undefined') {
  throw new Error('server_only_module_imported_in_browser');
}

export function priceIdForPackage(pkg: Package): string {
  const v = process.env[pkg.stripePriceEnv] ?? '';
  if (!v) throw new Error(`stripe_price_missing:${pkg.stripePriceEnv}`);
  return v;
}

/**
 * Resolve the authoritative display amount for a package, consulting
 * Stripe when the env is set. Returns the live amount in minor units
 * and the currency Stripe has recorded; falls back to the catalogue
 * values when the env is unset so the checkout confirm screen can
 * still render during pre-launch staging.
 *
 * Never trust `pkg.priceMinor` for display when `stripePriceEnv` is
 * set — it is a fallback / sentinel only.
 */
export interface ResolvedPrice {
  amountMinor: number;
  currency: string;
  /** 'stripe' when fetched from the price object; 'catalog' when fallback. */
  source: 'stripe' | 'catalog';
}

export async function resolveDisplayPrice(pkg: Package): Promise<ResolvedPrice> {
  const envValue = process.env[pkg.stripePriceEnv] ?? '';
  if (!envValue) {
    return {
      amountMinor: pkg.priceMinor,
      currency: pkg.currency,
      source: 'catalog',
    };
  }
  try {
    const stripe = stripeClient();
    const price = await stripe.prices.retrieve(envValue);
    return {
      amountMinor: price.unit_amount ?? pkg.priceMinor,
      currency: (price.currency ?? pkg.currency).toUpperCase(),
      source: 'stripe',
    };
  } catch {
    return {
      amountMinor: pkg.priceMinor,
      currency: pkg.currency,
      source: 'catalog',
    };
  }
}

/**
 * Generate a short, human-visible NEX transaction reference. Not a
 * cryptographic secret; only a stable label stapled to receipts and
 * the policy-acceptance record.
 *
 * Format: `NX-YYYYMMDD-XXXXXX` where the trailing block is base36 from
 * randomBytes, trimmed to 6 chars.
 */
import { randomBytes } from 'node:crypto';

export function mintTransactionReference(): string {
  const d = new Date();
  const yyyy = String(d.getUTCFullYear());
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const n = parseInt(randomBytes(4).toString('hex'), 16);
  const tail = n.toString(36).toUpperCase().padStart(6, '0').slice(-6);
  return `NX-${yyyy}${mm}${dd}-${tail}`;
}
