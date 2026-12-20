/**
 * NEX Status — access policy.
 *
 * Pure predicate. Given an actor and a status, decides whether the actor
 * may READ the status item (and by extension view its media). Mirrors
 * the shape of `storage-boundary` so the matrix can be unit-tested
 * exhaustively without any store dependency.
 *
 * The caller is responsible for resolving whether the actor is a
 * contact of the owner — this module does not read the store. Keeping
 * it pure means tests can cover every audience × actor combination
 * without fixtures, and route handlers compose it with a single
 * `isContact` lookup.
 *
 * Section 10 D1 is still owner-pending: this policy treats
 * `audience`/`audienceUserIds` as IMMUTABLE after publish for the
 * current batch. If the owner later approves audience editing, add a
 * `mutableAudiences: boolean` field on Status and gate the mutation
 * route on it — this predicate does not need to change.
 */

import type { Status } from '../types';

export interface StatusAccessIntent {
  /** Actor's internal user id. For guests this is their guest user id. */
  actorUserId: string;
  /** Pre-resolved: is the actor an accepted contact of status.ownerUserId? */
  actorIsContactOfOwner: boolean;
  status: Status;
}

export type StatusAccessDecision =
  | { allow: true; reason: string }
  | { allow: false; code: StatusAccessDenyCode; reason: string };

export type StatusAccessDenyCode =
  | 'status_deleted'
  | 'status_expired'
  | 'audience_private_owner_only'
  | 'audience_contacts_requires_contact'
  | 'audience_selected_not_in_list'
  | 'unclassified_audience';

export function statusAccess(intent: StatusAccessIntent): StatusAccessDecision {
  const { actorUserId, actorIsContactOfOwner, status } = intent;

  // Owner can always see their own row (including expired ones, so the
  // viewer can render a "this has expired" screen).
  if (actorUserId === status.ownerUserId) {
    return { allow: true, reason: 'actor is the status owner' };
  }

  if (status.lifecycle === 'deleted') {
    return { allow: false, code: 'status_deleted', reason: 'status is deleted' };
  }
  if (status.lifecycle === 'expired') {
    return { allow: false, code: 'status_expired', reason: 'status has expired' };
  }

  switch (status.audience) {
    case 'private':
      return {
        allow: false,
        code: 'audience_private_owner_only',
        reason: 'status is private; only the owner may view it',
      };
    case 'contacts':
      if (!actorIsContactOfOwner) {
        return {
          allow: false,
          code: 'audience_contacts_requires_contact',
          reason: 'status audience is contacts; actor is not an accepted contact',
        };
      }
      return { allow: true, reason: 'actor is an accepted contact of the owner' };
    case 'selected':
      if (!status.audienceUserIds.includes(actorUserId)) {
        return {
          allow: false,
          code: 'audience_selected_not_in_list',
          reason: 'status audience is selected; actor is not on the allowlist',
        };
      }
      return { allow: true, reason: 'actor is on the selected-audience allowlist' };
    default:
      // Defensive: unknown audience → deny.
      return {
        allow: false,
        code: 'unclassified_audience',
        reason: 'unknown audience value',
      };
  }
}

/** Convenience: throws with a 403 shape for routes that want fail-fast. */
export class StatusAccessError extends Error {
  readonly code: StatusAccessDenyCode;
  constructor(code: StatusAccessDenyCode, reason: string) {
    super(reason);
    this.name = 'StatusAccessError';
    this.code = code;
  }
}

export function assertStatusAccess(intent: StatusAccessIntent): void {
  const d = statusAccess(intent);
  if (!d.allow) throw new StatusAccessError(d.code, d.reason);
}
