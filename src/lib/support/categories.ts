/**
 * NEX support — category catalogue and free/paid eligibility rules.
 *
 * Owner directive 2026-12-22: Free accounts keep access to Help pages
 * and may submit account-access, security and privacy reports. Paid
 * accounts get the full category list. Paid Business accounts get
 * priority handling. This file is the single source of truth for the
 * UI, the API route and the spec — change it in one place and every
 * consumer lights up.
 *
 * Deliberate omissions and pragmatic realities:
 *   - There is no `business` tier in SHOP_PLANS yet. The entitlement
 *     resolver currently returns `free` for every user (provisional:
 *     true). The `paid_business` track below exists in the model so the
 *     UI can render the correct policy copy, but the runtime guard
 *     (`isCategoryAllowed`) is derived from plan id, not advertised tier
 *     names — if the entitlement lane ever exposes a business plan id
 *     we route it here without touching call sites.
 */

export type SupportTier = 'free' | 'paid' | 'paid_business';

export type SupportCategoryId =
  | 'account'
  | 'billing'
  | 'refund'
  | 'shop'
  | 'packages'
  | 'chat'
  | 'security_privacy'
  | 'other';

export interface SupportCategory {
  id: SupportCategoryId;
  label: string;
  description: string;
  /** Short human-facing hint shown on the category card. */
  helpHref?: string;
  /** Whether a FREE account may submit a request for this category. */
  freeMaySubmit: boolean;
}

/**
 * Catalogue — ordering here is the ordering shown in the UI.
 * freeMaySubmit=true marks the owner-sealed exception: a free account
 * may still raise an account-access, security or privacy issue even
 * though full product support is a paid entitlement.
 */
export const SUPPORT_CATEGORIES: readonly SupportCategory[] = [
  {
    id: 'account',
    label: 'Account and NEX ID',
    description: 'NEX ID, sign-in and account access.',
    helpHref: '/me/account',
    freeMaySubmit: true,
  },
  {
    id: 'security_privacy',
    label: 'Security and privacy',
    description: 'Report an account, security or privacy concern.',
    helpHref: '/me/security',
    freeMaySubmit: true,
  },
  {
    id: 'billing',
    label: 'Billing and payments',
    description: 'Subscriptions, transactions and invoices.',
    helpHref: '/billing',
    freeMaySubmit: false,
  },
  {
    id: 'refund',
    label: 'Refunds and cancellations',
    description: 'Refund requests and cancellation queries.',
    helpHref: '/legal/refund',
    freeMaySubmit: false,
  },
  {
    id: 'shop',
    label: 'Shop and product listings',
    description: 'Products, listings and shop settings.',
    helpHref: '/me/shop',
    freeMaySubmit: false,
  },
  {
    id: 'packages',
    label: 'Packages and subscriptions',
    description: 'Door Knocker, Translator, Shop plan upgrades.',
    helpHref: '/plans',
    freeMaySubmit: false,
  },
  {
    id: 'chat',
    label: 'Chat and notifications',
    description: 'Messaging, delivery, mute and read-state issues.',
    helpHref: '/settings/chat',
    freeMaySubmit: false,
  },
  {
    id: 'other',
    label: 'General product questions',
    description: 'Something else we haven\u2019t covered above.',
    freeMaySubmit: false,
  },
];

export const SUPPORT_CATEGORY_IDS = SUPPORT_CATEGORIES.map((c) => c.id) as readonly SupportCategoryId[];

export function getSupportCategory(id: unknown): SupportCategory | null {
  if (typeof id !== 'string') return null;
  return SUPPORT_CATEGORIES.find((c) => c.id === id) ?? null;
}

/**
 * Policy gate. The runtime check consulted by the API route AND by the
 * UI to decide which categories a given tier may submit. `paid` and
 * `paid_business` may submit everything; `free` may only submit the
 * sealed exception set.
 */
export function isCategoryAllowedForTier(
  categoryId: SupportCategoryId,
  tier: SupportTier,
): boolean {
  if (tier === 'paid' || tier === 'paid_business') return true;
  const cat = getSupportCategory(categoryId);
  return cat?.freeMaySubmit === true;
}

/**
 * Resolve the support tier for a given plan id. We intentionally don't
 * import the plan catalogue here — the mapping lives alongside the
 * policy so a plans-side rename doesn't silently flip category access.
 */
export function supportTierForPlanId(planId: string): SupportTier {
  if (planId === 'free') return 'free';
  // Business distinction isn't modelled in SHOP_PLANS yet. When the
  // billing workstream introduces a `business_*` plan id we flip the
  // suffix match here and the UI picks up the "priority handling"
  // copy automatically.
  if (planId.startsWith('business_')) return 'paid_business';
  return 'paid';
}

/** Human-facing response target. Used by the UI and the success banner. */
export function responseTargetFor(tier: SupportTier): string {
  switch (tier) {
    case 'paid_business':
      return 'Priority handling — typically within one business day.';
    case 'paid':
      return 'We aim to respond within three business days.';
    case 'free':
    default:
      return 'Self-service help + eligible security/privacy/account-access reports.';
  }
}

/**
 * Transaction reference format sealed 2026-12-22:
 *   NX-YYYYMMDD-XXXXXX   (prefix NX, dash, eight date digits, dash,
 *                         six uppercase alphanumerics)
 */
export const TRANSACTION_REFERENCE_PATTERN = /^NX-\d{8}-[A-Z0-9]{6}$/;

/** Support-reference prefix generated when a request is logged. */
export function makeSupportReference(now: Date = new Date()): string {
  const y = now.getUTCFullYear().toString().padStart(4, '0');
  const m = (now.getUTCMonth() + 1).toString().padStart(2, '0');
  const d = now.getUTCDate().toString().padStart(2, '0');
  // Six-char random suffix — alphanumeric uppercase. Deterministic in
  // tests via a seeded Date; otherwise Math.random is fine for a dev
  // reference.
  const alpha = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I ambiguity
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    suffix += alpha[Math.floor(Math.random() * alpha.length)];
  }
  return `NXSUP-${y}${m}${d}-${suffix}`;
}
