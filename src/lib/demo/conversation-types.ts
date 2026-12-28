/**
 * NEX universal chat — conversation descriptor model.
 *
 * The shared NEX chat is ONE interface used for multiple conversation
 * types. A conversation is identified by a `conversationId` and
 * described by a `ConversationDescriptor` whose discriminator
 * (`kind`) tells the chat UI which rendering branch to apply:
 *
 *   • 'personal' — ordinary conversation between two users. No pinned
 *     brief. Just participant identity and the message thread. May
 *     OPT-IN to the NEX payment safety notice via
 *     `showPaymentSafetyNotice: true` whenever payment is going to be
 *     part of the conversation (e.g. customer talking to a shop
 *     owner about buying a good). NEX never processes payments; the
 *     notice is the same owner-sealed copy used on Hire.
 *
 *   • 'hire'     — Hire conversation. Carries a `HireIntake` (the
 *     existing route-aware brief). The chat renders the pinned
 *     structured brief AND the NEX payment safety notice at the top.
 *     (The notice is implicit on Hire — not a flag on the descriptor.)
 *
 * STORAGE HONESTY (do NOT overstate):
 *   - Descriptors live in `sessionStorage`, keyed by the unified
 *     `conversationStorageKey(id)` namespace. sessionStorage is
 *     per-tab; closing the tab discards the descriptor.
 *   - Attachment blobs, when present, live in IndexedDB via
 *     `hire-attachment-store.ts` — per-browser-profile, per-origin,
 *     local-only, not durable, not cross-device, not server-backed.
 *   - Messages are React component state and vanish on refresh.
 *   - None of this is operational chat persistence; the server-backed
 *     message delivery pipeline is a separate task.
 *
 * LEGACY COMPATIBILITY:
 *   The Hire intake form (`/demo/hire`) and earlier entry points wrote
 *   a bare `HireIntake` to the legacy `hireIntakeStorageKey`. The
 *   loader below reads the new descriptor key first and falls back to
 *   the legacy key, wrapping the intake into a 'hire' descriptor on
 *   the fly so existing in-flight sessions keep working during the
 *   transition.
 */

import type { HireIntake } from './hire-types';
import { hireIntakeStorageKey } from './hire-types.ts';
import { makeDemoConversationId } from './conversation-id.ts';
import { makeDemoProjectCode } from './project-code.ts';

/**
 * NEX Hire project state (owner directive 2026-12-26).
 *
 * Every hire conversation carries exactly one project state. The state
 * machine is: pending → active → (terminal) or pending → cancelled
 * → (terminal). Cancelled projects never receive a project code; only
 * ACTIVE projects do, generated at accept time.
 *
 * Audit trail is on the descriptor so the demo can honestly show
 * "who accepted this, when". In Stage B this moves server-side.
 */
export type HireProjectStatus = 'pending' | 'active' | 'cancelled';

/** Who performed a state transition (demo-only; replaced by auth'd
 *  user id in Stage B). */
export type HireProjectActor = 'customer' | 'creator';

export interface HireProjectState {
  status: HireProjectStatus;
  /** Set only when status === 'active'. Format: NX-XXXX-XXXX. */
  projectCode?: string;
  /** ISO timestamp when the request was created (pending). */
  createdAtISO: string;
  /** ISO timestamp when the creator accepted. */
  acceptedAtISO?: string;
  /** ISO timestamp when the project was cancelled. */
  cancelledAtISO?: string;
  /** Who cancelled, if cancelled. In the demo this is always
   *  'creator' per the spec (customer cannot cancel a pending
   *  request — they can only start a new one). */
  cancelledBy?: HireProjectActor;
}

/** Ordinary personal conversation — the kind of chat two friends,
 *  family members, or a customer and a merchant would have. */
export interface PersonalConversation {
  kind: 'personal';
  conversationId: string;
  participantId: string;
  participantDisplayName: string;
  participantHandle?: string;
  participantProfileImage?: string;
  createdAtISO: string;
  /**
   * Opt-in flag for the NEX payment safety notice. Defaults to `false`
   * for friend/family chats where no money is involved. Entry points
   * that bring the customer into a conversation where a purchase is
   * expected (e.g. "Chat with shop owner about this product") should
   * set this to `true` so both parties see the same safe-payment
   * guidance that Hire conversations carry.
   *
   * NEX never processes or holds payments. The flag only controls
   * whether the notice renders; it never implies a commercial role.
   */
  showPaymentSafetyNotice?: boolean;
}

/** Hire conversation — always carries a complete `HireIntake` and a
 *  project-state record (pending until the creator accepts or
 *  cancels). Legacy hire conversations that pre-date the project
 *  state get a synthesised `pending` state at load time so the UI
 *  never has to deal with an undefined project. */
export interface HireConversation {
  kind: 'hire';
  conversationId: string;
  intake: HireIntake;
  project: HireProjectState;
  /**
   * Server-side hire_enquiries row id, present only once the enquiry
   * has been written through the real API (Stage B+ dual-mode). When
   * absent the descriptor is demo-only and client-side pure
   * transitions (`acceptHireProject`, `cancelHireProject`) are the
   * only state source. ChatDemoClient uses the presence of this id to
   * decide whether to attempt the server-side accept / decline RPCs.
   */
  hireEnquiryId?: string;
}

export type ConversationDescriptor = PersonalConversation | HireConversation;

/** sessionStorage key for the unified descriptor. */
export function conversationStorageKey(conversationId: string): string {
  return `nex:demo:conversation:${conversationId}`;
}

/** Pure builder — personal conversation descriptor. Caller provides
 *  the participant identity; this does NOT reach into any user store. */
export function buildPersonalConversation(
  participant: {
    id: string;
    displayName: string;
    handle?: string;
    profileImage?: string;
  },
  opts?: { showPaymentSafetyNotice?: boolean },
): PersonalConversation {
  return {
    kind: 'personal',
    conversationId: makeDemoConversationId(),
    participantId: participant.id,
    participantDisplayName: participant.displayName,
    participantHandle: participant.handle,
    participantProfileImage: participant.profileImage,
    createdAtISO: new Date().toISOString(),
    showPaymentSafetyNotice: opts?.showPaymentSafetyNotice ?? false,
  };
}

/**
 * Convenience: does this descriptor warrant showing the NEX payment
 * safety notice? True for every Hire conversation; true for personal
 * conversations that have explicitly opted in.
 */
export function shouldShowPaymentSafetyNotice(
  desc: ConversationDescriptor,
): boolean {
  if (desc.kind === 'hire') return true;
  return desc.showPaymentSafetyNotice === true;
}

/** Pure builder — wrap an existing `HireIntake` + conversationId into
 *  a 'hire' descriptor. Every new hire conversation starts in
 *  `pending` — the creator has not yet accepted the request. */
export function buildHireConversation(
  conversationId: string,
  intake: HireIntake,
): HireConversation {
  return {
    kind: 'hire',
    conversationId,
    intake,
    project: {
      status: 'pending',
      createdAtISO: new Date().toISOString(),
    },
  };
}

/**
 * Pure transition: pending → active. Returns a new descriptor with a
 * freshly-generated project code, the acceptance timestamp, and the
 * actor set to 'creator'. Returns the SAME descriptor if the project
 * is not currently pending (idempotent — double-accept is a no-op so
 * refreshing / replaying actions can't mint a second code).
 */
export function acceptHireProject(
  desc: HireConversation,
): HireConversation {
  if (desc.project.status !== 'pending') return desc;
  return {
    ...desc,
    project: {
      ...desc.project,
      status: 'active',
      projectCode: makeDemoProjectCode(),
      acceptedAtISO: new Date().toISOString(),
    },
  };
}

/**
 * Pure transition: pending → cancelled. Returns a new descriptor
 * with the cancellation timestamp and the actor recorded. Idempotent
 * on an already-cancelled or already-active project (no sneaky
 * cancellation of an active project — that is a different operation
 * governed by Stage B server rules).
 */
export function cancelHireProject(
  desc: HireConversation,
  actor: HireProjectActor,
): HireConversation {
  if (desc.project.status !== 'pending') return desc;
  return {
    ...desc,
    project: {
      ...desc.project,
      status: 'cancelled',
      cancelledAtISO: new Date().toISOString(),
      cancelledBy: actor,
    },
  };
}

/** Persist a descriptor under the unified key. Silent on failure
 *  (sessionStorage disabled, quota exceeded) — the chat page handles
 *  the "descriptor missing" state. */
export function saveConversation(desc: ConversationDescriptor): void {
  if (typeof sessionStorage === 'undefined') return;
  try {
    sessionStorage.setItem(
      conversationStorageKey(desc.conversationId),
      JSON.stringify(desc),
    );
  } catch {
    /* sessionStorage disabled or quota exceeded — intentional no-op */
  }
}

/** Load a descriptor. Tries the unified key first; falls back to the
 *  legacy hire-intake key for sessions that predate this model. Hire
 *  descriptors that lack a `project` record (pre-2026-12-26 schema)
 *  are upgraded in-place with a synthesised `pending` state so every
 *  loaded Hire conversation has a project. */
export function loadConversation(
  conversationId: string,
): ConversationDescriptor | null {
  if (typeof sessionStorage === 'undefined') return null;

  // 1. Preferred — unified descriptor key.
  try {
    const raw = sessionStorage.getItem(conversationStorageKey(conversationId));
    if (raw) {
      const parsed = JSON.parse(raw) as ConversationDescriptor;
      if (
        parsed &&
        (parsed.kind === 'personal' || parsed.kind === 'hire') &&
        typeof parsed.conversationId === 'string'
      ) {
        if (parsed.kind === 'hire') return ensureProjectState(parsed);
        return parsed;
      }
    }
  } catch {
    /* fall through to legacy */
  }

  // 2. Legacy — raw HireIntake under the Hire key. Wrap it + seed
  //    a pending project state.
  try {
    const raw = sessionStorage.getItem(hireIntakeStorageKey(conversationId));
    if (raw) {
      const parsed = JSON.parse(raw) as HireIntake;
      if (parsed && parsed.brief && parsed.serviceId) {
        return buildHireConversation(conversationId, parsed);
      }
    }
  } catch {
    /* ignore */
  }

  return null;
}

/**
 * Upgrade a Hire descriptor that pre-dates the project-state model.
 * Returns the descriptor unchanged if it already has a `project`.
 */
function ensureProjectState(desc: HireConversation): HireConversation {
  // `project` is required on the type, but legacy JSON reads may be
  // missing it — read via `unknown` so the JSON shape, not the TS
  // type, is what drives the branch.
  const maybeProject = (desc as unknown as { project?: HireProjectState })
    .project;
  if (
    maybeProject &&
    (maybeProject.status === 'pending' ||
      maybeProject.status === 'active' ||
      maybeProject.status === 'cancelled')
  ) {
    return desc;
  }
  return {
    ...desc,
    project: {
      status: 'pending',
      createdAtISO:
        desc.intake?.createdAtISO ?? new Date().toISOString(),
    },
  };
}
