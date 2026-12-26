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

/** Hire conversation — always carries a complete `HireIntake`. */
export interface HireConversation {
  kind: 'hire';
  conversationId: string;
  intake: HireIntake;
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
 *  a 'hire' descriptor. */
export function buildHireConversation(
  conversationId: string,
  intake: HireIntake,
): HireConversation {
  return { kind: 'hire', conversationId, intake };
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
 *  legacy hire-intake key for sessions that predate this model. */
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
        return parsed;
      }
    }
  } catch {
    /* fall through to legacy */
  }

  // 2. Legacy — raw HireIntake under the Hire key. Wrap it.
  try {
    const raw = sessionStorage.getItem(hireIntakeStorageKey(conversationId));
    if (raw) {
      const parsed = JSON.parse(raw) as HireIntake;
      if (parsed && parsed.brief && parsed.serviceId) {
        return { kind: 'hire', conversationId, intake: parsed };
      }
    }
  } catch {
    /* ignore */
  }

  return null;
}
