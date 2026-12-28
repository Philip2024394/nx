/**
 * NEX Hire verified-review store (STAGE A DEMO ONLY — owner directive
 * 2026-12-26).
 *
 * Every verified review is pinned to a project code. The demo stores
 * reviews in sessionStorage next to the conversation descriptors. In
 * Stage B this moves to a server-side `project_reviews` table with:
 *   • project_id FK (ON DELETE RESTRICT)
 *   • UNIQUE(project_id)      — one review per project
 *   • customer_user_id FK      — authenticated submitter
 *   • rating CHECK (1..5)
 *   • body TEXT NOT NULL
 *   • created_at TIMESTAMPTZ
 * and a server-side INSERT that verifies project code, ownership,
 * and status before writing.
 *
 * Validation posture: the demo check walks every conversation key in
 * sessionStorage to find the descriptor carrying a matching project
 * code. It verifies:
 *   • shape matches NX-XXXX-XXXX (via project-code.ts)
 *   • a conversation with that code exists
 *   • that conversation is in ACTIVE status
 *   • the service's creator matches the creator being reviewed
 *   • no review has already been submitted for this project
 * Failures return a typed `ReviewValidationError` so the UI can
 * render honest error copy.
 */

import {
  type HireConversation,
  conversationStorageKey,
} from './conversation-types.ts';
import {
  isProjectCodeShape,
  normaliseProjectCode,
} from './project-code.ts';

/** sessionStorage key for the demo reviews list, by project code. */
const REVIEWS_STORAGE_KEY = 'nex:demo:reviews';

export interface SubmittedReview {
  projectCode: string;
  creatorId: string;
  serviceId: string;
  rating: 1 | 2 | 3 | 4 | 5;
  body: string;
  authorName: string;
  createdAtISO: string;
}

export type ReviewValidationError =
  | 'bad_shape'
  | 'not_found'
  | 'not_active'
  | 'wrong_creator'
  | 'duplicate'
  | 'bad_rating'
  | 'empty_body';

export interface ReviewValidationFailure {
  ok: false;
  error: ReviewValidationError;
}
export interface ReviewValidationSuccess {
  ok: true;
  review: SubmittedReview;
}

/**
 * Look up a hire conversation by project code. Walks the session
 * storage keyspace; returns null if no matching active conversation
 * is found. Pure read; no side effects.
 */
export function findHireConversationByProjectCode(
  code: string,
): HireConversation | null {
  if (typeof sessionStorage === 'undefined') return null;
  const normalised = normaliseProjectCode(code);
  if (!isProjectCodeShape(normalised)) return null;

  for (let i = 0; i < sessionStorage.length; i++) {
    const key = sessionStorage.key(i);
    if (!key || !key.startsWith('nex:demo:conversation:')) continue;
    try {
      const raw = sessionStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as HireConversation;
      if (
        parsed &&
        parsed.kind === 'hire' &&
        parsed.project?.projectCode === normalised
      ) {
        // Sanity: the stored key must match the conversation id
        // per the shared namespace rule.
        if (
          key === conversationStorageKey(parsed.conversationId)
        ) {
          return parsed;
        }
      }
    } catch {
      /* skip unreadable entries */
    }
  }
  return null;
}

function readAllReviews(): SubmittedReview[] {
  if (typeof sessionStorage === 'undefined') return [];
  try {
    const raw = sessionStorage.getItem(REVIEWS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SubmittedReview[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeAllReviews(reviews: SubmittedReview[]): void {
  if (typeof sessionStorage === 'undefined') return;
  try {
    sessionStorage.setItem(REVIEWS_STORAGE_KEY, JSON.stringify(reviews));
  } catch {
    /* ignore quota failures */
  }
}

/** All submitted demo reviews for a given creator. */
export function getReviewsForCreator(creatorId: string): SubmittedReview[] {
  return readAllReviews().filter((r) => r.creatorId === creatorId);
}

/**
 * Validate + persist a review. Returns a discriminated result so
 * the UI can show precise error copy. Successful submission is
 * idempotent: a repeat submit for the same project code fails with
 * `duplicate`.
 */
export function submitReview(input: {
  projectCode: string;
  creatorId: string;
  rating: number;
  body: string;
  authorName: string;
}): ReviewValidationFailure | ReviewValidationSuccess {
  const code = normaliseProjectCode(input.projectCode);
  if (!isProjectCodeShape(code)) return { ok: false, error: 'bad_shape' };

  const rating = Math.trunc(input.rating);
  if (rating < 1 || rating > 5) return { ok: false, error: 'bad_rating' };

  const body = input.body.trim();
  if (!body) return { ok: false, error: 'empty_body' };

  const conv = findHireConversationByProjectCode(code);
  if (!conv) return { ok: false, error: 'not_found' };
  if (conv.project.status !== 'active')
    return { ok: false, error: 'not_active' };
  if (conv.intake.creatorId !== input.creatorId)
    return { ok: false, error: 'wrong_creator' };

  const existing = readAllReviews();
  if (existing.some((r) => r.projectCode === code))
    return { ok: false, error: 'duplicate' };

  const review: SubmittedReview = {
    projectCode: code,
    creatorId: input.creatorId,
    serviceId: conv.intake.serviceId,
    rating: rating as 1 | 2 | 3 | 4 | 5,
    body,
    authorName: input.authorName.trim() || 'Anonymous',
    createdAtISO: new Date().toISOString(),
  };
  writeAllReviews([...existing, review]);
  return { ok: true, review };
}

export function describeReviewError(err: ReviewValidationError): string {
  switch (err) {
    case 'bad_shape':
      return 'Project code must be in the format NX-XXXX-XXXX.';
    case 'not_found':
      return 'We could not find a project with that code on this device. Check the code and try again.';
    case 'not_active':
      return 'Reviews can only be submitted for accepted, active projects.';
    case 'wrong_creator':
      return 'That project code is not linked to this creator.';
    case 'duplicate':
      return 'A review has already been submitted for this project.';
    case 'bad_rating':
      return 'Please choose a rating between 1 and 5 stars.';
    case 'empty_body':
      return 'Please write a short review before submitting.';
  }
}
