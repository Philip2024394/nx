import type { BillingMarket, ShopPlan } from './types';

/**
 * Shop plans — centrally configurable.
 * Prices expressed in minor units. UK = pence. Asia = pence (converted on display).
 * Billing is NOT activated in dev. No live charges without explicit owner approval.
 */
export const SHOP_PLANS: Record<ShopPlan['id'], ShopPlan> = {
  free: {
    id: 'free',
    market: null,
    priceMinor: null,
    currency: null,
    productAllowance: 5,
    billingPeriod: 'none',
  },
  uk_monthly: {
    id: 'uk_monthly',
    market: 'UK',
    priceMinor: 999, // £9.99 / month
    currency: 'GBP',
    productAllowance: 500, // configurable; NOT advertised as "unlimited"
    billingPeriod: 'monthly',
  },
  asia_monthly: {
    id: 'asia_monthly',
    market: 'ASIA',
    priceMinor: 499, // £4.99 / month
    currency: 'GBP',
    productAllowance: 500,
    billingPeriod: 'monthly',
  },
};

export function planForMarket(market: BillingMarket): ShopPlan {
  return market === 'UK' ? SHOP_PLANS.uk_monthly : SHOP_PLANS.asia_monthly;
}

export function formatPrice(minor: number, currency: string): string {
  const major = (minor / 100).toFixed(2);
  const symbol = currency === 'GBP' ? '£' : currency === 'USD' ? '$' : currency === 'EUR' ? '€' : '';
  return `${symbol}${major}`;
}
