/**
 * NEX Find It — read-only customer/seller view helpers.
 *
 * Sealed 2027-01-01. Thin re-export layer so UI code doesn't duplicate
 * the list+filter logic the store already exposes. This file MUST NOT
 * mutate store state — it is strictly a read facade so that the foundation
 * `store.ts` stays the single writer (doctrine §6: do not modify the
 * foundation).
 *
 * Why this exists rather than adding to store.ts:
 *   • `store.ts` exports `listFindItRequests(customerRef?)` and
 *     `getFindItRequest(id)`. The UI wanted slightly friendlier names
 *     (`listRequestsForCustomer`, `getFindItRequest` already exists).
 *   • We also need an "offers-by-request" read that happens to already
 *     exist as `listOffersForRequest`. Re-exported here for symmetry so
 *     all the find-it UI imports sit behind one module.
 */

import {
  getFindItRequest,
  listFindItRequests,
  listOffersForRequest,
} from './store';
import type { FindItOffer, FindItRequest } from './types';

/** Customer-scoped request list. */
export function listRequestsForCustomer(customerRef: string): FindItRequest[] {
  return listFindItRequests(customerRef);
}

/** Offers for a single request — thin alias. */
export function listOffersByRequestId(requestId: string): FindItOffer[] {
  return listOffersForRequest(requestId);
}

/** Re-export so callers only need to import from this module. */
export { getFindItRequest };

export type { FindItOffer, FindItRequest };
