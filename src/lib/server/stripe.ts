/**
 * Stripe server client — SERVER ONLY.
 *
 * Reads env on first use:
 *   NEX_STRIPE_SECRET_KEY            — sk_test_...
 *   NEX_STRIPE_WEBHOOK_SECRET        — whsec_...
 *   NEX_STRIPE_PRICE_BUSINESS_EUR    — price_... (Ireland EUR)
 *
 * The owner mandate is TEST MODE ONLY for the current phase. If the
 * secret key is prefixed `sk_live_` and the environment is not
 * explicitly whitelisted (NEX_ALLOW_STRIPE_LIVE=1), the factory throws
 * — a belt-and-braces guard against pushing live credentials before
 * stage-6 governance approves live mode.
 */
import 'server-only';
import Stripe from 'stripe';

if (typeof window !== 'undefined') {
  throw new Error('server_only_module_imported_in_browser');
}

let cached: Stripe | null = null;

export function stripeClient(): Stripe {
  if (cached) return cached;
  const key = process.env.NEX_STRIPE_SECRET_KEY ?? '';
  if (!key) throw new Error('stripe_secret_missing');
  if (key.startsWith('sk_live_') && process.env.NEX_ALLOW_STRIPE_LIVE !== '1') {
    throw new Error('stripe_live_mode_not_authorised');
  }
  cached = new Stripe(key);
  return cached;
}

export function stripeWebhookSecret(): string {
  const s = process.env.NEX_STRIPE_WEBHOOK_SECRET ?? '';
  if (!s) throw new Error('stripe_webhook_secret_missing');
  return s;
}

export function stripeBusinessPriceId(): string {
  const p = process.env.NEX_STRIPE_PRICE_BUSINESS_EUR ?? '';
  if (!p) throw new Error('stripe_business_price_missing');
  return p;
}
