/**
 * NEX Status — contribution-eligibility policy.
 *
 * Owner directive 2026-12-20 (SHARED STATUS CONTRIBUTIONS) requires
 * server-side enforcement of who may contribute to which Status —
 * never UI-only gating. This module is the single predicate that both
 * the contribute endpoint and the feed response consult.
 *
 * It is a PURE function, the same way `status-access.ts` is, so every
 * owner × actor × policy combination can be unit-tested without a
 * fixture store. The caller is responsible for resolving:
 *   - whether the actor is an accepted contact of the parent's owner
 *   - whether the actor is authenticated (non-guest)
 *
 * A contribution is a child Status row. It inherits the parent's
 * audience and expiry; the contributor can never change those. The
 * owner retains full control (removal + policy toggles).
 *
 * Security rules the predicate enforces:
 *   - Contributions are disabled by default (policy = 'nobody').
 *   - Owner cannot contribute to their own Status — they POST
 *     /api/statuses as a new own-row instead.
 *   - Contribution is only valid when the parent is still published
 *     and viewable (deleted / expired parents reject).
 *   - 'contacts' policy requires accepted-contact status.
 *   - 'selected' policy requires the actor to be on the owner's
 *     contribution allowlist for THIS parent Status.
 */

import type { Status } from '../types';

export interface ContributeIntent {
  /** Actor's internal user id. */
  actorUserId: string;
  /** Pre-resolved: is the actor an accepted contact of parent.ownerUserId? */
  actorIsContactOfOwner: boolean;
  /** The parent Status the actor is trying to contribute to. */
  parent: Status;
}

export type ContributeDecision =
  | { allow: true; reason: string }
  | { allow: false; code: ContributeDenyCode; reason: string };

export type ContributeDenyCode =
  | 'parent_not_viewable'
  | 'parent_is_a_contribution'
  | 'owner_cannot_contribute_to_self'
  | 'contribution_disabled'
  | 'contribution_requires_contact'
  | 'contribution_not_in_allowlist'
  | 'unclassified_contribution_policy';

export function canContribute(intent: ContributeIntent): ContributeDecision {
  const { actorUserId, actorIsContactOfOwner, parent } = intent;

  // Parent must be a live, top-level Status.
  if (parent.lifecycle !== 'published') {
    return {
      allow: false,
      code: 'parent_not_viewable',
      reason: `parent status is ${parent.lifecycle}`,
    };
  }
  if (parent.parentStatusId !== null || parent.contributorUserId !== null) {
    // Contributions-of-contributions are not supported — the attach
    // point must be an own-row to keep ownership + cascade semantics
    // simple.
    return {
      allow: false,
      code: 'parent_is_a_contribution',
      reason: 'cannot contribute to a contribution',
    };
  }

  if (parent.ownerUserId === actorUserId) {
    return {
      allow: false,
      code: 'owner_cannot_contribute_to_self',
      reason: 'the status owner posts to their own feed via /api/statuses',
    };
  }

  switch (parent.contributionPolicy) {
    case 'nobody':
      return {
        allow: false,
        code: 'contribution_disabled',
        reason: 'owner has not enabled contributions on this status',
      };
    case 'contacts':
      if (!actorIsContactOfOwner) {
        return {
          allow: false,
          code: 'contribution_requires_contact',
          reason: 'contributions require an accepted-contact relationship with the owner',
        };
      }
      return { allow: true, reason: 'actor is an accepted contact of the owner' };
    case 'selected':
      if (!parent.contributionAllowlist.includes(actorUserId)) {
        return {
          allow: false,
          code: 'contribution_not_in_allowlist',
          reason: 'actor is not on the owner-selected contributor allowlist',
        };
      }
      return { allow: true, reason: 'actor is on the owner-selected contributor allowlist' };
    default:
      return {
        allow: false,
        code: 'unclassified_contribution_policy',
        reason: 'unknown contribution policy value',
      };
  }
}
