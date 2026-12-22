/**
 * Account preference resolvers.
 *
 * Every enforcement call-site (profile page, offers listing, messages
 * POST, statuses POST/GET) must read account preferences through this
 * module. That way the "absent = default" semantics are expressed in
 * exactly one place, and the defaults match the SQL defaults in
 * migration 0009 (REVIEW ONLY until applied).
 *
 * These helpers are intentionally pure. They take a NexUser (or a
 * subset) and return a resolved boolean / enum value. They never read
 * the store, never touch cookies, and never throw.
 */

import type { NexUser, ProfileVisibility } from '@/lib/types';

type UserPrefs = Pick<
  NexUser,
  'shopEnabled' | 'statusEnabled' | 'acceptsEnquiries' | 'profileVisibility'
>;

export function isShopEnabled(user: UserPrefs | null | undefined): boolean {
  if (!user) return true;
  return user.shopEnabled !== false;
}

export function isStatusEnabled(user: UserPrefs | null | undefined): boolean {
  if (!user) return true;
  return user.statusEnabled !== false;
}

export function acceptsEnquiries(user: UserPrefs | null | undefined): boolean {
  if (!user) return true;
  return user.acceptsEnquiries !== false;
}

export function profileVisibilityOf(
  user: UserPrefs | null | undefined,
): ProfileVisibility {
  if (!user) return 'public';
  const v = user.profileVisibility;
  if (v === 'contacts' || v === 'hidden') return v;
  return 'public';
}

/**
 * True when a visitor is permitted to view this owner's profile at
 * /[slug]. The "contacts" case is decided by the caller passing
 * `isAcceptedContact`; this helper only encodes the policy.
 *
 *   public   → always true
 *   hidden   → true only when the viewer is the owner themselves
 *   contacts → true for the owner OR an accepted contact
 */
export function canViewProfile(args: {
  owner: UserPrefs;
  viewerIsOwner: boolean;
  isAcceptedContact: boolean;
}): boolean {
  const v = profileVisibilityOf(args.owner);
  if (args.viewerIsOwner) return true;
  if (v === 'public') return true;
  if (v === 'hidden') return false;
  // v === 'contacts'
  return args.isAcceptedContact;
}

/**
 * Reasons a new first-message POST may be rejected on top of the
 * existing checks (self-messaging, rate limits, etc.). The messages
 * route only applies these when there is no existing conversation
 * between the viewer and the owner — once a conversation exists,
 * both sides continue to flow regardless of these flags.
 */
export type FirstMessageBlockReason =
  | 'shop_disabled'
  | 'enquiries_closed'
  | 'profile_hidden';

export function firstMessageBlockReason(args: {
  owner: UserPrefs;
  viewerIsAcceptedContact: boolean;
}): FirstMessageBlockReason | null {
  if (!isShopEnabled(args.owner)) return 'shop_disabled';
  if (!acceptsEnquiries(args.owner)) return 'enquiries_closed';
  const v = profileVisibilityOf(args.owner);
  if (v === 'hidden') return 'profile_hidden';
  if (v === 'contacts' && !args.viewerIsAcceptedContact) return 'profile_hidden';
  return null;
}
