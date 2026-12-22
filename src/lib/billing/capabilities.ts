/**
 * NEX capability codes — the atomic unit of entitlement.
 *
 * Each paid package in `catalog.ts` grants one or more capabilities. The
 * entitlement layer (DB table `entitlement_grants`) records which owner
 * holds which capability, with its source (subscription, one-time
 * purchase, trial) and lifecycle timestamps.
 *
 * Capability codes are stable identifiers. Renaming a code is a
 * migration event. Adding a new code requires a corresponding catalog
 * entry and policy review.
 */

export const CAPABILITIES = {
  /** NEX Business tier — includes Vault + any Business-gated features. */
  BUSINESS: 'business',
  /** NEX Vault read/save. Implied by BUSINESS; may also be sold as-is. */
  VAULT: 'vault',
  /** Shop activation (UK or Asia regional price). */
  SHOP: 'shop',
  /** Auto-translate add-on. */
  TRANSLATOR: 'translator',
  /** Door Knocker starter/professional/elite — each a one-time package. */
  DOOR_KNOCKER_STARTER: 'door_knocker_starter',
  DOOR_KNOCKER_PROFESSIONAL: 'door_knocker_professional',
  DOOR_KNOCKER_ELITE: 'door_knocker_elite',
  /** Link Page tiers. Creator < Business < Pro; higher tiers imply lower. */
  LINK_PAGE_CREATOR: 'link_page_creator',
  LINK_PAGE_BUSINESS: 'link_page_business',
  LINK_PAGE_PRO: 'link_page_pro',
} as const;

export type CapabilityCode = (typeof CAPABILITIES)[keyof typeof CAPABILITIES];

/**
 * Human-readable capability labels. UI-facing copy — safe to display
 * on receipts, purchase history, and the Packages page.
 */
export const CAPABILITY_LABELS: Record<CapabilityCode, string> = {
  business: 'NEX Business',
  vault: 'NEX Vault',
  shop: 'NEX Shop',
  translator: 'Auto-translate',
  door_knocker_starter: 'Door Knocker — Starter',
  door_knocker_professional: 'Door Knocker — Professional',
  door_knocker_elite: 'Door Knocker — Elite',
  link_page_creator: 'NEX Link Page — Creator',
  link_page_business: 'NEX Link Page — Business',
  link_page_pro: 'NEX Link Page — Pro',
};
