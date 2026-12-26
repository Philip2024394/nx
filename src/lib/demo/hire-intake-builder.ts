/**
 * NEX Hire — intake builder.
 *
 * Two customer journeys both land directly in the shared NEX chat
 * (there is no intermediate Hire page for either of them):
 *
 *   1. ADVERTISED — Customer taps "Hire creator" on a specific
 *      published gig on /creator. This builder constructs an
 *      `AdvertisedBrief` pre-filled from that gig.
 *
 *   2. CUSTOM — Customer taps "Discuss a different project" on the
 *      Creator profile (the feed post itself). No gig is referenced.
 *      This builder constructs a `CustomBrief` with an empty
 *      `description`; the customer describes their requirements in the
 *      chat itself. The pinned-brief UI renders an "awaiting your
 *      details" state for this case.
 *
 * Both outputs conform to the same `HireIntake` shape so the shared
 * NEX chat can key off `brief.route` to render the appropriate pinned
 * brief. Non-Hire conversations do not carry a `HireIntake` at all.
 *
 * Commercial neutrality:
 *   Nothing here encodes a commission, subscription, fee, or payment
 *   flow. Payment safety is communicated at the chat UI layer via a
 *   dedicated notice, not here.
 *
 * Isolation:
 *   The output is written to `sessionStorage` by the caller using the
 *   `hireIntakeStorageKey` namespace. This module performs no I/O.
 *   Attachment blobs (when a Hire conversation acquires them) live in
 *   IndexedDB via `hire-attachment-store.ts`.
 */

import type {
  AdvertisedBrief,
  CustomBrief,
  HireIntake,
} from './hire-types';
import type { DemoCreatorIdentity, DemoCreatorService } from './creator-services';

// `makeDemoConversationId` previously lived here; it has been extracted
// to `./conversation-id` so both Hire and ordinary personal
// conversation entry points can share it without reaching into a
// Hire-named module. Import it directly from `./conversation-id`.

/** Build a complete `HireIntake` whose `brief.route` is 'advertised',
 *  pre-filled from the gig the customer tapped. Pure function — no
 *  I/O, no side effects.
 *
 *  `packageId` must be one of `service.packages[*].id`; if not found,
 *  the first package is used as a safe fallback so the customer still
 *  lands in chat with a valid structured brief. */
export function buildAdvertisedIntakeFromService(
  service: DemoCreatorService,
  packageId: string,
): HireIntake {
  const { creator, product, packages } = service;
  const chosen = packages.find((p) => p.id === packageId) ?? packages[0]!;

  const brief: AdvertisedBrief = {
    route: 'advertised',
    packageId: chosen.id,
    notesToCreator: '',
    attachments: [],
  };

  return {
    creatorId: creator.id,
    creatorDisplayName: creator.displayName,
    creatorHandle: creator.handle,
    creatorProfileImage: creator.profileImage,
    creatorRating: creator.rating,
    serviceId: product.id,
    serviceName: product.name,
    serviceTagline: creator.tagline,
    currency: product.currency,
    originatingPackageId: chosen.id,
    brief,
    createdAtISO: new Date().toISOString(),
  };
}

/** Build a `HireIntake` whose `brief.route` is 'custom' for the
 *  "Discuss a different project" path. Takes the creator identity plus
 *  the service from which the customer is browsing (so referral context
 *  — serviceId/serviceName/currency — is still captured) and produces a
 *  brief with an empty description. The customer completes the
 *  description inside the chat itself.
 *
 *  Pure function — no I/O, no side effects. */
export function buildCustomIntakeForCreator(
  service: DemoCreatorService,
  creator: DemoCreatorIdentity = service.creator,
): HireIntake {
  const brief: CustomBrief = {
    route: 'custom',
    // Empty description is the signal that the customer will describe
    // their project in-chat. `CustomBrief.description` remains `string`
    // because an empty string is a valid "awaiting details" state; the
    // form-based entry still requires non-empty text before submission.
    description: '',
    budget: { kind: 'open' },
    attachments: [],
  };

  return {
    creatorId: creator.id,
    creatorDisplayName: creator.displayName,
    creatorHandle: creator.handle,
    creatorProfileImage: creator.profileImage,
    creatorRating: creator.rating,
    // Service referral context is preserved (the customer arrived from
    // this service's post) but no originating package is set — the
    // customer explicitly said this isn't about a published gig.
    serviceId: service.product.id,
    serviceName: service.product.name,
    serviceTagline: creator.tagline,
    currency: service.product.currency,
    originatingPackageId: undefined,
    brief,
    createdAtISO: new Date().toISOString(),
  };
}
