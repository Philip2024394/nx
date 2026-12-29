"use client";

/**
 * Creator-side accept / decline controls for a single hire enquiry
 * (Stage E · Priority 2).
 *
 * Why a client island, not a server action:
 *   • The accept route needs an idempotency key per click, which is a
 *     client concern (one key per attempt; retry the same key to replay
 *     safely). A server action would re-generate the key on each render.
 *   • We want to render the server error body verbatim so the creator
 *     sees the canonical code (e.g. `only_creator_may_accept`,
 *     `deadline_must_be_future`) rather than a generic toast.
 *
 * NEVER:
 *   • Never claim success on API failure. The button only transitions
 *     to a done state when the server returns 2xx and a usable body.
 *   • Never fall back to any local persistence when the real POST
 *     fails. The owner-sealed rule forbids silent local success paths.
 */
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CTAPillButton } from "@/components/ui/CTAPill";

interface Props {
  enquiryId: string;
  projectSummary: { price: string; deadline: string };
}

type UiState =
  | { phase: "idle" }
  | { phase: "confirm-accept" }
  | { phase: "confirm-decline" }
  | { phase: "working"; which: "accept" | "decline" }
  | { phase: "error"; which: "accept" | "decline"; code: string; message: string }
  | { phase: "accepted"; projectCode: string; workOrderId: string }
  | { phase: "declined" };

function newClientRequestId(): string {
  // Short, URL-safe, random enough for one submit attempt. If the user
  // retries after a network blip the SAME id must be reused (the RPC is
  // idempotent on this key); we rotate only when starting a FRESH attempt.
  return `cli_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(
    36,
  )}`;
}

export function EnquiryActions({ enquiryId, projectSummary }: Props) {
  const router = useRouter();
  const [state, setState] = useState<UiState>({ phase: "idle" });
  const [pending, startTransition] = useTransition();
  // Hold one id across a given accept attempt so a retry after a network
  // failure replays the same key (safe idempotence).
  const [clientRequestId, setClientRequestId] = useState<string>(() =>
    newClientRequestId(),
  );

  async function doAccept() {
    setState({ phase: "working", which: "accept" });
    try {
      const res = await fetch(`/api/hire/enquiries/${enquiryId}/accept`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ clientRequestId }),
      });
      const body = (await res.json().catch(() => null)) as
        | {
            error?: string;
            message?: string;
            workOrderId?: string;
            projectCode?: string;
          }
        | null;
      if (!res.ok || !body || !body.workOrderId || !body.projectCode) {
        setState({
          phase: "error",
          which: "accept",
          code: body?.error ?? "network_error",
          message:
            body?.message ??
            `Accept failed (${res.status}). Please try again.`,
        });
        return;
      }
      setState({
        phase: "accepted",
        workOrderId: body.workOrderId,
        projectCode: body.projectCode,
      });
      // Refresh server-rendered status badge etc.
      startTransition(() => router.refresh());
    } catch (err) {
      setState({
        phase: "error",
        which: "accept",
        code: "network_error",
        message:
          err instanceof Error
            ? `Accept failed: ${err.message}`
            : "Accept failed: network error.",
      });
    }
  }

  async function doDecline(reason: string | null) {
    setState({ phase: "working", which: "decline" });
    try {
      const res = await fetch(`/api/hire/enquiries/${enquiryId}/decline`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ reason }),
      });
      const body = (await res.json().catch(() => null)) as
        | { error?: string; message?: string; status?: string }
        | null;
      if (!res.ok || !body) {
        setState({
          phase: "error",
          which: "decline",
          code: body?.error ?? "network_error",
          message:
            body?.message ??
            `Decline failed (${res.status}). Please try again.`,
        });
        return;
      }
      setState({ phase: "declined" });
      startTransition(() => router.refresh());
    } catch (err) {
      setState({
        phase: "error",
        which: "decline",
        code: "network_error",
        message:
          err instanceof Error
            ? `Decline failed: ${err.message}`
            : "Decline failed: network error.",
      });
    }
  }

  // ---- terminal states ----
  if (state.phase === "accepted") {
    return (
      <section
        className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm"
        data-testid="enquiry-accepted"
      >
        <h3 className="font-semibold text-green-900">Project accepted</h3>
        <p className="mt-1 text-green-900">
          Work order{" "}
          <span className="font-mono">{state.projectCode}</span> created.
        </p>
        <p className="mt-2">
          <a
            href={`/work-orders/${state.workOrderId}`}
            className="text-green-800 underline"
          >
            Open the project →
          </a>
        </p>
      </section>
    );
  }

  if (state.phase === "declined") {
    return (
      <section
        className="rounded-xl border border-gray-200 bg-gray-50 p-4 text-sm"
        data-testid="enquiry-declined"
      >
        <h3 className="font-semibold">Enquiry declined</h3>
        <p className="mt-1 text-gray-700">
          The customer has been notified. No work order was created.
        </p>
      </section>
    );
  }

  // ---- interactive states ----
  const busy = state.phase === "working" || pending;

  return (
    <section
      className="rounded-xl border border-ink-200 p-4"
      data-testid="enquiry-actions"
    >
      <h3 className="text-sm font-semibold uppercase tracking-wide text-ink-600">
        Review &amp; respond
      </h3>
      <p className="mt-1 text-xs text-ink-500">
        Accepting opens a Work Order using the exact scope above
        ({projectSummary.price}, due {projectSummary.deadline}). You
        cannot change those terms from here — if the scope needs to
        change, decline and ask the customer to resubmit.
      </p>

      {state.phase === "error" ? (
        <div
          role="alert"
          className="mt-3 rounded border border-red-200 bg-red-50 p-3 text-sm text-red-900"
          data-testid="enquiry-action-error"
        >
          <div className="font-mono text-xs">{state.code}</div>
          <div>{state.message}</div>
        </div>
      ) : null}

      {state.phase === "confirm-accept" ? (
        <div className="mt-4 rounded border border-ink-200 p-3">
          <p className="text-sm">
            Accept this enquiry and open a Work Order?
          </p>
          <div className="mt-3 flex gap-2">
            <CTAPillButton
              disabled={busy}
              onClick={doAccept}
              data-testid="enquiry-accept-confirm"
              compact
            >
              {busy ? "Accepting…" : "Yes — accept"}
            </CTAPillButton>
            <button
              type="button"
              disabled={busy}
              onClick={() => setState({ phase: "idle" })}
              className="inline-flex items-center justify-center gap-2 rounded-full px-5 py-2 text-brand-600 font-semibold text-sm bg-white border-2 border-brand-500/60 hover:bg-brand-500/5 active:translate-y-px transition disabled:opacity-50 disabled:pointer-events-none focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : state.phase === "confirm-decline" ? (
        <DeclineForm
          busy={busy}
          onCancel={() => setState({ phase: "idle" })}
          onSubmit={doDecline}
        />
      ) : (
        <div className="mt-3 flex gap-2">
          <CTAPillButton
            disabled={busy}
            onClick={() => {
              // Fresh idempotency key for a fresh attempt.
              setClientRequestId(newClientRequestId());
              setState({ phase: "confirm-accept" });
            }}
            data-testid="enquiry-accept"
            compact
          >
            Accept and open Work Order
          </CTAPillButton>
          <button
            type="button"
            disabled={busy}
            onClick={() => setState({ phase: "confirm-decline" })}
            data-testid="enquiry-decline"
            className="inline-flex items-center justify-center gap-2 rounded-full px-5 py-2 text-brand-600 font-semibold text-sm bg-white border-2 border-brand-500/60 hover:bg-brand-500/5 active:translate-y-px transition disabled:opacity-50 disabled:pointer-events-none focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
          >
            Decline
          </button>
        </div>
      )}
    </section>
  );
}

function DeclineForm(props: {
  busy: boolean;
  onCancel: () => void;
  onSubmit: (reason: string | null) => void;
}) {
  const [reason, setReason] = useState("");
  return (
    <div className="mt-4 rounded border border-ink-200 p-3">
      <label
        htmlFor="decline-reason"
        className="block text-sm font-medium text-ink-700"
      >
        Reason (optional — shared with the customer)
      </label>
      <textarea
        id="decline-reason"
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        rows={3}
        maxLength={2000}
        className="mt-1 w-full rounded border border-ink-300 p-2 text-sm"
        data-testid="enquiry-decline-reason"
      />
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          disabled={props.busy}
          onClick={() => props.onSubmit(reason.trim() || null)}
          data-testid="enquiry-decline-confirm"
          className="inline-flex items-center justify-center rounded-full px-5 py-2 text-white font-semibold text-sm bg-off hover:opacity-90 active:translate-y-px transition disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-off/40"
        >
          {props.busy ? "Declining…" : "Decline"}
        </button>
        <button
          type="button"
          disabled={props.busy}
          onClick={props.onCancel}
          className="inline-flex items-center justify-center gap-2 rounded-full px-5 py-2 text-brand-600 font-semibold text-sm bg-white border-2 border-brand-500/60 hover:bg-brand-500/5 active:translate-y-px transition disabled:opacity-50 disabled:pointer-events-none focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
