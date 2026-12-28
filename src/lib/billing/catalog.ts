/**
 * NEX Universal Billing Catalogue — single source of truth for every
 * paid package in the application.
 *
 * Doctrine:
 *   1. No paid surface may define its own price in its own folder. If a
 *      feature charges money, it declares a package here and the UI
 *      reads display copy from this file.
 *   2. The Stripe price id is NEVER hardcoded. Each entry names the env
 *      var that holds its price id, so test/live mode and regional
 *      variants can flip without code changes.
 *   3. Prices are expressed in minor units (pence, cents, sen) for the
 *      display-side fallback only. Stripe is authoritative when a live
 *      price id is configured.
 *   4. `kind` determines Stripe Checkout mode:
 *        'recurring' -> mode: 'subscription'
 *        'one_time'  -> mode: 'payment'
 *   5. `grants` is the set of capability codes that must be activated
 *      when a payment for this package is CONFIRMED by Stripe webhook.
 *      The webhook is the only writer of entitlements.
 *   6. `available=false` entries render in the catalogue but cannot be
 *      checked out. Used to stage packages ahead of the owner approving
 *      their commercial policy.
 *
 * Commercial-policy decisions (grace period, refund terms, tax
 * treatment, Indonesia pricing, etc.) are tracked in the policy-
 * acceptance record and in the owner decisions list — this file carries
 * only the values that are safe to display pre-confirmation.
 */
import type { CapabilityCode } from './capabilities.ts';
import { CAPABILITIES } from './capabilities.ts';

/**
 * Billing period labels — must match Stripe recurring.interval when
 * the catalog is used to create a session. 'none' is reserved for
 * one-time packages.
 */
export type BillingPeriod = 'day' | 'week' | 'month' | 'year' | 'none';

export type PackageKind = 'recurring' | 'one_time';

export interface PackageDisclosure {
  /**
   * Immutable version string recorded with every policy acceptance.
   * Bump when any pre-confirmation disclosure changes. Older
   * acceptances keep their recorded version for audit.
   */
  policyVersion: string;
  /** Short selling line shown in the catalogue card. */
  tagline: string;
  /** Bullet points shown on the confirmation screen. */
  bullets: readonly string[];
  /**
   * Explicit auto-renewal disclosure for recurring packages. Empty for
   * one-time purchases.
   */
  renewalCopy: string;
  /** Cancellation instructions shown pre-confirmation. */
  cancellationCopy: string;
  /** Refund policy snippet referenced on the receipt + confirmation. */
  refundCopy: string;
}

export interface PackageMarket {
  /** ISO 3166-1 alpha-2 country codes this package is restricted to. */
  allowedCountries: readonly string[] | 'any';
  /** Visible label for the market block. */
  label: string;
}

export interface Package {
  /** Stable code used in URLs, Stripe metadata, and DB records. */
  code: string;
  /** UI display name. */
  name: string;
  /** 'recurring' => subscription; 'one_time' => payment. */
  kind: PackageKind;
  /** Minor-units price for display fallback — Stripe is authoritative. */
  priceMinor: number;
  /** ISO 4217 currency code. */
  currency: 'GBP' | 'EUR' | 'USD';
  /** 'month' | 'year' | ... for recurring; 'none' for one_time. */
  billingPeriod: BillingPeriod;
  /**
   * Env var name holding the Stripe price id. Resolved by
   * `priceIdForPackage()` at checkout time. Never hardcode a
   * price_... id in source.
   */
  stripePriceEnv: string;
  /** Capability codes granted when Stripe confirms payment. */
  grants: readonly CapabilityCode[];
  /** Pre-confirmation disclosures. */
  disclosure: PackageDisclosure;
  /** Market restriction + label. */
  market: PackageMarket;
  /**
   * When false, the UI renders the card but the checkout session route
   * refuses with `package_unavailable`. Flips to true per owner gate.
   */
  available: boolean;
  /** Short description used on receipts + history rows. */
  receiptDescription: string;
}

const VERSION_V1 = '2026-12-21.v1';

const DISCLOSURE_SHOP_RENEWAL =
  'Renews automatically each month at the displayed price. You will receive a reminder email 7 days before the first renewal and before any price change.';

const DISCLOSURE_TRANSLATOR_RENEWAL =
  'Renews automatically each month. Cancelling stops the next renewal; the current month remains active.';

const DISCLOSURE_BUSINESS_RENEWAL =
  'Business tier renews monthly in EUR. Includes NEX Vault. 30-day read-only grace is applied if payment lapses; files are preserved and reactivation restores full access.';

const DISCLOSURE_CANCEL_ANYTIME =
  'Cancel any time from the Billing page. Cancellation is effective at the end of the current paid period unless you request a refund within the refund window.';

const DISCLOSURE_REFUND_WINDOW_PENDING =
  'Refund policy for this package is pending final owner approval. Until confirmed, no non-refundable terms are implied — contact support to request a refund review.';

const DISCLOSURE_ONE_TIME_CANCEL =
  'This is a one-time purchase — there is no renewal. Delivery begins on confirmation.';

/**
 * The catalogue. Order is display order on the Packages page.
 *
 * Note on commercial policy: `available: true` is NOT a commercial-
 * policy decision. It only means "the technical path is complete". The
 * owner-sealed launch register (NX-LAUNCH-CONTROL) still gates when
 * each package may go live. `available: false` here is the conservative
 * default for every package whose price in Stripe has not been owner-
 * confirmed in this workstream.
 */
export const PACKAGES: readonly Package[] = [
  {
    code: 'business_eur_monthly',
    name: 'NEX Business',
    kind: 'recurring',
    priceMinor: 0, // display-only fallback; real amount comes from Stripe price
    currency: 'EUR',
    billingPeriod: 'month',
    stripePriceEnv: 'NEX_STRIPE_PRICE_BUSINESS_EUR',
    grants: [CAPABILITIES.BUSINESS, CAPABILITIES.VAULT],
    market: { allowedCountries: 'any', label: 'Worldwide (Ireland tax jurisdiction)' },
    // Disabled for limited free launch (2026-12-28 owner directive). Technical
    // path remains complete; flip back to true when paid checkout is authorised.
    available: false,
    receiptDescription: 'NEX Business monthly subscription — includes NEX Vault',
    disclosure: {
      policyVersion: VERSION_V1,
      tagline: 'Business features + NEX Vault storage, billed monthly in EUR.',
      bullets: [
        'Secure NEX Vault with private media storage.',
        'Business-grade entitlement in your NEX destination.',
        '30-day read-only grace if payment lapses; files are preserved.',
      ],
      renewalCopy: DISCLOSURE_BUSINESS_RENEWAL,
      cancellationCopy: DISCLOSURE_CANCEL_ANYTIME,
      refundCopy: DISCLOSURE_REFUND_WINDOW_PENDING,
    },
  },
  {
    code: 'shop_uk_monthly',
    name: 'NEX Shop — UK',
    kind: 'recurring',
    priceMinor: 999,
    currency: 'GBP',
    billingPeriod: 'month',
    stripePriceEnv: 'NEX_STRIPE_PRICE_SHOP_UK_GBP',
    grants: [CAPABILITIES.SHOP],
    market: { allowedCountries: ['GB'], label: 'United Kingdom' },
    available: false,
    receiptDescription: 'NEX Shop (UK) — monthly subscription',
    disclosure: {
      policyVersion: VERSION_V1,
      tagline: 'Activate your NEX Shop — UK pricing (GBP).',
      bullets: [
        'Publish up to 500 shop products.',
        'All personal NEX chat and destination features.',
        'Monthly billing in GBP.',
      ],
      renewalCopy: DISCLOSURE_SHOP_RENEWAL,
      cancellationCopy: DISCLOSURE_CANCEL_ANYTIME,
      refundCopy: DISCLOSURE_REFUND_WINDOW_PENDING,
    },
  },
  {
    code: 'shop_asia_monthly',
    name: 'NEX Shop — Asia',
    kind: 'recurring',
    priceMinor: 499,
    currency: 'GBP',
    billingPeriod: 'month',
    stripePriceEnv: 'NEX_STRIPE_PRICE_SHOP_ASIA_GBP',
    grants: [CAPABILITIES.SHOP],
    market: {
      allowedCountries: ['ID', 'MY', 'SG', 'TH', 'VN', 'PH'],
      label: 'Asia regional pricing',
    },
    available: false,
    receiptDescription: 'NEX Shop (Asia) — monthly subscription',
    disclosure: {
      policyVersion: VERSION_V1,
      tagline: 'Activate your NEX Shop — Asia regional pricing (GBP-denominated).',
      bullets: [
        'Publish up to 500 shop products.',
        'All personal NEX chat and destination features.',
        'Monthly billing in GBP; Indonesia-local currency support pending owner decision.',
      ],
      renewalCopy: DISCLOSURE_SHOP_RENEWAL,
      cancellationCopy: DISCLOSURE_CANCEL_ANYTIME,
      refundCopy: DISCLOSURE_REFUND_WINDOW_PENDING,
    },
  },
  {
    code: 'translator_monthly',
    name: 'Auto-translate add-on',
    kind: 'recurring',
    priceMinor: 299,
    currency: 'GBP',
    billingPeriod: 'month',
    stripePriceEnv: 'NEX_STRIPE_PRICE_TRANSLATOR_GBP',
    grants: [CAPABILITIES.TRANSLATOR],
    market: { allowedCountries: 'any', label: 'Worldwide' },
    // Technical path is complete for Translator: catalogue entry +
    // universal checkout route + signature-verified webhook grant +
    // server-authoritative entitlement resolver + /api/translator/status.
    // Disabled for limited free launch (2026-12-28 owner directive).
    // Commercial decisions (refund window, cancellation semantics,
    // provider selection) are still outstanding and are surfaced in the
    // launch register. Flip back to true when paid checkout is authorised.
    available: false,
    receiptDescription: 'NEX Auto-translate — monthly subscription',
    disclosure: {
      policyVersion: VERSION_V1,
      tagline: 'Two-way auto-translation on every NEX chat.',
      bullets: [
        'Translates both sides of a chat automatically.',
        'Flat monthly rate — no per-message charge.',
        'Preference is tied to your NEX account.',
      ],
      renewalCopy: DISCLOSURE_TRANSLATOR_RENEWAL,
      cancellationCopy: DISCLOSURE_CANCEL_ANYTIME,
      refundCopy: DISCLOSURE_REFUND_WINDOW_PENDING,
    },
  },
  {
    code: 'door_knocker_starter',
    name: 'Door Knocker — Starter',
    kind: 'one_time',
    priceMinor: 5500,
    currency: 'USD',
    billingPeriod: 'none',
    stripePriceEnv: 'NEX_STRIPE_PRICE_DOOR_KNOCKER_STARTER_USD',
    grants: [CAPABILITIES.DOOR_KNOCKER_STARTER],
    market: { allowedCountries: 'any', label: 'Worldwide (USD)' },
    available: false,
    receiptDescription: 'NEX Door Knocker — Starter (one-time)',
    disclosure: {
      policyVersion: VERSION_V1,
      tagline: '100 NEX-run introductions. One-time purchase.',
      bullets: [
        '100 doors knocked by NEX.',
        'Each opened door becomes a direct chat line to your destination.',
        'Campaign activates on confirmation.',
      ],
      renewalCopy: '',
      cancellationCopy: DISCLOSURE_ONE_TIME_CANCEL,
      refundCopy: DISCLOSURE_REFUND_WINDOW_PENDING,
    },
  },
  {
    code: 'door_knocker_professional',
    name: 'Door Knocker — Professional',
    kind: 'one_time',
    priceMinor: 9500,
    currency: 'USD',
    billingPeriod: 'none',
    stripePriceEnv: 'NEX_STRIPE_PRICE_DOOR_KNOCKER_PROFESSIONAL_USD',
    grants: [CAPABILITIES.DOOR_KNOCKER_PROFESSIONAL],
    market: { allowedCountries: 'any', label: 'Worldwide (USD)' },
    available: false,
    receiptDescription: 'NEX Door Knocker — Professional (one-time)',
    disclosure: {
      policyVersion: VERSION_V1,
      tagline: '200 NEX-run introductions. One-time purchase.',
      bullets: [
        '200 doors knocked by NEX.',
        'Each opened door becomes a direct chat line to your destination.',
        'Campaign activates on confirmation.',
      ],
      renewalCopy: '',
      cancellationCopy: DISCLOSURE_ONE_TIME_CANCEL,
      refundCopy: DISCLOSURE_REFUND_WINDOW_PENDING,
    },
  },
  {
    code: 'door_knocker_elite',
    name: 'Door Knocker — Elite',
    kind: 'one_time',
    priceMinor: 12500,
    currency: 'USD',
    billingPeriod: 'none',
    stripePriceEnv: 'NEX_STRIPE_PRICE_DOOR_KNOCKER_ELITE_USD',
    grants: [CAPABILITIES.DOOR_KNOCKER_ELITE],
    market: { allowedCountries: 'any', label: 'Worldwide (USD)' },
    available: false,
    receiptDescription: 'NEX Door Knocker — Elite (one-time)',
    disclosure: {
      policyVersion: VERSION_V1,
      tagline: '300 NEX-run introductions. One-time purchase.',
      bullets: [
        '300 doors knocked by NEX.',
        'Each opened door becomes a direct chat line to your destination.',
        'Campaign activates on confirmation.',
      ],
      renewalCopy: '',
      cancellationCopy: DISCLOSURE_ONE_TIME_CANCEL,
      refundCopy: DISCLOSURE_REFUND_WINDOW_PENDING,
    },
  },
  // -------------------------------------------------------------------------
  // NEX Link Page — authored under the master Link Page build directive.
  // `available: false` on all three until the owner authorises Stripe scope
  // extension beyond the Vault-only unpark (memory: NX Proposal 02 parked).
  // Prices below are PROPOSED USD reference prices from the Link Page
  // directive and remain subject to owner approval. Env vars are placeholders
  // — no live Stripe price id is bound here.
  // -------------------------------------------------------------------------
  {
    code: 'link_page_creator_monthly',
    name: 'NEX Link Page — Creator',
    kind: 'recurring',
    priceMinor: 299,
    currency: 'USD',
    billingPeriod: 'month',
    stripePriceEnv: 'NEX_STRIPE_PRICE_LINK_PAGE_CREATOR_USD',
    grants: [CAPABILITIES.LINK_PAGE_CREATOR],
    market: { allowedCountries: 'any', label: 'Worldwide (USD)' },
    available: false,
    receiptDescription: 'NEX Link Page — Creator monthly',
    disclosure: {
      policyVersion: VERSION_V1,
      tagline: 'Unlock creator themes, unlimited links and pageview analytics.',
      bullets: [
        'Access to the Creator theme pack.',
        'Unlimited links per page.',
        'Pageview + click analytics.',
      ],
      renewalCopy:
        'Renews automatically each month at the displayed price. Cancel anytime from Billing.',
      cancellationCopy: DISCLOSURE_CANCEL_ANYTIME,
      refundCopy: DISCLOSURE_REFUND_WINDOW_PENDING,
    },
  },
  {
    code: 'link_page_business_monthly',
    name: 'NEX Link Page — Business',
    kind: 'recurring',
    priceMinor: 599,
    currency: 'USD',
    billingPeriod: 'month',
    stripePriceEnv: 'NEX_STRIPE_PRICE_LINK_PAGE_BUSINESS_USD',
    grants: [CAPABILITIES.LINK_PAGE_BUSINESS, CAPABILITIES.LINK_PAGE_CREATOR],
    market: { allowedCountries: 'any', label: 'Worldwide (USD)' },
    available: false,
    receiptDescription: 'NEX Link Page — Business monthly',
    disclosure: {
      policyVersion: VERSION_V1,
      tagline: 'Business themes, custom header colours and priority support.',
      bullets: [
        'Everything in Creator.',
        'Business theme pack.',
        'Priority support for Link Page issues.',
      ],
      renewalCopy:
        'Renews automatically each month at the displayed price. Cancel anytime from Billing.',
      cancellationCopy: DISCLOSURE_CANCEL_ANYTIME,
      refundCopy: DISCLOSURE_REFUND_WINDOW_PENDING,
    },
  },
  {
    code: 'link_page_pro_monthly',
    name: 'NEX Link Page — Pro',
    kind: 'recurring',
    priceMinor: 999,
    currency: 'USD',
    billingPeriod: 'month',
    stripePriceEnv: 'NEX_STRIPE_PRICE_LINK_PAGE_PRO_USD',
    grants: [
      CAPABILITIES.LINK_PAGE_PRO,
      CAPABILITIES.LINK_PAGE_BUSINESS,
      CAPABILITIES.LINK_PAGE_CREATOR,
    ],
    market: { allowedCountries: 'any', label: 'Worldwide (USD)' },
    available: false,
    receiptDescription: 'NEX Link Page — Pro monthly',
    disclosure: {
      policyVersion: VERSION_V1,
      tagline: 'The flagship Link Page — every theme, every feature.',
      bullets: [
        'Everything in Business.',
        'Luxury + flagship theme pack.',
        'Earliest access to new Link Page features.',
      ],
      renewalCopy:
        'Renews automatically each month at the displayed price. Cancel anytime from Billing.',
      cancellationCopy: DISCLOSURE_CANCEL_ANYTIME,
      refundCopy: DISCLOSURE_REFUND_WINDOW_PENDING,
    },
  },
];

const PACKAGES_BY_CODE = new Map<string, Package>(PACKAGES.map((p) => [p.code, p]));

export function packageByCode(code: string): Package | null {
  return PACKAGES_BY_CODE.get(code) ?? null;
}

export function availablePackages(): readonly Package[] {
  return PACKAGES.filter((p) => p.available);
}

/**
 * Format a minor-units price using the package's currency.
 * Display-only — Stripe is authoritative at checkout time.
 */
export function formatPackagePrice(pkg: Package): string {
  const major = (pkg.priceMinor / 100).toFixed(2);
  const symbol =
    pkg.currency === 'GBP'
      ? '£'
      : pkg.currency === 'EUR'
      ? '€'
      : pkg.currency === 'USD'
      ? '$'
      : '';
  return `${symbol}${major}`;
}
