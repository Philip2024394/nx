/**
 * NEX Find It — demo store.
 *
 * Owner-sealed 2027-01-01. localStorage persistence matches the Sample
 * 2 demo-layer doctrine. The durable Supabase schema is authored as
 * migration 0057 but NOT applied to any database. When the migration
 * lands, this store is swapped for a Supabase-backed client and the
 * types/signatures stay identical.
 *
 * Concurrency: single-browser, single-tab. The matcher is pure, so
 * we re-run it on every mutation that changes match state, keeping
 * match records consistent without a background job.
 *
 * Rate limits: `submitRequest` enforces a 30-second quiet period per
 * customerRef to prevent runaway drafts from spamming the inbox.
 * A simple duplicate-detection check drops submissions whose title +
 * detail-kind match the last submission inside a 2-minute window.
 */

import {
  type FindItMatch,
  type FindItNotification,
  type FindItNotificationKind,
  type FindItOffer,
  type FindItOfferInput,
  type FindItOfferStatus,
  type FindItRequest,
  type FindItRequestInput,
  type FindItRequestStatus,
  FIND_IT_OFFER_STATUSES,
  FIND_IT_REQUEST_STATUSES,
  isFindItOfferStatus,
  isFindItRequestStatus,
} from './types';
import { defaultAdapters } from './adapters';
import { matchRequest } from './matching';

/* ─── Storage keys ───────────────────────────────────────────────── */

export const FIND_IT_REQUESTS_KEY = 'nex-find-it-requests-v1';
export const FIND_IT_OFFERS_KEY = 'nex-find-it-offers-v1';
export const FIND_IT_MATCHES_KEY = 'nex-find-it-matches-v1';
export const FIND_IT_NOTIFICATIONS_KEY = 'nex-find-it-notifications-v1';
export const FIND_IT_CHANGE_EVENT = 'nex-find-it-change';
export const FIND_IT_DEFAULT_EXPIRY_DAYS = 14;
export const FIND_IT_SUBMIT_THROTTLE_MS = 30_000;
export const FIND_IT_DUPLICATE_WINDOW_MS = 120_000;

/* ─── Low-level storage helpers ──────────────────────────────────── */

function read<T>(key: string): T[] {
  if (typeof localStorage === 'undefined') return [];
  const raw = localStorage.getItem(key);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function write<T>(key: string, value: T[]): void {
  if (typeof localStorage === 'undefined') return;
  localStorage.setItem(key, JSON.stringify(value));
}

function emitChange(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(FIND_IT_CHANGE_EVENT));
}

function nowIso(): string {
  return new Date().toISOString();
}

function newId(prefix: string): string {
  // Non-cryptographic — fine for demo ids.
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}_${Date.now().toString(36)}`;
}

/* ─── Validation ─────────────────────────────────────────────────── */

function isRequestShape(v: unknown): v is FindItRequest {
  if (!v || typeof v !== 'object') return false;
  const r = v as Record<string, unknown>;
  return (
    typeof r.id === 'string' &&
    typeof r.title === 'string' &&
    typeof r.description === 'string' &&
    typeof r.currency === 'string' &&
    typeof r.country === 'string' &&
    isFindItRequestStatus(r.status) &&
    typeof r.detail === 'object' &&
    r.detail !== null
  );
}

function isOfferShape(v: unknown): v is FindItOffer {
  if (!v || typeof v !== 'object') return false;
  const r = v as Record<string, unknown>;
  return (
    typeof r.id === 'string' &&
    typeof r.requestId === 'string' &&
    typeof r.businessRef === 'string' &&
    typeof r.title === 'string' &&
    isFindItOfferStatus(r.status)
  );
}

/* ─── Request CRUD ───────────────────────────────────────────────── */

export function listFindItRequests(customerRef?: string): FindItRequest[] {
  const all = read<FindItRequest>(FIND_IT_REQUESTS_KEY).filter(isRequestShape);
  if (customerRef) return all.filter((r) => r.customerRef === customerRef);
  return all;
}

export function getFindItRequest(id: string): FindItRequest | null {
  return listFindItRequests().find((r) => r.id === id) ?? null;
}

export interface SubmitResult {
  request: FindItRequest;
  matches: FindItMatch[];
  /**
   * Honest disclosure the customer is shown ("we notified N businesses").
   */
  notifiedCount: number;
}

export interface SubmitProblem {
  kind: 'throttled' | 'duplicate' | 'invalid';
  message: string;
}

/**
 * Persist a request, run the matcher and emit the "request_submitted"
 * + "request_matched" notifications. Atomic at the single-tab level.
 *
 * Returns either a {@link SubmitResult} or a {@link SubmitProblem}.
 */
export function submitFindItRequest(
  input: FindItRequestInput,
  customerRef: string,
  opts: { clock?: () => Date } = {},
): SubmitResult | SubmitProblem {
  const now = opts.clock?.() ?? new Date();
  const problem = validateRequestInput(input);
  if (problem) return problem;

  // Duplicate detection — same title + kind within the window.
  const existing = listFindItRequests(customerRef);
  const lastSubmit = existing
    .filter((r) => r.status !== 'draft')
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  if (lastSubmit) {
    const age = now.getTime() - new Date(lastSubmit.createdAt).getTime();
    if (age < FIND_IT_SUBMIT_THROTTLE_MS) {
      return {
        kind: 'throttled',
        message: `Please wait ${Math.ceil(
          (FIND_IT_SUBMIT_THROTTLE_MS - age) / 1000,
        )}s before submitting another request.`,
      };
    }
    if (
      age < FIND_IT_DUPLICATE_WINDOW_MS &&
      lastSubmit.title.trim().toLowerCase() === input.title.trim().toLowerCase() &&
      lastSubmit.detail.kind === input.detail.kind
    ) {
      return {
        kind: 'duplicate',
        message: 'You already submitted a very similar request.',
      };
    }
  }

  const id = newId('req');
  const createdAt = now.toISOString();
  const expiresAt = new Date(
    now.getTime() + FIND_IT_DEFAULT_EXPIRY_DAYS * 24 * 60 * 60 * 1000,
  ).toISOString();

  const request: FindItRequest = {
    ...input,
    id,
    customerRef,
    status: 'submitted',
    createdAt,
    updatedAt: createdAt,
    expiresAt,
  };

  const matches = matchRequest(request, defaultAdapters(), { now: () => now });
  const persistedStatus: FindItRequestStatus = matches.length > 0 ? 'matched' : 'submitted';
  const persistedRequest: FindItRequest = { ...request, status: persistedStatus };

  const allRequests = read<FindItRequest>(FIND_IT_REQUESTS_KEY).filter(isRequestShape);
  write(FIND_IT_REQUESTS_KEY, [persistedRequest, ...allRequests]);

  const existingMatches = read<FindItMatch>(FIND_IT_MATCHES_KEY);
  write(FIND_IT_MATCHES_KEY, [...matches, ...existingMatches]);

  // Emit notifications — customer gets one "submitted", each matched
  // business gets one "request_matched".
  appendNotification({
    recipient: customerRef,
    kind: 'request_submitted',
    requestId: id,
    title: 'Request submitted',
    body: `We notified ${matches.length} ${
      matches.length === 1 ? 'business' : 'businesses'
    }.`,
  });
  for (const m of matches) {
    appendNotification({
      recipient: m.businessRef,
      kind: 'request_matched',
      requestId: id,
      title: 'New matching request',
      body: `${persistedRequest.title} — ${m.reason}`,
    });
  }

  emitChange();
  return { request: persistedRequest, matches, notifiedCount: matches.length };
}

export interface RequestValidationProblem extends SubmitProblem {
  kind: 'invalid';
  fields: string[];
}

function validateRequestInput(
  input: FindItRequestInput,
): RequestValidationProblem | null {
  const fields: string[] = [];
  if (!input.title?.trim()) fields.push('title');
  if (!input.country?.trim()) fields.push('country');
  if (!input.currency?.trim()) fields.push('currency');
  if (!input.detail) fields.push('detail');
  // Per-kind required fields.
  if (input.detail) {
    switch (input.detail.kind) {
      case 'product':
        if (!input.detail.item?.trim()) fields.push('detail.item');
        if (!Number.isFinite(input.detail.quantity) || input.detail.quantity < 1) {
          fields.push('detail.quantity');
        }
        break;
      case 'wholesale':
        if (!input.detail.item?.trim()) fields.push('detail.item');
        if (!Number.isFinite(input.detail.quantity) || input.detail.quantity < 1) {
          fields.push('detail.quantity');
        }
        if (!input.detail.destinationCountry?.trim()) fields.push('detail.destinationCountry');
        break;
      case 'food':
        if (!input.detail.dish?.trim()) fields.push('detail.dish');
        if (!Number.isFinite(input.detail.peopleCount) || input.detail.peopleCount < 1) {
          fields.push('detail.peopleCount');
        }
        break;
      case 'service':
        if (!input.detail.service?.trim()) fields.push('detail.service');
        if (!input.detail.serviceArea?.trim()) fields.push('detail.serviceArea');
        break;
      case 'digital':
        if (!input.detail.title?.trim()) fields.push('detail.title');
        break;
      case 'custom':
        if (!input.detail.item?.trim()) fields.push('detail.item');
        if (!Number.isFinite(input.detail.quantity) || input.detail.quantity < 1) {
          fields.push('detail.quantity');
        }
        break;
    }
  }
  if (fields.length === 0) return null;
  return {
    kind: 'invalid',
    message: 'Please fill the required fields.',
    fields,
  };
}

export function cancelFindItRequest(id: string): FindItRequest | null {
  const all = read<FindItRequest>(FIND_IT_REQUESTS_KEY).filter(isRequestShape);
  const idx = all.findIndex((r) => r.id === id);
  if (idx < 0) return null;
  const existing = all[idx];
  if (!existing) return null;
  const now = nowIso();
  const updated: FindItRequest = { ...existing, status: 'cancelled', updatedAt: now };
  const next = [...all];
  next[idx] = updated;
  write(FIND_IT_REQUESTS_KEY, next);
  // Emit cancellation notifications to every matched business.
  const matches = listMatchesForRequest(id);
  for (const m of matches) {
    appendNotification({
      recipient: m.businessRef,
      kind: 'request_cancelled',
      requestId: id,
      title: 'Request cancelled',
      body: `${updated.title} was withdrawn by the customer.`,
    });
  }
  emitChange();
  return updated;
}

/* ─── Match reads ────────────────────────────────────────────────── */

export function listMatchesForRequest(requestId: string): FindItMatch[] {
  return read<FindItMatch>(FIND_IT_MATCHES_KEY).filter(
    (m) => m.requestId === requestId,
  );
}

export function listMatchesForBusiness(businessRef: string): FindItMatch[] {
  return read<FindItMatch>(FIND_IT_MATCHES_KEY).filter(
    (m) => m.businessRef === businessRef,
  );
}

/* ─── Offer CRUD ─────────────────────────────────────────────────── */

export function listOffersForRequest(requestId: string): FindItOffer[] {
  return read<FindItOffer>(FIND_IT_OFFERS_KEY)
    .filter(isOfferShape)
    .filter((o) => o.requestId === requestId);
}

export function listOffersForBusiness(businessRef: string): FindItOffer[] {
  return read<FindItOffer>(FIND_IT_OFFERS_KEY)
    .filter(isOfferShape)
    .filter((o) => o.businessRef === businessRef);
}

export function getOffer(id: string): FindItOffer | null {
  return (
    read<FindItOffer>(FIND_IT_OFFERS_KEY)
      .filter(isOfferShape)
      .find((o) => o.id === id) ?? null
  );
}

export interface OfferResult {
  offer: FindItOffer;
}

export interface OfferProblem {
  kind: 'request_missing' | 'request_closed' | 'not_matched' | 'invalid';
  message: string;
}

/**
 * Persist a seller offer. Requires the business to be a current match
 * (doctrine: sellers cannot respond to requests they were not
 * matched against).
 */
export function sendFindItOffer(
  input: FindItOfferInput,
): OfferResult | OfferProblem {
  const request = getFindItRequest(input.requestId);
  if (!request) {
    return {
      kind: 'request_missing',
      message: 'That request no longer exists.',
    };
  }
  if (
    request.status === 'cancelled' ||
    request.status === 'closed' ||
    request.status === 'expired'
  ) {
    return {
      kind: 'request_closed',
      message: 'This request is no longer accepting offers.',
    };
  }
  const matches = listMatchesForRequest(input.requestId);
  const hasMatch = matches.some((m) => m.businessRef === input.businessRef);
  if (!hasMatch) {
    return {
      kind: 'not_matched',
      message: 'Your business was not matched to this request.',
    };
  }
  if (!input.title?.trim()) {
    return { kind: 'invalid', message: 'Offer title is required.' };
  }

  const now = nowIso();
  const offer: FindItOffer = {
    ...input,
    id: newId('offer'),
    status: 'sent',
    createdAt: now,
    updatedAt: now,
  };
  const all = read<FindItOffer>(FIND_IT_OFFERS_KEY).filter(isOfferShape);
  write(FIND_IT_OFFERS_KEY, [offer, ...all]);

  // Bump request status to offers_received (idempotent).
  updateRequestStatus(input.requestId, 'offers_received');

  appendNotification({
    recipient: request.customerRef,
    kind: 'offer_received',
    requestId: input.requestId,
    offerId: offer.id,
    title: 'New offer received',
    body: `${offer.title} · ${offer.note || '—'}`,
  });
  emitChange();
  return { offer };
}

export function withdrawOffer(id: string): FindItOffer | null {
  return mutateOfferStatus(id, 'withdrawn', 'offer_withdrawn');
}

export function acceptOffer(id: string): FindItOffer | null {
  const offer = mutateOfferStatus(id, 'accepted', 'offer_accepted', {
    recipientIsBusiness: true,
  });
  if (!offer) return null;
  // Mark the request as accepted. Other offers stay as-is — the
  // customer can still ask questions. They simply aren't the accepted one.
  updateRequestStatus(offer.requestId, 'accepted');
  return offer;
}

export function declineOffer(id: string): FindItOffer | null {
  return mutateOfferStatus(id, 'declined', 'offer_declined', {
    recipientIsBusiness: true,
  });
}

function mutateOfferStatus(
  id: string,
  nextStatus: FindItOfferStatus,
  notifKind: FindItNotificationKind,
  opts: { recipientIsBusiness?: boolean } = {},
): FindItOffer | null {
  const all = read<FindItOffer>(FIND_IT_OFFERS_KEY).filter(isOfferShape);
  const idx = all.findIndex((o) => o.id === id);
  if (idx < 0) return null;
  if (!(FIND_IT_OFFER_STATUSES as readonly string[]).includes(nextStatus)) {
    return null;
  }
  const existing = all[idx];
  if (!existing) return null;
  const now = nowIso();
  const updated: FindItOffer = { ...existing, status: nextStatus, updatedAt: now };
  const next = [...all];
  next[idx] = updated;
  write(FIND_IT_OFFERS_KEY, next);

  const request = getFindItRequest(updated.requestId);
  if (request) {
    appendNotification({
      recipient: opts.recipientIsBusiness ? updated.businessRef : request.customerRef,
      kind: notifKind,
      requestId: updated.requestId,
      offerId: updated.id,
      title: notifTitle(notifKind),
      body: `${updated.title}`,
    });
  }
  emitChange();
  return updated;
}

function notifTitle(kind: FindItNotificationKind): string {
  switch (kind) {
    case 'offer_withdrawn':
      return 'Offer withdrawn';
    case 'offer_accepted':
      return 'Offer accepted';
    case 'offer_declined':
      return 'Offer declined';
    case 'offer_received':
      return 'New offer received';
    case 'request_matched':
      return 'New matching request';
    case 'request_submitted':
      return 'Request submitted';
    case 'request_cancelled':
      return 'Request cancelled';
    case 'request_expiring':
      return 'Request expiring soon';
    case 'offer_updated':
      return 'Offer updated';
  }
}

function updateRequestStatus(requestId: string, status: FindItRequestStatus): void {
  if (!(FIND_IT_REQUEST_STATUSES as readonly string[]).includes(status)) return;
  const all = read<FindItRequest>(FIND_IT_REQUESTS_KEY).filter(isRequestShape);
  const idx = all.findIndex((r) => r.id === requestId);
  if (idx < 0) return;
  const existing = all[idx];
  if (!existing) return;
  if (existing.status === 'accepted' && status === 'offers_received') {
    // Never regress from accepted.
    return;
  }
  const now = nowIso();
  const updated: FindItRequest = { ...existing, status, updatedAt: now };
  const next = [...all];
  next[idx] = updated;
  write(FIND_IT_REQUESTS_KEY, next);
}

/* ─── Notifications ──────────────────────────────────────────────── */

function appendNotification(
  n: Omit<FindItNotification, 'id' | 'read' | 'createdAt'>,
): FindItNotification {
  const record: FindItNotification = {
    ...n,
    id: newId('notif'),
    read: false,
    createdAt: nowIso(),
  };
  const existing = read<FindItNotification>(FIND_IT_NOTIFICATIONS_KEY);
  write(FIND_IT_NOTIFICATIONS_KEY, [record, ...existing]);
  return record;
}

export function listFindItNotifications(
  recipient: string,
): FindItNotification[] {
  return read<FindItNotification>(FIND_IT_NOTIFICATIONS_KEY).filter(
    (n) => n.recipient === recipient,
  );
}

export function markNotificationRead(id: string): void {
  const all = read<FindItNotification>(FIND_IT_NOTIFICATIONS_KEY);
  const idx = all.findIndex((n) => n.id === id);
  if (idx < 0) return;
  const existing = all[idx];
  if (!existing) return;
  const next = [...all];
  next[idx] = { ...existing, read: true };
  write(FIND_IT_NOTIFICATIONS_KEY, next);
  emitChange();
}

/* ─── Subscription helper for React components ───────────────────── */

export function subscribeFindItChanges(fn: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => fn();
  window.addEventListener(FIND_IT_CHANGE_EVENT, handler);
  window.addEventListener('storage', handler);
  return () => {
    window.removeEventListener(FIND_IT_CHANGE_EVENT, handler);
    window.removeEventListener('storage', handler);
  };
}

/* ─── Test helpers ───────────────────────────────────────────────── */

export function __resetFindItForTests(): void {
  if (typeof localStorage === 'undefined') return;
  localStorage.removeItem(FIND_IT_REQUESTS_KEY);
  localStorage.removeItem(FIND_IT_OFFERS_KEY);
  localStorage.removeItem(FIND_IT_MATCHES_KEY);
  localStorage.removeItem(FIND_IT_NOTIFICATIONS_KEY);
}
