'use client';

/**
 * ChatDemoClient — the shared NEX chat interface used by the NX
 * application (owner clarification 2026-12-26). This is the only chat
 * in the NX app. Hire is one conversation type that takes place
 * inside this chat; personal, friends/family, customer, shop-owner
 * and every other conversation type use the SAME surface.
 *
 * Messaging engine (sealed 2026-12-26):
 *   This component is now a thin view over `MessagingEngine`
 *   (`src/lib/chat/engine.ts`). The engine is conversation-kind
 *   agnostic: it composes a `DeviceStore` (IndexedDB, device-local)
 *   with a `NetworkTransport` (today a LocalOnlyTransport for the
 *   demo). Message bodies and attachment metadata are persisted to
 *   IndexedDB BEFORE any transport attempt, so a browser refresh no
 *   longer loses messages typed inside a conversation. Delivery
 *   state is tracked honestly — HTTP-2xx replies map to 'accepted',
 *   never auto-promote to 'delivered'.
 *
 * Conditional chrome:
 *   • Pinned structured brief card — Hire only (keys off descriptor.kind).
 *   • "A note from NEX about safe payments" notice — Hire always,
 *     personal conversations that have opted-in via
 *     `showPaymentSafetyNotice: true` (e.g. customer talking to a
 *     shop owner about a purchase). Owner directive 2026-12-26:
 *     the payment safety notice is not Hire-exclusive — it must
 *     appear in every conversation where payment is going to happen.
 *   • Attachment previews rehydrated from IndexedDB — Hire only
 *     today (the composer attachment picker is a REMAINING item).
 *
 * Commercial boundary (owner-sealed):
 *   NEX does not process, hold, or arbitrate payments between
 *   customers and sellers — Hire creators, shop owners, anyone.
 *   The payment safety notice says this in plain language and tells
 *   both parties to use a trusted provider (PayPal, Stripe, escrow)
 *   and raise any disputes with that provider.
 *
 * Storage honesty (do NOT overstate):
 *   - Descriptors (who is talking to whom) live in sessionStorage,
 *     per-tab, cleared on tab close.
 *   - Messages + attachments live in IndexedDB via the engine,
 *     per-browser-profile, per-origin. Survives refresh on THIS
 *     device; does not survive logout or move to a different device.
 *   - The demo does NOT hit /api/messages (the route exists but
 *     requires a real NexUser session). A future production route
 *     swaps `LocalOnlyTransport` → `MessagesApiTransport` or a
 *     Supabase-backed transport behind the same engine seam.
 *
 * Legacy fallback: an older demo wrote a different payload at
 * `nex:demo:conv:${id}` (serviceId + packageId + openerBody). If that
 * key is present (and the new key is not), we rebuild a minimal
 * advertised-brief view so stale open tabs don't dead-end. No new
 * writes use the old key.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  getDemoServiceById,
  type DemoCreatorService,
  type DemoServicePackage,
} from '@/lib/demo/creator-services';
import {
  type AttachmentRef,
  type BudgetIntent,
  type HireIntake,
  formatBytes,
  formatHireAmount,
} from '@/lib/demo/hire-types';
import {
  clearAttachmentsForConversation,
  getAttachmentsForConversation,
  purgeStaleAttachments,
} from '@/lib/demo/hire-attachment-store';
import {
  type ConversationDescriptor,
  type HireConversation,
  type HireProjectState,
  acceptHireProject,
  cancelHireProject,
  loadConversation,
  saveConversation,
  shouldShowPaymentSafetyNotice,
} from '@/lib/demo/conversation-types';
import { createDeviceStore, type DeliveryState, type DeviceMessageRecord } from '@/lib/device/idb';
import { createMessagingEngine, type SeedMessage } from '@/lib/chat/engine';

interface Props {
  conversationId: string;
}

/**
 * Local sender identity for the demo. In production this would be the
 * logged-in NexUser id; for the demo we use a single stable constant so
 * every message typed in the composer is attributed to "the viewer" and
 * seeded counterparty replies render on the opposite side.
 */
const DEMO_SELF_ID = 'demo_self';

/** System-message sender id — centered neutral bubble, not attributed
 *  to either party. */
const NEX_SYSTEM_SENDER_ID = 'nex_system';

/** Demo-only perspective toggle. Removed in Stage C when real auth
 *  identifies customer vs creator from the session. */
type ViewAs = 'customer' | 'creator';

export function ChatDemoClient({ conversationId }: Props) {
  const [descriptor, setDescriptor] = useState<ConversationDescriptor | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [msgs, setMsgs] = useState<DeviceMessageRecord[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  // Demo-only: which side of the conversation is the viewer pretending
  // to be? The Hire project workflow requires creator-side Accept /
  // Cancel buttons to be visible only to the creator — until real auth
  // lands this is a scaffold toggle, clearly labelled as such.
  const [viewAs, setViewAs] = useState<ViewAs>('customer');
  // Honest server-ops error state for real projects. When a real
  // enquiry's accept / decline fails against the server we must NOT
  // silently fall back to demo acceptance — the pending status
  // stays, and the error is surfaced here so the user sees that the
  // server did not confirm the operation.
  const [decisionError, setDecisionError] = useState<string | null>(null);
  const [decisionBusy, setDecisionBusy] = useState<
    'none' | 'accept' | 'cancel'
  >('none');
  const bottomRef = useRef<HTMLDivElement | null>(null);

  // ONE engine per mount. The underlying DeviceStore binds to the same
  // IndexedDB database every time, so recreating the engine on remount
  // does not lose messages — the device rows are the source of truth.
  const engine = useMemo(
    () => createMessagingEngine(createDeviceStore()),
    [],
  );
  // clientId → fresh blob URL built from IndexedDB on mount. Revoked
  // on unmount. Hire-only today; personal conversations do not use
  // this store (attachment picker in the composer is a REMAINING item).
  const [attachmentPreviews, setAttachmentPreviews] = useState<
    Record<string, string>
  >({});
  const previewsRef = useRef<Record<string, string>>({});

  // Hydrate from sessionStorage, subscribe to the engine, and (for Hire)
  // seed openers + rehydrate attachment blob URLs.
  useEffect(() => {
    let cancelled = false;

    const payload = loadConversation(conversationId);
    if (!payload) {
      setNotFound(true);
      // Clean up any leftover IDB records for this conversation id so
      // storage does not accumulate blobs from an expired session.
      clearAttachmentsForConversation(conversationId).catch(() => {});
      return;
    }
    setDescriptor(payload);

    // Subscribe FIRST so the initial snapshot fires straight into
    // state. The engine emits once immediately with whatever rows
    // already exist on this device for this conversation.
    const unsubscribe = engine.subscribe(conversationId, (snapshot) => {
      if (cancelled) return;
      setMsgs(snapshot);
    });

    if (payload.kind === 'hire') {
      const intake = payload.intake;
      const createdMs = Date.parse(intake.createdAtISO) || Date.now();
      // Deterministic seed ids so refresh does not duplicate them —
      // the engine's seedConversation is a no-op when a seed id is
      // already present on the device.
      const seeds: SeedMessage[] = [
        {
          id: `opener_${conversationId}`,
          senderUserId: DEMO_SELF_ID,
          body: buildOpenerBody(intake),
          createdAt: new Date(createdMs).toISOString(),
          origin: 'outgoing-saved',
        },
        {
          id: `reply_${conversationId}`,
          senderUserId: `creator_${intake.serviceId}`,
          body: buildReplyBody(intake),
          createdAt: new Date(createdMs + 90_000).toISOString(),
          origin: 'incoming-accepted',
        },
      ];
      engine.seedConversation(conversationId, seeds).catch(() => {
        /* IDB unavailable — leave thread empty; UI still renders */
      });

      // Opportunistic garbage collection on the Hire attachment store.
      purgeStaleAttachments().catch(() => {});

      // Rehydrate attachment blob URLs for this Hire conversation.
      getAttachmentsForConversation(conversationId)
        .then((records) => {
          if (cancelled) {
            for (const r of records) {
              try {
                URL.revokeObjectURL(r.previewUrl);
              } catch {
                /* ignore */
              }
            }
            return;
          }
          const map: Record<string, string> = {};
          for (const r of records) map[r.clientId] = r.previewUrl;
          previewsRef.current = map;
          setAttachmentPreviews(map);
        })
        .catch(() => {
          /* IDB unavailable — leave previews empty; chips still render */
        });
    }
    // Personal conversation — no seed. The subscriber already emitted
    // the current (possibly non-empty) IDB snapshot.

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [conversationId, engine]);

  // Revoke every blob URL this component created when it unmounts.
  // Uses a ref so we don't re-run on preview-state updates.
  useEffect(() => {
    return () => {
      for (const url of Object.values(previewsRef.current)) {
        try {
          URL.revokeObjectURL(url);
        } catch {
          /* ignore */
        }
      }
    };
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [msgs.length]);

  async function handleSend() {
    const body = draft.trim();
    if (!body || sending) return;
    setSending(true);
    setDraft('');
    try {
      await engine.send({
        conversationId,
        senderUserId: DEMO_SELF_ID,
        body,
      });
      // Snapshot comes through the subscribe listener; no local
      // setMsgs call needed.
    } catch {
      // The engine wrote the row BEFORE attempting the transport, so
      // on a thrown error the row is still present on the device.
      // The transport in the demo is LocalOnlyTransport which never
      // throws; this catch exists for the future messages-api path.
    } finally {
      setSending(false);
    }
  }

  async function handleRetry(id: string) {
    try {
      await engine.retry(id);
    } catch {
      /* ignore — the device row is still intact */
    }
  }

  /**
   * Seed a system-attributed message with a deterministic id so the
   * engine's idempotent seeding prevents duplicates on refresh. Used
   * after accept / cancel to append the required system notice to the
   * chat transcript.
   */
  async function seedSystemMessage(
    id: string,
    body: string,
    createdAt: string,
  ): Promise<void> {
    try {
      await engine.seedConversation(conversationId, [
        {
          id,
          senderUserId: NEX_SYSTEM_SENDER_ID,
          body,
          createdAt,
          origin: 'incoming-accepted',
        },
      ]);
    } catch {
      /* IDB unavailable — accept/cancel state still landed on the
         descriptor, so the pinned card is still updated. */
    }
  }

  /**
   * Dual-mode accept with server-authoritative safety (owner rule
   * 2026-12-26 pm):
   *
   *   • Descriptor has no `hireEnquiryId` → demo-only conversation.
   *     Apply the Stage A pure transition (`acceptHireProject`) and
   *     mint a demo code locally. This never touches the network.
   *   • Descriptor has a `hireEnquiryId` → REAL enquiry. The server
   *     is the single source of truth. POST the accept and apply
   *     the server's authoritative project_code / acceptedAt. ANY
   *     failure (501, 503, non-2xx, network error, timeout) leaves
   *     the project in `pending`, shows an honest error in the UI,
   *     and does NOT write a local demo code. The customer must
   *     never see "accepted" while the creator saw a failure.
   */
  async function handleAccept() {
    if (!descriptor || descriptor.kind !== 'hire') return;
    if (descriptor.project.status !== 'pending') return;
    if (decisionBusy !== 'none') return;

    setDecisionError(null);

    // Demo-only path: no server enquiry exists.
    if (!descriptor.hireEnquiryId) {
      const next = acceptHireProject(descriptor);
      saveConversation(next);
      setDescriptor(next);
      const code = next.project.projectCode!;
      const acceptedAt =
        next.project.acceptedAtISO ?? new Date().toISOString();
      await seedSystemMessage(
        `activation_${code}`,
        `Your NEX project is now active!\n\n` +
          `Your project reference code is ${code}.\n\n` +
          `Keep this code safe. It is your reference for this project and its NEX chat record. ` +
          `You will need this code if you wish to leave a review for your creator. ` +
          `You can also provide this code to NEX Support if you need help with this project.`,
        acceptedAt,
      );
      return;
    }

    // Real-project path: server is authoritative.
    setDecisionBusy('accept');
    try {
      const res = await fetch(
        `/api/hire/enquiries/${encodeURIComponent(descriptor.hireEnquiryId)}/accept`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({}),
        },
      );
      if (!res.ok) {
        const payload = (await res.json().catch(() => null)) as
          | { error?: string; message?: string }
          | null;
        setDecisionError(describeDecisionError('accept', res.status, payload));
        return;
      }
      const data = (await res.json().catch(() => null)) as {
        projectCode?: string;
        workOrderId?: string;
        acceptedAtISO?: string;
      } | null;
      if (!data?.projectCode) {
        setDecisionError(
          'The server accepted the request but did not return a project code. Refresh to see the current status.',
        );
        return;
      }
      const next: HireConversation = {
        ...descriptor,
        project: {
          ...descriptor.project,
          status: 'active',
          projectCode: data.projectCode,
          acceptedAtISO: data.acceptedAtISO || new Date().toISOString(),
        },
      };
      saveConversation(next);
      setDescriptor(next);
      await seedSystemMessage(
        `activation_${data.projectCode}`,
        `Your NEX project is now active!\n\n` +
          `Your project reference code is ${data.projectCode}.\n\n` +
          `Keep this code safe. It is your reference for this project and its NEX chat record. ` +
          `You will need this code if you wish to leave a review for your creator. ` +
          `You can also provide this code to NEX Support if you need help with this project.`,
        next.project.acceptedAtISO!,
      );
    } catch {
      setDecisionError(
        'Could not reach the server. The project has not been accepted — please check your connection and try again.',
      );
    } finally {
      setDecisionBusy('none');
    }
  }

  /**
   * Dual-mode cancel with the same server-authoritative safety:
   *
   *   • No `hireEnquiryId` → demo-only; apply the Stage A pure
   *     transition locally.
   *   • `hireEnquiryId` present → server is authoritative. On any
   *     failure the request stays pending; the user sees an error.
   *     A failed cancellation NEVER locally transitions the project
   *     to cancelled.
   */
  async function handleCancel() {
    if (!descriptor || descriptor.kind !== 'hire') return;
    if (descriptor.project.status !== 'pending') return;
    if (decisionBusy !== 'none') return;

    setDecisionError(null);

    if (!descriptor.hireEnquiryId) {
      // Demo-only path.
      const next = cancelHireProject(descriptor, 'creator');
      saveConversation(next);
      setDescriptor(next);
      const cancelledAt =
        next.project.cancelledAtISO ?? new Date().toISOString();
      const firstName = next.intake.creatorDisplayName.split(' ')[0];
      await seedSystemMessage(
        `cancellation_${cancelledAt}`,
        `${firstName} has cancelled this request.\n\n` +
          `No project has been activated. You are welcome to send a new request at any time.`,
        cancelledAt,
      );
      return;
    }

    setDecisionBusy('cancel');
    try {
      const res = await fetch(
        `/api/hire/enquiries/${encodeURIComponent(descriptor.hireEnquiryId)}/decline`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ reason: null }),
        },
      );
      if (!res.ok) {
        const payload = (await res.json().catch(() => null)) as
          | { error?: string; message?: string }
          | null;
        setDecisionError(describeDecisionError('cancel', res.status, payload));
        return;
      }
      // Server confirmed decline. Apply the transition locally.
      const next = cancelHireProject(descriptor, 'creator');
      saveConversation(next);
      setDescriptor(next);
      const cancelledAt =
        next.project.cancelledAtISO ?? new Date().toISOString();
      const firstName = next.intake.creatorDisplayName.split(' ')[0];
      await seedSystemMessage(
        `cancellation_${cancelledAt}`,
        `${firstName} has cancelled this request.\n\n` +
          `No project has been activated. You are welcome to send a new request at any time.`,
        cancelledAt,
      );
    } catch {
      setDecisionError(
        'Could not reach the server. The cancellation has not been recorded — please check your connection and try again.',
      );
    } finally {
      setDecisionBusy('none');
    }
  }

  // For Hire conversations, resolve the service for deeper package
  // details. Personal conversations never need this.
  const hireIntake: HireIntake | null =
    descriptor?.kind === 'hire' ? descriptor.intake : null;
  const service = useMemo<DemoCreatorService | null>(() => {
    if (!hireIntake) return null;
    return getDemoServiceById(hireIntake.serviceId);
  }, [hireIntake]);

  // Name shown on the "other side" of each inbound bubble. For Hire
  // conversations this is the creator; for personal conversations it is
  // the participant. A message is "mine" iff its senderUserId matches
  // the demo self id; otherwise it is inbound and gets the counterparty
  // label.
  const counterpartyName =
    descriptor?.kind === 'hire'
      ? descriptor.intake.creatorDisplayName
      : descriptor?.kind === 'personal'
        ? descriptor.participantDisplayName
        : '';

  const showPaymentNotice = descriptor
    ? shouldShowPaymentSafetyNotice(descriptor)
    : false;

  if (notFound) {
    return (
      <div className="mx-auto max-w-xl px-4 py-10 text-center text-sm text-ink-600">
        <p>This demo chat link has expired (session storage was cleared).</p>
        <Link href="/creator" className="mt-3 inline-block text-brand-600 underline">
          Return to the creator feed
        </Link>
      </div>
    );
  }
  if (!descriptor) {
    return (
      <div className="mx-auto max-w-xl px-4 py-10 text-center text-sm text-ink-500">
        Loading chat…
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-xl flex-1 flex-col">
      {/* Demo-only perspective toggle. In production the viewer is the
          authenticated NexUser — this scaffold exists so the demo can
          honestly show the creator-side Accept / Cancel affordance
          without inventing fake auth. Removed in Stage C. */}
      {descriptor.kind === 'hire' && (
        <DemoViewAsToggle viewAs={viewAs} onChange={setViewAs} />
      )}

      {/* Header chrome varies by conversation kind. */}
      {descriptor.kind === 'hire' ? (
        <PinnedBriefCard
          intake={descriptor.intake}
          project={descriptor.project}
          service={service}
          attachmentPreviews={attachmentPreviews}
          viewAs={viewAs}
          onAccept={handleAccept}
          onCancel={handleCancel}
          decisionBusy={decisionBusy}
          decisionError={decisionError}
        />
      ) : (
        <PersonalHeader descriptor={descriptor} />
      )}

      {/* Payment safety notice — appears for every conversation where
          money is going to change hands. Hire conversations always
          qualify; personal conversations opt in via
          descriptor.showPaymentSafetyNotice. Owner-sealed wording
          2026-12-26. NEX does not process or hold payments. */}
      {showPaymentNotice && <PaymentSafetyNotice />}

      {/* Messages */}
      <section
        aria-label="Conversation"
        className="mt-3 flex-1 space-y-2 overflow-y-auto px-4 pb-4"
      >
        {msgs.map((m) => (
          <MessageBubble
            key={m.id}
            record={m}
            selfUserId={DEMO_SELF_ID}
            counterpartyName={counterpartyName}
            onRetry={handleRetry}
          />
        ))}
        <div ref={bottomRef} />
      </section>

      {/* Composer */}
      <footer
        className="sticky bottom-0 border-t border-ink-100 bg-white"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div className="mx-auto flex max-w-xl items-end gap-2 px-4 py-3">
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSend();
              }
            }}
            placeholder="Reply…"
            rows={1}
            className="flex-1 resize-none rounded-full border border-ink-100 px-4 py-2 text-sm outline-none focus:border-brand-500"
            aria-label="Message composer"
          />
          <button
            type="button"
            onClick={handleSend}
            disabled={!draft.trim() || sending}
            data-testid="chat-send"
            className="rounded-full bg-brand-500 px-4 py-2 text-sm font-semibold text-white shadow-[0_4px_12px_rgba(255,114,0,0.3)] disabled:opacity-50"
          >
            Send
          </button>
        </div>
        <p className="pb-3 text-center text-[10px] text-ink-400">
          Messages persist on this device only · not synced to NEX servers
        </p>
      </footer>
    </div>
  );
}

// ─── Pinned brief card ──────────────────────────────────────────────────

function PinnedBriefCard({
  intake,
  project,
  service,
  attachmentPreviews,
  viewAs,
  onAccept,
  onCancel,
  decisionBusy,
  decisionError,
}: {
  intake: HireIntake;
  project: HireProjectState;
  service: DemoCreatorService | null;
  attachmentPreviews: Record<string, string>;
  viewAs: ViewAs;
  onAccept: () => void;
  onCancel: () => void;
  decisionBusy: 'none' | 'accept' | 'cancel';
  decisionError: string | null;
}) {
  const brief = intake.brief;

  // Resolve selected / originating package labels where possible.
  const selectedPkg: DemoServicePackage | null =
    brief.route === 'advertised' && service
      ? service.packages.find((p) => p.id === brief.packageId) ?? null
      : null;

  const originatingPkg: DemoServicePackage | null =
    intake.originatingPackageId && service
      ? service.packages.find((p) => p.id === intake.originatingPackageId) ?? null
      : null;

  return (
    <section
      className="mx-4 mt-4 overflow-hidden rounded-2xl border border-ink-100 bg-white"
      data-testid="pinned-brief"
    >
      {/* Project-status strip — visible above the creator identity.
          Shows Pending / Active (+ code) / Cancelled. Owner-directed
          2026-12-26 pm: the project code must be prominent in the
          project information area for both customer and creator. */}
      <ProjectStatusStrip project={project} />

      {/* Creator identity */}
      <div className="flex items-center gap-3 border-b border-ink-100 bg-ink-50/40 px-4 py-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={intake.creatorProfileImage}
          alt=""
          className="h-10 w-10 rounded-full border border-ink-100 object-cover"
        />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold text-ink-900">
            {intake.creatorDisplayName}
          </div>
          <div className="text-xs text-ink-500">
            {intake.creatorHandle} · {intake.serviceTagline}
          </div>
        </div>
        <span
          className="inline-flex items-center gap-1 rounded-full bg-ink-50 px-2 py-0.5 text-xs font-semibold text-ink-700"
          aria-label={`Rating ${intake.creatorRating.toFixed(1)} out of 5`}
        >
          <span aria-hidden className="text-amber-500">★</span>
          {intake.creatorRating.toFixed(1)}
        </span>
      </div>

      {/* Brief header */}
      <div className="px-4 pt-3">
        <div className="text-[10px] font-bold uppercase tracking-wider text-brand-600">
          {brief.route === 'advertised'
            ? 'Hire enquiry · advertised gig'
            : 'Hire enquiry · custom brief'}
        </div>
        <div className="mt-0.5 text-sm font-semibold text-ink-900">
          {intake.serviceName}
        </div>
      </div>

      {/* Route body */}
      {brief.route === 'advertised' ? (
        <div className="space-y-3 px-4 pb-3 pt-2">
          <div className="inline-flex max-w-full flex-wrap items-center gap-2 rounded-full border border-brand-500/40 bg-brand-500/5 px-3 py-1 text-xs text-ink-700">
            <span className="font-semibold text-brand-600">
              {selectedPkg?.label ?? brief.packageId}
            </span>
            {selectedPkg && (
              <>
                <span aria-hidden>·</span>
                <span>{formatHireAmount(selectedPkg.priceMinor, intake.currency)}</span>
                <span aria-hidden>·</span>
                <span>{selectedPkg.turnaround}</span>
              </>
            )}
          </div>
          {selectedPkg?.description && (
            <p className="text-xs leading-snug text-ink-700">
              {selectedPkg.description}
            </p>
          )}
          {brief.notesToCreator && (
            <BriefField label="First message">
              <p className="whitespace-pre-wrap text-sm leading-snug text-ink-800">
                {brief.notesToCreator}
              </p>
            </BriefField>
          )}
          <AttachmentsList
            attachments={brief.attachments}
            previews={attachmentPreviews}
          />
        </div>
      ) : (
        <div className="space-y-3 px-4 pb-3 pt-2">
          {originatingPkg && (
            <p className="rounded-lg bg-ink-50 px-3 py-2 text-[11px] leading-snug text-ink-600">
              <strong>Referral:</strong> arrived from the&nbsp;
              <span className="font-semibold text-ink-800">
                {originatingPkg.label}
              </span>
              &nbsp;advertised package — customer chose to request custom work.
            </p>
          )}
          {brief.typeOfWork && (
            <BriefField label="Type of work">
              <p className="text-sm text-ink-800">{brief.typeOfWork}</p>
            </BriefField>
          )}
          {brief.description.trim() ? (
            <BriefField label="Description">
              <p className="whitespace-pre-wrap text-sm leading-snug text-ink-800">
                {brief.description}
              </p>
            </BriefField>
          ) : (
            <div
              data-testid="custom-brief-awaiting"
              className="rounded-lg border border-dashed border-ink-200 bg-ink-50/60 px-3 py-2 text-xs leading-snug text-ink-600"
            >
              <strong className="text-ink-800">Awaiting your details.</strong>{' '}
              Describe your project in the chat below and {intake.creatorDisplayName.split(' ')[0]} will reply.
            </div>
          )}
          {brief.deliverables && (
            <BriefField label="Deliverables">
              <p className="whitespace-pre-wrap text-sm leading-snug text-ink-800">
                {brief.deliverables}
              </p>
            </BriefField>
          )}
          {brief.scope && (
            <BriefField label="Scope / quantity">
              <p className="text-sm text-ink-800">{brief.scope}</p>
            </BriefField>
          )}
          <BriefField label="Budget">
            <p className="text-sm text-ink-800">
              {renderBudget(brief.budget, intake.currency)}
            </p>
          </BriefField>
          {brief.deadlineISO && (
            <BriefField label="Required by">
              <p className="text-sm text-ink-800">
                {formatDeadline(brief.deadlineISO)}
              </p>
            </BriefField>
          )}
          {brief.location && (
            <BriefField label="Location">
              <p className="text-sm text-ink-800">{brief.location}</p>
            </BriefField>
          )}
          {brief.notesToCreator && (
            <BriefField label="Additional instructions">
              <p className="whitespace-pre-wrap text-sm leading-snug text-ink-800">
                {brief.notesToCreator}
              </p>
            </BriefField>
          )}
          <AttachmentsList
            attachments={brief.attachments}
            previews={attachmentPreviews}
          />
        </div>
      )}

      {/* Creator-side decision — visible only to the creator AND
          only while the request is pending. Owner directive
          2026-12-26 pm: the customer must not be able to activate a
          project on behalf of the creator. */}
      {viewAs === 'creator' && project.status === 'pending' && (
        <CreatorDecisionActions
          onAccept={onAccept}
          onCancel={onCancel}
          busy={decisionBusy}
          error={decisionError}
        />
      )}

      {/* Pinned-brief commercial line removed 2026-12-26: payment
          guidance now lives in the standalone `PaymentSafetyNotice`
          rendered at the top of the conversation. Keeping a second
          footer line here would contradict that notice. */}
    </section>
  );
}

// ─── Project status strip ───────────────────────────────────────────────

function ProjectStatusStrip({ project }: { project: HireProjectState }) {
  const [copied, setCopied] = useState(false);

  async function copyCode() {
    if (!project.projectCode) return;
    try {
      await navigator.clipboard.writeText(project.projectCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard denied — swallow */
    }
  }

  if (project.status === 'pending') {
    return (
      <div
        data-testid="project-status-pending"
        className="flex items-center justify-between gap-3 border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs"
      >
        <span className="inline-flex items-center gap-1.5 font-semibold text-amber-900">
          <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-amber-500" />
          Awaiting creator decision
        </span>
        <span className="text-[11px] text-amber-800">Pending request</span>
      </div>
    );
  }
  if (project.status === 'active') {
    return (
      <div
        data-testid="project-status-active"
        className="flex items-center justify-between gap-3 border-b border-emerald-200 bg-emerald-50 px-4 py-2 text-xs"
      >
        <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-900">
          <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
          Project active
        </span>
        {project.projectCode && (
          <button
            type="button"
            onClick={copyCode}
            aria-label={`Copy project code ${project.projectCode}`}
            data-testid="project-code-copy"
            className="inline-flex items-center gap-1 rounded-md bg-white px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-900 ring-1 ring-emerald-200 hover:bg-emerald-100"
          >
            <span>{project.projectCode}</span>
            <span aria-hidden className="text-[9px] uppercase tracking-wider text-emerald-700">
              {copied ? 'copied' : 'copy'}
            </span>
          </button>
        )}
      </div>
    );
  }
  // cancelled
  return (
    <div
      data-testid="project-status-cancelled"
      className="flex items-center justify-between gap-3 border-b border-ink-200 bg-ink-50 px-4 py-2 text-xs"
    >
      <span className="inline-flex items-center gap-1.5 font-semibold text-ink-700">
        <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-ink-400" />
        Request cancelled
      </span>
      <span className="text-[11px] text-ink-500">No project activated</span>
    </div>
  );
}

// ─── Creator decision actions (pending → active | cancelled) ────────────

function CreatorDecisionActions({
  onAccept,
  onCancel,
  busy,
  error,
}: {
  onAccept: () => void;
  onCancel: () => void;
  busy: 'none' | 'accept' | 'cancel';
  error: string | null;
}) {
  return (
    <div className="border-t border-ink-100 bg-ink-50/40 px-4 py-3">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onAccept}
          disabled={busy !== 'none'}
          data-testid="project-accept"
          className="flex-1 rounded-lg bg-brand-500 px-3 py-2 text-xs font-semibold text-white shadow-[0_2px_8px_rgba(255,114,0,0.35)] hover:bg-brand-600 disabled:opacity-60"
        >
          {busy === 'accept' ? 'Accepting…' : 'Accept & Start Project'}
        </button>
        <button
          type="button"
          onClick={onCancel}
          disabled={busy !== 'none'}
          data-testid="project-cancel"
          className="flex-1 rounded-lg border border-ink-200 bg-white px-3 py-2 text-xs font-semibold text-ink-700 hover:bg-ink-50 disabled:opacity-60"
        >
          {busy === 'cancel' ? 'Cancelling…' : 'Cancel Request'}
        </button>
      </div>
      {error && (
        <p
          role="alert"
          data-testid="project-decision-error"
          className="mt-2 rounded-md bg-red-50 px-2 py-1 text-[11px] text-red-700"
        >
          {error}
        </p>
      )}
    </div>
  );
}

/**
 * Map server-side accept/decline error codes to honest copy for the
 * creator. Never swallows the error as "it worked offline" — a real
 * enquiry's status must only change when the server confirms it.
 */
function describeDecisionError(
  op: 'accept' | 'cancel',
  status: number,
  payload: { error?: string; message?: string } | null,
): string {
  const code = payload?.error;
  const label = op === 'accept' ? 'accept' : 'cancel';
  if (status === 503) {
    return code === 'supabase_not_bound'
      ? `The ${label} service is not yet connected. The request remains pending.`
      : `The ${label} service is temporarily unavailable. The request remains pending.`;
  }
  if (status === 501) {
    return `The ${label} endpoint is not ready yet. The request remains pending.`;
  }
  switch (code) {
    case 'not_found':
      return `This request is no longer available. Refresh to see the current status.`;
    case 'only_creator_may_decline':
    case 'only_creator_may_accept':
      return `Only the creator can ${label} this request.`;
    case 'hire_enquiry_not_open':
    case 'enquiry_not_open':
      return `This request has already been ${op === 'accept' ? 'decided' : 'closed'}. Refresh to see the current status.`;
    case 'missing_scope_snapshot':
      return `The request is missing required scope details. It cannot be accepted until the customer resubmits.`;
    case 'invalid_json':
    case 'invalid_body':
      return `The server could not read the request. The ${label} has not been recorded.`;
    case 'forbidden_origin':
      return `This action cannot be performed from this page.`;
    default:
      return (
        payload?.message ||
        `The ${label} did not complete (server returned ${status}). The request remains pending.`
      );
  }
}

// ─── Demo-only "view as" toggle ─────────────────────────────────────────

function DemoViewAsToggle({
  viewAs,
  onChange,
}: {
  viewAs: ViewAs;
  onChange: (v: ViewAs) => void;
}) {
  return (
    <div
      data-testid="demo-view-as-toggle"
      className="mx-4 mt-3 flex items-center justify-between gap-3 rounded-xl border border-dashed border-ink-200 bg-ink-50/60 px-3 py-2 text-[11px] text-ink-600"
    >
      <span>
        <strong className="text-ink-800">Demo scaffolding</strong> — view as
      </span>
      <div className="inline-flex overflow-hidden rounded-full border border-ink-200 bg-white">
        {(['customer', 'creator'] as const).map((v) => (
          <button
            key={v}
            type="button"
            onClick={() => onChange(v)}
            data-testid={`demo-view-as-${v}`}
            aria-pressed={viewAs === v}
            className={[
              'px-2.5 py-0.5 text-[11px] font-semibold capitalize transition',
              viewAs === v
                ? 'bg-brand-500 text-white'
                : 'text-ink-700 hover:bg-ink-50',
            ].join(' ')}
          >
            {v}
          </button>
        ))}
      </div>
    </div>
  );
}

// ─── Payment safety notice ──────────────────────────────────────────────
//
// Owner-sealed copy 2026-12-26. Do not rewrite without owner approval.
// Specifically commits to: NEX does NOT process/hold Hire payments,
// customers and creators arrange payment via third-party providers,
// disputes are the payment provider's responsibility. This is the only
// payment-related copy that should appear at the top of a hire chat.

function PaymentSafetyNotice() {
  return (
    <aside
      role="note"
      aria-label="NEX payment safety notice"
      data-testid="payment-safety-notice"
      className="mx-4 mt-3 rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2.5 text-[11px] leading-snug text-ink-700"
    >
      <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-amber-800">
        A note from NEX about safe payments
      </p>
      <p>
        NEX strongly recommends that customers and creators use trusted
        third-party payment services such as PayPal, Stripe or a reputable
        escrow provider when arranging payments for a project. Please agree
        on the payment method and terms directly with each other before
        work begins.
      </p>
      <p className="mt-1.5">
        Any payment disputes must be raised directly with the payment
        provider, following its dispute-resolution process. NEX does not
        process or hold payments for Hire projects and cannot investigate,
        reverse or resolve payment disputes on behalf of payment providers.
      </p>
      <p className="mt-1.5 font-semibold text-ink-800">
        Stay safe. Use trusted payment services and keep a clear record of
        your agreements.
      </p>
    </aside>
  );
}

function BriefField({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <div className="text-[10px] font-bold uppercase tracking-wider text-ink-500">
        {label}
      </div>
      <div className="mt-0.5">{children}</div>
    </div>
  );
}

function AttachmentsList({
  attachments,
  previews,
}: {
  attachments: AttachmentRef[];
  previews: Record<string, string>;
}) {
  if (attachments.length === 0) return null;
  return (
    <BriefField label={`Attachments (${attachments.length})`}>
      <ul className="mt-1 space-y-1.5">
        {attachments.map((a) => {
          const isImage = a.mimeType.startsWith('image/');
          // Prefer the freshly-created blob URL from IndexedDB hydration.
          // Fall back to any transient previewUrl on the ref (which will
          // be absent after serialization). If neither is present, show
          // a mime-type chip instead of a broken image.
          const url = previews[a.clientId] ?? a.previewUrl;
          return (
            <li
              key={a.clientId}
              className="flex items-center gap-2 rounded-lg border border-ink-100 px-2 py-1.5"
              data-testid={`brief-attachment-${a.clientId}`}
            >
              {isImage && url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={url}
                  alt=""
                  className="h-8 w-8 flex-none rounded border border-ink-100 object-cover"
                />
              ) : (
                <div className="flex h-8 w-8 flex-none items-center justify-center rounded border border-ink-100 bg-ink-50 text-[9px] font-bold uppercase text-ink-500">
                  {(a.mimeType.split('/')[1] ?? 'file').slice(0, 4)}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-medium text-ink-800">
                  {a.filename}
                </div>
                <div className="text-[10px] text-ink-500">
                  {formatBytes(a.sizeBytes)}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      <p className="mt-1 text-[10px] leading-snug text-ink-400">
        Attachments are temporary — only visible in this browser profile.
      </p>
    </BriefField>
  );
}

// ─── Opener / reply builders ────────────────────────────────────────────

function buildOpenerBody(intake: HireIntake): string {
  const firstName = intake.creatorDisplayName.split(' ')[0] ?? 'there';
  if (intake.brief.route === 'advertised') {
    return intake.brief.notesToCreator;
  }
  // Custom brief — the structured brief lives in the pinned card above;
  // this just gets the thread moving. When `description` is empty the
  // customer arrived via "Discuss a different project" and will fill in
  // their requirements by typing in chat.
  const hasDescription = intake.brief.description.trim().length > 0;
  if (!hasDescription) {
    return `Hi ${firstName} — I'd like to discuss a project that isn't covered by your published gigs.`;
  }
  const lines: string[] = [`Hi ${firstName} — I'd like to discuss a project.`];
  if (intake.brief.typeOfWork) lines.push(`Type of work: ${intake.brief.typeOfWork}.`);
  lines.push(intake.brief.description);
  if (intake.brief.notesToCreator) lines.push(intake.brief.notesToCreator);
  return lines.join('\n\n');
}

function buildReplyBody(intake: HireIntake): string {
  const firstName = intake.creatorDisplayName.split(' ')[0] ?? 'there';
  if (intake.brief.route === 'advertised') {
    return (
      `Hi — thanks for reaching out! Happy to take on this one. ` +
      `Can you share any references and your target delivery date so I can confirm the timeline?`
    );
  }
  const hasDescription = intake.brief.description.trim().length > 0;
  if (!hasDescription) {
    return (
      `Hi — happy to hear what you've got in mind. Share a little about the project, ` +
      `what you need and any timeline — I'll come back with some options. — ${firstName}`
    );
  }
  return (
    `Hi — thanks for the brief! I've read it. Happy to put together a proposal. ` +
    `One or two quick questions coming your way so I can get the scope right — speak soon. — ${firstName}`
  );
}

// ─── Formatters ─────────────────────────────────────────────────────────

function renderBudget(b: BudgetIntent, fallbackCurrency: string): string {
  if (b.kind === 'open') return 'Open to proposals';
  if (b.kind === 'fixed') {
    return formatHireAmount(b.amountMinor, b.currency || fallbackCurrency);
  }
  const cur = b.currency || fallbackCurrency;
  return `${formatHireAmount(b.minMinor, cur)} – ${formatHireAmount(b.maxMinor, cur)}`;
}

function formatDeadline(iso: string): string {
  // iso is yyyy-mm-dd from a <input type="date">. Keep locale-neutral
  // to avoid SSR/hydration drift.
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  const [y, m, d] = parts;
  return `${d}/${m}/${y}`;
}

// ─── Personal conversation header ───────────────────────────────────────
//
// Renders when the conversation is an ordinary (non-Hire) chat. No
// pinned brief, no payment safety notice — just the participant's
// identity so the user sees who they're talking to.

function PersonalHeader({ descriptor }: { descriptor: { kind: 'personal'; participantDisplayName: string; participantHandle?: string; participantProfileImage?: string } }) {
  return (
    <section
      className="mx-4 mt-4 flex items-center gap-3 rounded-2xl border border-ink-100 bg-white px-4 py-3"
      data-testid="personal-header"
    >
      {descriptor.participantProfileImage ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={descriptor.participantProfileImage}
          alt=""
          className="h-10 w-10 flex-none rounded-full border border-ink-100 object-cover"
        />
      ) : (
        <div className="flex h-10 w-10 flex-none items-center justify-center rounded-full border border-ink-100 bg-ink-50 text-sm font-semibold text-ink-500">
          {descriptor.participantDisplayName.slice(0, 1).toUpperCase()}
        </div>
      )}
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-semibold text-ink-900">
          {descriptor.participantDisplayName}
        </div>
        {descriptor.participantHandle && (
          <div className="truncate text-xs text-ink-500">
            {descriptor.participantHandle}
          </div>
        )}
      </div>
    </section>
  );
}

// ─── Message bubble ─────────────────────────────────────────────────────

/**
 * Human-readable label for each honest delivery state. 'delivered' is
 * reserved for a future transport that proves recipient-side receipt;
 * nothing in the current build promotes a row to that state.
 */
function deliveryStateLabel(state: DeliveryState | undefined): string {
  switch (state) {
    case 'sending':
      return 'Sending…';
    case 'accepted':
      return 'Sent';
    case 'delivered':
      return 'Delivered';
    case 'failed':
      return 'Failed · tap to retry';
    case 'offline':
      return 'Offline · tap to retry';
    case 'saved':
    default:
      return 'Saved on this device';
  }
}

function MessageBubble({
  record,
  selfUserId,
  counterpartyName,
  onRetry,
}: {
  record: DeviceMessageRecord;
  selfUserId: string;
  counterpartyName: string;
  onRetry: (id: string) => void;
}) {
  // System messages (sender id = nex_system) render as a centered
  // neutral card — no author label, no delivery chrome.
  if (record.senderUserId === NEX_SYSTEM_SENDER_ID) {
    return (
      <div className="flex justify-center" data-testid="chat-system-message">
        <div className="max-w-[88%] rounded-xl border border-ink-100 bg-ink-50 px-3 py-2 text-xs leading-snug text-ink-700 whitespace-pre-wrap">
          {record.body}
        </div>
      </div>
    );
  }

  const mine = record.senderUserId === selfUserId;
  const state = record.deliveryState ?? 'saved';
  const canRetry = mine && (state === 'failed' || state === 'offline');
  return (
    <div className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
      <div className="max-w-[75%]">
        {!mine && (
          <div className="mb-0.5 text-[10px] font-medium text-ink-500">
            {counterpartyName}
          </div>
        )}
        <div
          className={[
            'rounded-2xl px-3 py-2 text-sm leading-snug whitespace-pre-wrap',
            mine
              ? 'bg-brand-500 text-white rounded-br-md'
              : 'bg-white border border-ink-100 text-ink-900 rounded-bl-md',
          ].join(' ')}
        >
          {record.body}
        </div>
        <div className="mt-0.5 flex items-center justify-end gap-2 text-[10px] text-ink-400">
          <span>
            {new Date(record.createdAt).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            })}
          </span>
          {mine &&
            (canRetry ? (
              <button
                type="button"
                onClick={() => onRetry(record.id)}
                data-testid={`chat-retry-${record.id}`}
                className="text-amber-700 underline-offset-2 hover:underline"
              >
                {deliveryStateLabel(state)}
              </button>
            ) : (
              <span
                data-testid={`chat-delivery-${record.id}`}
                aria-label={`Delivery state ${state}`}
              >
                {deliveryStateLabel(state)}
              </span>
            ))}
        </div>
      </div>
    </div>
  );
}
