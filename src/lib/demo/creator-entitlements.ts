/**
 * NEX Creator entitlements — centralised tier definitions and
 * verification helpers (owner-approved commercial direction 2026-12-26).
 *
 * This file is the SINGLE place where per-tier limits and feature
 * flags live. UI components must read limits from here rather than
 * hardcoding their own numbers, so moving creators between tiers is
 * a one-line change rather than a grep-hunt.
 *
 * COMMERCIAL RULES ENFORCED HERE:
 *
 *   1. Verification is EARNED, not purchased. `isCreatorVerified`
 *      reads trust EVIDENCE only. It does not read `tier`. A paid
 *      subscription must never imply verification.
 *
 *   2. No paid feed ranking is advertised in this module. The Pro
 *      tier does NOT include `hasPriorityPlacement` or similar. If
 *      the owner later approves Featured Promotion, it will be a
 *      SEPARATE paid add-on, visibly labelled as promoted — never a
 *      hidden boost disguised as organic placement.
 *
 *   3. Nothing here implements billing or payments. Tier assignment
 *      is a data field today; subscription enforcement is REMAINING.
 *
 *   4. Premium is defined for forward-compatibility only — the
 *      owner has NOT approved Premium for launch. Do not advertise
 *      Premium features in any user-facing surface.
 */

export type CreatorTier = 'free' | 'pro' | 'premium';

export interface CreatorEntitlements {
  /** Maximum active gigs a creator may publish. */
  maxActiveGigs: number;
  /** Maximum portfolio items visible on the creator's profile. */
  maxPortfolioItems: number;
  /** Hire-intake attachment count cap (applies to briefs sent TO a
   *  creator at this tier). */
  hireAttachmentMaxCount: number;
  /** Hire-intake attachment per-file byte cap. */
  hireAttachmentMaxBytes: number;
  /** Feature flags — shape-ready, NOT enforced today. */
  features: {
    analytics: boolean;
    invoiceTemplates: boolean;
    savedTemplates: boolean;
    customBriefTemplates: boolean;
    customProfileUrl: boolean;
  };
}

const MB = 1024 * 1024;

export const CREATOR_ENTITLEMENTS: Record<CreatorTier, CreatorEntitlements> = {
  free: {
    maxActiveGigs: 1,
    maxPortfolioItems: 6,
    hireAttachmentMaxCount: 6,
    hireAttachmentMaxBytes: 8 * MB,
    features: {
      analytics: false,
      invoiceTemplates: false,
      savedTemplates: false,
      customBriefTemplates: false,
      customProfileUrl: false,
    },
  },
  pro: {
    // Owner-approved launch tier (billing REMAINING). Prices on the
    // commercial plan but NOT in the code — the code is price-free.
    maxActiveGigs: Number.MAX_SAFE_INTEGER,
    maxPortfolioItems: 24,
    hireAttachmentMaxCount: 10,
    hireAttachmentMaxBytes: 16 * MB,
    features: {
      analytics: true,
      invoiceTemplates: true,
      savedTemplates: true,
      customBriefTemplates: false,
      customProfileUrl: false,
    },
  },
  premium: {
    // Shape-ready. NOT APPROVED FOR LAUNCH. Do not advertise.
    maxActiveGigs: Number.MAX_SAFE_INTEGER,
    maxPortfolioItems: 48,
    hireAttachmentMaxCount: 20,
    hireAttachmentMaxBytes: 32 * MB,
    features: {
      analytics: true,
      invoiceTemplates: true,
      savedTemplates: true,
      customBriefTemplates: true,
      customProfileUrl: true,
    },
  },
};

export function getEntitlements(tier: CreatorTier): CreatorEntitlements {
  return CREATOR_ENTITLEMENTS[tier];
}

/**
 * Evidence-based verification check. A creator is "verified" ONLY
 * when their underlying trust record carries real verification
 * evidence — ID verified AND portfolio verified. This function
 * deliberately does not accept a tier and does not look at one.
 *
 * Owner rule (2026-12-26): verification must be earned, not purchased.
 */
export function isCreatorVerified(trust: {
  about: { verifiedCredentials: string[]; portfolioVerified: boolean };
}): boolean {
  const idVerified = trust.about.verifiedCredentials.some((c) =>
    /\bID verified\b/i.test(c),
  );
  return idVerified && trust.about.portfolioVerified === true;
}
