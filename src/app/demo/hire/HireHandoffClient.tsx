'use client';

/**
 * Client half of the revised /demo/hire page.
 *
 * Two selectable routes:
 *   1. Hire advertised gig — package picker over the creator's
 *      advertised packages.
 *   2. Request different work — universal custom brief form.
 *
 * Commercial neutrality (owner amendment 2026-12-26):
 *   - No commission / subscription / fee promises in this file.
 *   - Payment copy is scoped to "for this demo, arranged directly
 *     between customer and creator" — it does NOT promise that will
 *     remain the permanent NEX model.
 *   - The `HireIntake` payload carries no commercial fields.
 *
 * Demo isolation:
 *   - Attachments are blob URLs only. Marked clearly as temporary.
 *   - sessionStorage handoff; no fetch, no Supabase, no real message
 *     delivery.
 *   - Step 3 (rendering the pinned brief inside /demo/chat) is a
 *     separate task; until it lands, the chat screen will not yet
 *     display the full brief.
 */
import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import type { DemoCreatorService } from '@/lib/demo/creator-services';
import { formatDemoPrice } from '@/lib/demo/creator-services';
import { getEntitlements } from '@/lib/demo/creator-entitlements';
import { putAttachment } from '@/lib/demo/hire-attachment-store';
import {
  buildHireConversation,
  saveConversation,
} from '@/lib/demo/conversation-types';
import {
  type AttachmentRef,
  type BudgetIntent,
  type HireBrief,
  type HireIntake,
  type HireRoute,
  formatBytes,
  hireIntakeStorageKey,
} from '@/lib/demo/hire-types';

interface Props {
  service: DemoCreatorService;
  initialPackageId: string;
  /**
   * Which world the form is running in.
   *
   *   • `demo` (default) — sessionStorage + IndexedDB handoff, no fetch,
   *     no Supabase. Used from `/demo/hire/*` to let people try the
   *     intake without an account.
   *
   *   • `real` — POST `/api/hire/enquiries`. On success, navigate to
   *     `/my-hires/{enquiryId}` where both parties see the server-
   *     authoritative immutable scope. On failure the form NEVER
   *     silently falls back to sessionStorage — it renders the server
   *     error so the customer knows the enquiry did not reach the
   *     creator.
   *
   * `realCreatorUserId` / `realProductId` / `realVariantId` are only
   * consulted in `real` mode. In demo mode they are ignored and the
   * ids from the DemoCreatorService are used for the stub payload.
   */
  mode?: 'demo' | 'real';
  realCreatorUserId?: string;
  realProductId?: string;
  realVariantId?: string | null;
}

type BudgetKind = BudgetIntent['kind'];

interface MilestoneDraft {
  localId: string;
  label: string;
  dueAt: string; // yyyy-mm-dd
  note: string;
}

interface SubmitError {
  code: string;
  message: string;
}

export function HireHandoffClient({
  service,
  initialPackageId,
  mode = 'demo',
  realCreatorUserId,
  realProductId,
  realVariantId,
}: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [submitError, setSubmitError] = useState<SubmitError | null>(null);

  const { creator, packages, product } = service;
  const currency = product.currency;
  const firstName = creator.displayName.split(' ')[0] ?? 'creator';

  // Attachment limits come from the creator's tier entitlements.
  // Centralising this means moving a creator between tiers is a
  // one-line change in `creator-services.ts` — no grep-hunt through UI.
  const limits = useMemo(() => getEntitlements(creator.tier), [creator.tier]);
  const maxCount = limits.hireAttachmentMaxCount;
  const maxBytes = limits.hireAttachmentMaxBytes;

  // ─── Route + shared state ────────────────────────────────────────────
  const [route, setRoute] = useState<HireRoute>('advertised');
  const [selectedPackageId, setSelectedPackageId] = useState<string>(initialPackageId);

  const selectedPkg = useMemo(
    () => packages.find((p) => p.id === selectedPackageId) ?? packages[0]!,
    [packages, selectedPackageId],
  );

  // ─── Route-1 state: notes seed for advertised brief ──────────────────
  const advertisedNotesDefault = useMemo(
    () =>
      `Hi ${firstName} — I'd like to hire you for your "${product.name}" ` +
      `(${selectedPkg.label}, ${formatDemoPrice(selectedPkg.priceMinor, currency)}, ` +
      `${selectedPkg.turnaround}). Happy to share the brief in chat. Thanks!`,
    [firstName, product.name, selectedPkg, currency],
  );
  const [advertisedNotes, setAdvertisedNotes] = useState(advertisedNotesDefault);
  // Keep the advertised notes aligned with the current package selection
  // UNLESS the customer has started customizing them.
  const advertisedNotesTouched = useRef(false);
  useEffect(() => {
    if (!advertisedNotesTouched.current) {
      setAdvertisedNotes(advertisedNotesDefault);
    }
  }, [advertisedNotesDefault]);

  // ─── Route-2 state: custom brief ─────────────────────────────────────
  const [typeOfWork, setTypeOfWork] = useState('');
  const [description, setDescription] = useState('');
  const [deliverables, setDeliverables] = useState('');
  const [scope, setScope] = useState('');
  const [deadline, setDeadline] = useState(''); // ISO date (yyyy-mm-dd)
  const [location, setLocation] = useState('');
  const [customNotes, setCustomNotes] = useState('');

  // Budget widget — defaults to "open to proposals"
  const [budgetKind, setBudgetKind] = useState<BudgetKind>('open');
  const [budgetFixed, setBudgetFixed] = useState(''); // e.g. "250"
  const [budgetMin, setBudgetMin] = useState('');
  const [budgetMax, setBudgetMax] = useState('');

  // Milestones — optional list. Owner-sealed rule: this is a customer
  // intent, not a billed schedule. NX does NOT process payments against
  // milestones. The server stores the array as jsonb; the shape is
  // mirrored in POST /api/hire/enquiries' zod schema.
  const [milestones, setMilestones] = useState<MilestoneDraft[]>([]);

  function addMilestone() {
    setMilestones((list) => [
      ...list,
      {
        localId: `m_${Math.random().toString(36).slice(2, 10)}`,
        label: '',
        dueAt: '',
        note: '',
      },
    ]);
  }

  function updateMilestone(localId: string, patch: Partial<MilestoneDraft>) {
    setMilestones((list) =>
      list.map((m) => (m.localId === localId ? { ...m, ...patch } : m)),
    );
  }

  function removeMilestone(localId: string) {
    setMilestones((list) => list.filter((m) => m.localId !== localId));
  }

  // ─── Attachments (shared across routes) ──────────────────────────────
  const [attachments, setAttachments] = useState<AttachmentRef[]>([]);
  const [attachError, setAttachError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  // Live File objects keyed by clientId. Not in React state because we
  // never render them directly, and we don't want re-renders when the
  // map mutates. Written to IndexedDB on submit so the Chat page can
  // recreate blob URLs after this component unmounts.
  const filesRef = useRef<Map<string, File>>(new Map());

  // Revoke blob URLs on unmount so the browser frees memory even if
  // the user navigates away without submitting. The blobs themselves
  // are preserved in IndexedDB on successful submit, so the Chat page
  // can rebuild fresh URLs.
  useEffect(() => {
    return () => {
      for (const a of attachmentsRef.current) {
        if (!a.previewUrl) continue;
        try {
          URL.revokeObjectURL(a.previewUrl);
        } catch {
          /* ignore */
        }
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Keep a ref in sync so the unmount effect sees the latest list
  // without needing to depend on it.
  const attachmentsRef = useRef<AttachmentRef[]>([]);
  useEffect(() => {
    attachmentsRef.current = attachments;
  }, [attachments]);

  function handleAttachmentPick(files: FileList | null) {
    if (!files || files.length === 0) return;
    setAttachError(null);
    const next: AttachmentRef[] = [...attachments];
    for (const file of Array.from(files)) {
      if (next.length >= maxCount) {
        setAttachError(
          `Demo limit: up to ${maxCount} files per brief.`,
        );
        break;
      }
      if (file.size > maxBytes) {
        setAttachError(
          `"${file.name}" exceeds the ${formatBytes(maxBytes)} per-file demo limit.`,
        );
        continue;
      }
      const url = URL.createObjectURL(file);
      const clientId = `att_${Math.random().toString(36).slice(2, 10)}`;
      filesRef.current.set(clientId, file);
      next.push({
        clientId,
        filename: file.name,
        sizeBytes: file.size,
        mimeType: file.type || 'application/octet-stream',
        previewUrl: url,
      });
    }
    setAttachments(next);
    // Reset the input so re-selecting the same file re-triggers change.
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  function removeAttachment(clientId: string) {
    setAttachments((list) => {
      const victim = list.find((a) => a.clientId === clientId);
      if (victim?.previewUrl) {
        try {
          URL.revokeObjectURL(victim.previewUrl);
        } catch {
          /* ignore */
        }
      }
      filesRef.current.delete(clientId);
      return list.filter((a) => a.clientId !== clientId);
    });
  }

  // ─── Validation ──────────────────────────────────────────────────────
  const canSubmit = useMemo(() => {
    if (route === 'advertised') {
      return !!selectedPkg && advertisedNotes.trim().length > 0;
    }
    // Custom: description is the only required field.
    return description.trim().length > 0;
  }, [route, selectedPkg, advertisedNotes, description]);

  // ─── Build payload + submit ──────────────────────────────────────────
  function buildBudget(): BudgetIntent {
    if (budgetKind === 'open') return { kind: 'open' };
    if (budgetKind === 'fixed') {
      const amount = parseMoneyToMinor(budgetFixed);
      return amount == null
        ? { kind: 'open' }
        : { kind: 'fixed', amountMinor: amount, currency };
    }
    const lo = parseMoneyToMinor(budgetMin);
    const hi = parseMoneyToMinor(budgetMax);
    if (lo == null || hi == null) return { kind: 'open' };
    return { kind: 'range', minMinor: Math.min(lo, hi), maxMinor: Math.max(lo, hi), currency };
  }

  /**
   * Build the server scope object from the current form state. Shared
   * by the real-mode POST path and the demo-mode preview so the two
   * stay structurally identical. Returns null if the form state cannot
   * be mapped (missing required real-mode fields).
   */
  function buildServerScope():
    | null
    | {
        description: string;
        deliverables: Array<{ label: string; note: string | null }> | null;
        priceMinor: number;
        currency: string;
        deadlineAtISO: string;
        milestones: Array<{
          label: string;
          dueAtISO: string | null;
          note: string | null;
        }> | null;
      } {
    // Deliverables: we capture a textarea in the form (one per line).
    // Each non-empty line becomes a deliverable row with no separate note.
    const deliverableLines =
      route === 'custom'
        ? deliverables
            .split('\n')
            .map((l) => l.trim())
            .filter((l) => l.length > 0)
        : [];
    const deliverableRows =
      deliverableLines.length === 0
        ? null
        : deliverableLines.map((l) => ({ label: l, note: null }));

    // Price: we only have a committed minor amount when the customer
    // picks "fixed". "Range" / "open" cannot be sent to the server —
    // the server scope.priceMinor is non-negative integer. For the
    // advertised route we use the selected package's price.
    let priceMinor: number | null = null;
    if (route === 'advertised') {
      priceMinor = selectedPkg.priceMinor;
    } else if (budgetKind === 'fixed') {
      priceMinor = parseMoneyToMinor(budgetFixed);
    }
    if (priceMinor == null) return null;

    // Deadline: the form collects yyyy-mm-dd; the server expects a full
    // ISO datetime. Normalise to end-of-day UTC so the deadline is
    // "any time on that date".
    let deadlineAtISO: string;
    if (route === 'advertised') {
      // No explicit deadline input on the advertised path — derive a
      // placeholder 14 days out. Owner may choose to require an
      // explicit input here; for now this keeps the field non-empty
      // so the server-side validator does not reject on `deadline_must_be_future`.
      const t = new Date();
      t.setUTCDate(t.getUTCDate() + 14);
      deadlineAtISO = t.toISOString();
    } else {
      if (!deadline) return null;
      // Append end-of-day so "today" is still in the future when sent.
      const parsed = new Date(`${deadline}T23:59:59.000Z`);
      if (!Number.isFinite(parsed.getTime())) return null;
      deadlineAtISO = parsed.toISOString();
    }

    const milestoneRows =
      milestones
        .map((m) => ({
          label: m.label.trim(),
          dueAtISO: m.dueAt
            ? new Date(`${m.dueAt}T23:59:59.000Z`).toISOString()
            : null,
          note: m.note.trim() || null,
        }))
        .filter((m) => m.label.length > 0);

    return {
      description:
        route === 'advertised'
          ? advertisedNotes.trim()
          : description.trim(),
      deliverables: deliverableRows,
      priceMinor,
      currency,
      deadlineAtISO,
      milestones: milestoneRows.length === 0 ? null : milestoneRows,
    };
  }

  async function submitReal(): Promise<void> {
    setSubmitError(null);

    const creatorUserId = realCreatorUserId ?? '';
    const productId = realProductId ?? '';
    if (!creatorUserId || !productId) {
      setSubmitError({
        code: 'missing_real_ids',
        message:
          'Internal error: the real-mode intake is missing creator/product ids. The enquiry was not sent.',
      });
      return;
    }

    const scope = buildServerScope();
    if (!scope) {
      setSubmitError({
        code: 'invalid_scope',
        message:
          'A required scope field is missing. Check that the price is a fixed amount and the deadline is set.',
      });
      return;
    }

    const firstMessageBody =
      route === 'advertised' ? advertisedNotes.trim() : description.trim();
    const clientRequestId = `cli_${Math.random()
      .toString(36)
      .slice(2, 10)}${Date.now().toString(36)}`;

    try {
      const res = await fetch('/api/hire/enquiries', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          creatorUserId,
          productId,
          variantId: realVariantId ?? null,
          clientRequestId,
          firstMessageBody,
          scope,
        }),
      });
      const body = (await res.json().catch(() => null)) as
        | {
            error?: string;
            message?: string;
            enquiryId?: string;
            conversationId?: string;
          }
        | null;

      // Owner-sealed rule: NEVER claim success on a non-ok status. Show
      // the server's code verbatim so the customer can see exactly what
      // was rejected (e.g. `account_not_claimed`, `self_party_forbidden`,
      // `deadline_must_be_future`). NEVER fall back to sessionStorage.
      if (!res.ok || !body || !body.enquiryId) {
        setSubmitError({
          code: body?.error ?? 'network_error',
          message:
            body?.message ??
            `Could not send the enquiry (status ${res.status}). Nothing has been saved — please try again.`,
        });
        return;
      }

      const target = `/my-hires/${body.enquiryId}`;
      startTransition(() => {
        router.push(target);
      });
    } catch (err) {
      setSubmitError({
        code: 'network_error',
        message:
          err instanceof Error
            ? `Could not send the enquiry: ${err.message}`
            : 'Could not send the enquiry: network error.',
      });
    }
  }

  async function handleSubmit() {
    if (!canSubmit || pending) return;

    if (mode === 'real') {
      await submitReal();
      return;
    }

    const conversationId = `demo_conv_${Math.random().toString(36).slice(2, 10)}`;

    // Strip transient `previewUrl` from the serialized attachments —
    // Chat rebuilds those from IndexedDB blobs on mount.
    const serialisedAttachments: AttachmentRef[] = attachments.map((a) => ({
      clientId: a.clientId,
      filename: a.filename,
      sizeBytes: a.sizeBytes,
      mimeType: a.mimeType,
      // previewUrl intentionally omitted
    }));

    const brief: HireBrief =
      route === 'advertised'
        ? {
            route: 'advertised',
            packageId: selectedPkg.id,
            notesToCreator: advertisedNotes.trim(),
            attachments: serialisedAttachments,
          }
        : {
            route: 'custom',
            typeOfWork: typeOfWork.trim() || undefined,
            description: description.trim(),
            deliverables: deliverables.trim() || undefined,
            scope: scope.trim() || undefined,
            budget: buildBudget(),
            deadlineISO: deadline || undefined,
            location: location.trim() || undefined,
            notesToCreator: customNotes.trim() || undefined,
            attachments: serialisedAttachments,
          };

    const intake: HireIntake = {
      creatorId: creator.id,
      creatorDisplayName: creator.displayName,
      creatorHandle: creator.handle,
      creatorProfileImage: creator.profileImage,
      creatorRating: creator.rating,
      serviceId: product.id,
      serviceName: product.name,
      serviceTagline: creator.tagline,
      currency,
      // originatingPackageId preserved regardless of chosen route
      originatingPackageId: initialPackageId || undefined,
      brief,
      createdAtISO: new Date().toISOString(),
    };

    // Persist each blob to IndexedDB BEFORE navigating so Chat can
    // find them. If IDB is unavailable the Chat page falls back to
    // rendering filename + size chips without previews.
    await Promise.all(
      attachments.map((a) => {
        const file = filesRef.current.get(a.clientId);
        if (!file) return Promise.resolve(false);
        return putAttachment(
          conversationId,
          {
            clientId: a.clientId,
            filename: a.filename,
            sizeBytes: a.sizeBytes,
            mimeType: a.mimeType,
          },
          file,
        );
      }),
    );

    // Persist via the unified conversation descriptor API so the shared
    // NEX chat reads this as a 'hire' conversation. Legacy Hire-intake
    // key is also written below as a short-lived compatibility measure
    // in case an older tab reloads mid-flow before the chat mounts.
    saveConversation(buildHireConversation(conversationId, intake));
    try {
      sessionStorage.setItem(
        hireIntakeStorageKey(conversationId),
        JSON.stringify(intake),
      );
    } catch {
      // sessionStorage disabled — proceed; the chat page will show a
      // "brief not available" state. Nothing is lost beyond this tab.
    }

    startTransition(() => {
      router.push(`/demo/chat/${conversationId}`);
    });
  }

  // ─── Render ──────────────────────────────────────────────────────────
  return (
    <div className="space-y-4" data-testid="hire-intake">
      {/* Creator identity */}
      <section className="overflow-hidden rounded-2xl border border-ink-100 bg-white">
        <div className="flex items-center gap-3 px-4 py-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={creator.profileImage}
            alt=""
            className="h-12 w-12 flex-none rounded-full border border-ink-100 object-cover"
          />
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-semibold text-ink-900">
              {creator.displayName}
            </div>
            <div className="truncate text-xs text-ink-500">
              {creator.handle} · {creator.tagline}
            </div>
          </div>
          <span
            className="inline-flex items-center gap-1 rounded-full bg-ink-50 px-2 py-0.5 text-xs font-semibold text-ink-700"
            aria-label={`Rating ${creator.rating.toFixed(1)} out of 5`}
          >
            <span aria-hidden className="text-amber-500">★</span>
            {creator.rating.toFixed(1)}
          </span>
        </div>
      </section>

      {/* Route selector */}
      <section className="overflow-hidden rounded-2xl border border-ink-100 bg-white">
        <div className="border-b border-ink-100 bg-ink-50/40 px-4 py-3">
          <div className="text-[11px] font-bold uppercase tracking-wider text-ink-500">
            What would you like {firstName} to do?
          </div>
        </div>
        <div className="grid grid-cols-1 gap-2 p-3 sm:grid-cols-2">
          <RouteCard
            active={route === 'advertised'}
            onSelect={() => setRoute('advertised')}
            label="Hire this advertised gig"
            sub="Pick one of the creator's advertised packages."
            badge="Selected gig"
            testId="route-advertised"
          />
          <RouteCard
            active={route === 'custom'}
            onSelect={() => setRoute('custom')}
            label="Request different work"
            sub="Different project? Ask for a custom proposal."
            badge="Custom"
            testId="route-custom"
          />
        </div>
      </section>

      {/* Route 1 — advertised */}
      {route === 'advertised' && (
        <section
          className="overflow-hidden rounded-2xl border border-ink-100 bg-white"
          data-testid="advertised-panel"
        >
          <div className="border-b border-ink-100 bg-ink-50/40 px-4 py-3">
            <div className="text-[11px] font-bold uppercase tracking-wider text-ink-500">
              Choose a package
            </div>
            <p className="mt-1 text-xs text-ink-600">{product.name}</p>
          </div>
          <div className="space-y-2 p-3">
            {packages.map((p) => {
              const isSel = p.id === selectedPackageId;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedPackageId(p.id)}
                  data-testid={`pkg-${p.id}`}
                  aria-pressed={isSel}
                  className={[
                    'w-full rounded-xl border p-3 text-left transition',
                    isSel
                      ? 'border-brand-500 bg-brand-500/5 shadow-[0_2px_0_0_rgba(255,114,0,0.25)_inset]'
                      : 'border-ink-100 bg-white hover:border-ink-200',
                  ].join(' ')}
                >
                  <div className="flex items-baseline justify-between gap-3">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-bold text-ink-900">
                        {p.label}
                      </div>
                      <div className="text-[11px] text-ink-500">{p.turnaround}</div>
                    </div>
                    <div className="flex-none text-sm font-bold text-ink-900">
                      {formatDemoPrice(p.priceMinor, currency)}
                    </div>
                  </div>
                  <p className="mt-2 text-xs leading-snug text-ink-700">
                    {p.description}
                  </p>
                  {isSel && (
                    <ul className="mt-2 space-y-1 text-xs text-ink-700">
                      {p.includes.map((item, i) => (
                        <li key={i} className="flex gap-2">
                          <span
                            aria-hidden
                            className="mt-[3px] block h-1 w-1 flex-none rounded-full bg-brand-500"
                          />
                          <span className="leading-snug">{item}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </button>
              );
            })}
          </div>

          <div className="border-t border-ink-100 px-4 py-3">
            <label
              htmlFor="advertised-notes"
              className="text-[10px] font-bold uppercase tracking-wider text-ink-500"
            >
              First message to {firstName}
            </label>
            <textarea
              id="advertised-notes"
              value={advertisedNotes}
              onChange={(e) => {
                advertisedNotesTouched.current = true;
                setAdvertisedNotes(e.target.value);
              }}
              maxLength={4000}
              rows={5}
              className="mt-1 w-full resize-y rounded-xl border border-ink-100 px-3 py-2 text-sm leading-snug outline-none focus:border-brand-500"
              data-testid="advertised-notes"
            />
            <div className="mt-1 text-right text-[11px] text-ink-400">
              {advertisedNotes.length} / 4000
            </div>
          </div>
        </section>
      )}

      {/* Route 2 — custom */}
      {route === 'custom' && (
        <section
          className="overflow-hidden rounded-2xl border border-ink-100 bg-white"
          data-testid="custom-panel"
        >
          <div className="border-b border-ink-100 bg-ink-50/40 px-4 py-3">
            <div className="text-[11px] font-bold uppercase tracking-wider text-ink-500">
              Describe your project
            </div>
            <p className="mt-1 text-xs text-ink-600">
              Only <strong>Project description</strong> is required. Everything
              else is optional — you can agree the rest with {firstName} in chat.
            </p>
          </div>

          <div className="space-y-4 p-4">
            <Field label="Type of work" hint="e.g. Fashion campaign, product shoot">
              <input
                type="text"
                value={typeOfWork}
                onChange={(e) => setTypeOfWork(e.target.value)}
                maxLength={120}
                className="w-full rounded-xl border border-ink-100 px-3 py-2 text-sm outline-none focus:border-brand-500"
                data-testid="custom-typeOfWork"
              />
            </Field>

            <Field label="Project description" required>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={4000}
                rows={5}
                placeholder={`I need ${firstName} to…`}
                className="w-full resize-y rounded-xl border border-ink-100 px-3 py-2 text-sm leading-snug outline-none focus:border-brand-500"
                data-testid="custom-description"
                required
              />
              <div className="mt-1 text-right text-[11px] text-ink-400">
                {description.length} / 4000
              </div>
            </Field>

            <Field label="Deliverables" hint="What you need produced.">
              <textarea
                value={deliverables}
                onChange={(e) => setDeliverables(e.target.value)}
                maxLength={2000}
                rows={2}
                className="w-full resize-y rounded-xl border border-ink-100 px-3 py-2 text-sm leading-snug outline-none focus:border-brand-500"
                data-testid="custom-deliverables"
              />
            </Field>

            <Field label="Scope / quantity" hint="Count, hours, days, pages — whatever fits.">
              <input
                type="text"
                value={scope}
                onChange={(e) => setScope(e.target.value)}
                maxLength={200}
                className="w-full rounded-xl border border-ink-100 px-3 py-2 text-sm outline-none focus:border-brand-500"
                data-testid="custom-scope"
              />
            </Field>

            <Field
              label="Budget"
              hint={`Prices in ${currency}. You don't have to commit to a number — pick "Open to proposals" to discuss in chat.`}
            >
              <BudgetSelector
                currency={currency}
                kind={budgetKind}
                setKind={setBudgetKind}
                fixed={budgetFixed}
                setFixed={setBudgetFixed}
                min={budgetMin}
                setMin={setBudgetMin}
                max={budgetMax}
                setMax={setBudgetMax}
              />
            </Field>

            <Field label="Required completion date" hint="Optional.">
              <input
                type="date"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="w-full rounded-xl border border-ink-100 px-3 py-2 text-sm outline-none focus:border-brand-500"
                data-testid="custom-deadline"
              />
            </Field>

            <Field label="Location" hint="If the work has to happen somewhere specific.">
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                maxLength={200}
                className="w-full rounded-xl border border-ink-100 px-3 py-2 text-sm outline-none focus:border-brand-500"
                data-testid="custom-location"
              />
            </Field>

            <Field
              label="Milestones"
              hint="Optional. Break the project into checkpoints. NEX does NOT process payments against milestones — this is an intent only."
            >
              <div className="space-y-2" data-testid="milestones-panel">
                {milestones.map((m) => (
                  <div
                    key={m.localId}
                    className="rounded-xl border border-ink-100 p-3"
                    data-testid={`milestone-${m.localId}`}
                  >
                    <input
                      type="text"
                      value={m.label}
                      onChange={(e) =>
                        updateMilestone(m.localId, { label: e.target.value })
                      }
                      placeholder="Milestone label (e.g. First draft)"
                      maxLength={200}
                      className="w-full rounded-lg border border-ink-100 px-3 py-2 text-sm outline-none focus:border-brand-500"
                      data-testid={`milestone-label-${m.localId}`}
                    />
                    <div className="mt-2 flex items-center gap-2">
                      <input
                        type="date"
                        value={m.dueAt}
                        onChange={(e) =>
                          updateMilestone(m.localId, { dueAt: e.target.value })
                        }
                        className="flex-1 rounded-lg border border-ink-100 px-3 py-2 text-sm outline-none focus:border-brand-500"
                        data-testid={`milestone-due-${m.localId}`}
                      />
                      <button
                        type="button"
                        onClick={() => removeMilestone(m.localId)}
                        aria-label="Remove milestone"
                        className="rounded-lg px-2 py-1 text-xs text-ink-500 hover:bg-ink-100 hover:text-ink-900"
                        data-testid={`milestone-remove-${m.localId}`}
                      >
                        Remove
                      </button>
                    </div>
                    <textarea
                      value={m.note}
                      onChange={(e) =>
                        updateMilestone(m.localId, { note: e.target.value })
                      }
                      rows={2}
                      maxLength={1000}
                      placeholder="Note (optional)"
                      className="mt-2 w-full resize-y rounded-lg border border-ink-100 px-3 py-2 text-sm outline-none focus:border-brand-500"
                      data-testid={`milestone-note-${m.localId}`}
                    />
                  </div>
                ))}
                <button
                  type="button"
                  onClick={addMilestone}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-ink-200 px-4 py-2 text-xs font-semibold text-ink-700 hover:border-brand-500 hover:text-brand-600"
                  data-testid="milestone-add"
                >
                  + Add milestone
                </button>
              </div>
            </Field>

            <Field label="Additional instructions" hint="Anything else the creator should know.">
              <textarea
                value={customNotes}
                onChange={(e) => setCustomNotes(e.target.value)}
                maxLength={4000}
                rows={3}
                className="w-full resize-y rounded-xl border border-ink-100 px-3 py-2 text-sm leading-snug outline-none focus:border-brand-500"
                data-testid="custom-notes"
              />
            </Field>
          </div>
        </section>
      )}

      {/* Attachments — shared across both routes */}
      <section
        className="overflow-hidden rounded-2xl border border-ink-100 bg-white"
        data-testid="attachments-panel"
      >
        <div className="border-b border-ink-100 bg-ink-50/40 px-4 py-3">
          <div className="text-[11px] font-bold uppercase tracking-wider text-ink-500">
            Attachments
          </div>
          <p className="mt-1 text-xs text-ink-600">
            Photos, designs, references, examples. Up to{' '}
            {maxCount} files, {formatBytes(maxBytes)} each.
          </p>
          <p className="mt-1 text-[11px] text-ink-500">
            <strong>Temporary demo storage.</strong> Files stay in this browser
            tab only and are not uploaded or persisted anywhere by NEX.
          </p>
        </div>

        <div className="space-y-2 p-3">
          {attachments.length === 0 && (
            <p className="rounded-lg bg-ink-50 px-3 py-2 text-xs text-ink-500">
              No attachments yet.
            </p>
          )}
          {attachments.map((a) => {
            const isImage = a.mimeType.startsWith('image/');
            return (
              <div
                key={a.clientId}
                className="flex items-center gap-3 rounded-xl border border-ink-100 px-3 py-2"
                data-testid={`attachment-${a.clientId}`}
              >
                <div className="flex-none">
                  {isImage ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={a.previewUrl}
                      alt=""
                      className="h-10 w-10 rounded-lg border border-ink-100 object-cover"
                    />
                  ) : (
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-ink-100 bg-ink-50 text-[10px] font-bold uppercase text-ink-500">
                      {(a.mimeType.split('/')[1] ?? 'file').slice(0, 4)}
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium text-ink-900">
                    {a.filename}
                  </div>
                  <div className="text-[11px] text-ink-500">
                    {formatBytes(a.sizeBytes)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => removeAttachment(a.clientId)}
                  aria-label={`Remove ${a.filename}`}
                  data-testid={`remove-${a.clientId}`}
                  className="flex-none rounded-full p-1.5 text-ink-500 hover:bg-ink-100 hover:text-ink-900"
                >
                  <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden>
                    <path d="M18.3 5.7L12 12l6.3 6.3-1.4 1.4L10.6 13.4 4.3 19.7 2.9 18.3 9.2 12 2.9 5.7l1.4-1.4L10.6 10.6l6.3-6.3 1.4 1.4z" />
                  </svg>
                </button>
              </div>
            );
          })}

          <input
            ref={fileInputRef}
            type="file"
            multiple
            onChange={(e) => handleAttachmentPick(e.target.files)}
            className="hidden"
            data-testid="attachment-input"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={attachments.length >= maxCount}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-ink-200 px-4 py-3 text-sm font-semibold text-ink-700 hover:border-brand-500 hover:text-brand-600 disabled:opacity-50"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden>
              <path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6z" />
            </svg>
            Add files
          </button>
          {attachError && (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-700" role="alert">
              {attachError}
            </p>
          )}
        </div>
      </section>

      {/* Submit error — real-mode only. Surfaced BEFORE the CTA so the
          customer cannot miss it and never gets a false sense of success. */}
      {submitError && (
        <section
          role="alert"
          data-testid="submit-error"
          className="overflow-hidden rounded-2xl border border-red-200 bg-red-50"
        >
          <div className="px-4 py-3">
            <div className="font-mono text-xs text-red-800">
              {submitError.code}
            </div>
            <p className="mt-1 text-sm text-red-900">{submitError.message}</p>
          </div>
        </section>
      )}

      {/* Continue CTA + honest demo footer */}
      <section className="overflow-hidden rounded-2xl border border-ink-100 bg-white">
        <div className="px-4 py-4">
          <button
            type="button"
            onClick={handleSubmit}
            disabled={!canSubmit || pending}
            data-testid="send-to-chat"
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-500 px-4 py-3 text-sm font-semibold text-white shadow-[0_4px_12px_rgba(255,114,0,0.35)] transition hover:bg-brand-600 disabled:opacity-60"
          >
            {pending
              ? mode === 'real'
                ? 'Sending to creator…'
                : 'Opening Chat…'
              : mode === 'real'
              ? 'Send enquiry to creator'
              : 'Continue to NEX Chat'}
            <span aria-hidden className="text-base leading-none">→</span>
          </button>

          {!canSubmit && route === 'custom' && (
            <p className="mt-2 text-center text-[11px] text-ink-500">
              Add a project description to continue.
            </p>
          )}

          <p className="mt-3 rounded-lg bg-ink-50 p-3 text-[11px] leading-snug text-ink-600">
            <strong>For this demo</strong>, payment is arranged directly between
            you and the creator. NEX&apos;s eventual commercial model is still
            being evaluated — this screen makes no permanent promise about
            commission, fees, or subscriptions.
          </p>
          <p className="mt-2 text-center text-[11px] text-ink-400">
            Conceptual interface, not a live booking.
          </p>
        </div>
      </section>
    </div>
  );
}

// ─── Small sub-components ──────────────────────────────────────────────

function RouteCard(props: {
  active: boolean;
  onSelect: () => void;
  label: string;
  sub: string;
  badge: string;
  testId: string;
}) {
  return (
    <button
      type="button"
      onClick={props.onSelect}
      data-testid={props.testId}
      aria-pressed={props.active}
      className={[
        'rounded-xl border p-3 text-left transition',
        props.active
          ? 'border-brand-500 bg-brand-500/5'
          : 'border-ink-100 bg-white hover:border-ink-200',
      ].join(' ')}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="text-sm font-bold text-ink-900">{props.label}</div>
        <span
          className={[
            'rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider',
            props.active
              ? 'bg-brand-500/15 text-brand-600'
              : 'bg-ink-50 text-ink-500',
          ].join(' ')}
        >
          {props.badge}
        </span>
      </div>
      <p className="mt-1 text-xs leading-snug text-ink-600">{props.sub}</p>
    </button>
  );
}

function Field(props: {
  label: string;
  hint?: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <label className="text-[10px] font-bold uppercase tracking-wider text-ink-500">
          {props.label}
          {props.required && <span className="ml-1 text-brand-600">*</span>}
        </label>
      </div>
      {props.hint && (
        <p className="mt-0.5 text-[11px] leading-snug text-ink-500">{props.hint}</p>
      )}
      <div className="mt-1">{props.children}</div>
    </div>
  );
}

function BudgetSelector(props: {
  currency: string;
  kind: BudgetKind;
  setKind: (k: BudgetKind) => void;
  fixed: string;
  setFixed: (v: string) => void;
  min: string;
  setMin: (v: string) => void;
  max: string;
  setMax: (v: string) => void;
}) {
  return (
    <div className="space-y-2">
      <div className="inline-flex rounded-xl border border-ink-100 bg-ink-50 p-1" role="tablist">
        {(
          [
            { k: 'fixed' as const, label: 'Fixed' },
            { k: 'range' as const, label: 'Range' },
            { k: 'open' as const, label: 'Open to proposals' },
          ]
        ).map(({ k, label }) => {
          const on = props.kind === k;
          return (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => props.setKind(k)}
              data-testid={`budget-kind-${k}`}
              className={[
                'rounded-lg px-3 py-1.5 text-xs font-semibold transition',
                on ? 'bg-white text-ink-900 shadow-sm' : 'text-ink-500 hover:text-ink-700',
              ].join(' ')}
            >
              {label}
            </button>
          );
        })}
      </div>

      {props.kind === 'fixed' && (
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-ink-500">{props.currency}</span>
          <input
            type="number"
            inputMode="decimal"
            min="0"
            step="1"
            value={props.fixed}
            onChange={(e) => props.setFixed(e.target.value)}
            placeholder="e.g. 250"
            className="w-full rounded-xl border border-ink-100 px-3 py-2 text-sm outline-none focus:border-brand-500"
            data-testid="budget-fixed"
          />
        </div>
      )}
      {props.kind === 'range' && (
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-ink-500">{props.currency}</span>
          <input
            type="number"
            inputMode="decimal"
            min="0"
            step="1"
            value={props.min}
            onChange={(e) => props.setMin(e.target.value)}
            placeholder="min"
            className="w-full rounded-xl border border-ink-100 px-3 py-2 text-sm outline-none focus:border-brand-500"
            data-testid="budget-min"
          />
          <span aria-hidden className="text-ink-400">–</span>
          <input
            type="number"
            inputMode="decimal"
            min="0"
            step="1"
            value={props.max}
            onChange={(e) => props.setMax(e.target.value)}
            placeholder="max"
            className="w-full rounded-xl border border-ink-100 px-3 py-2 text-sm outline-none focus:border-brand-500"
            data-testid="budget-max"
          />
        </div>
      )}
      {props.kind === 'open' && (
        <p className="rounded-lg bg-ink-50 px-3 py-2 text-xs text-ink-600">
          You and the creator will agree the price in chat.
        </p>
      )}
    </div>
  );
}

/** Parse a user-entered money string (whole units) to minor units.
 *  "250" → 25000. "250.5" → 25050. Returns null if unparseable. */
function parseMoneyToMinor(raw: string): number | null {
  const s = raw.trim();
  if (!s) return null;
  const n = Number(s);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n * 100);
}
