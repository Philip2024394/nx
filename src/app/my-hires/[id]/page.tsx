/**
 * NEX Hire — Enquiry detail page (Stage E · Priority 2).
 *
 * Server component. Reads the full participant-gated server-authoritative
 * scope via `readHireEnquiryForActor` and renders it so the creator can
 * inspect the complete immutable snapshot BEFORE accepting, and the
 * customer can verify the same immutable record after submission.
 *
 * Access model:
 *   • Session must be CLAIMED (requireClaimedHireActor). Transient /
 *     guest sessions are redirected to the root with an explanatory
 *     query flag; we do NOT render partial scope for unauthenticated
 *     callers.
 *   • The RPC itself enforces `actor must equal customer OR creator`.
 *     A claimed-but-unrelated user surfaces as `not_participant` and is
 *     rendered as a 403 state here, never leaking scope.
 *
 * Why render on the server, not the browser:
 *   Rendering here avoids a second round-trip for the GET /api/.../:id
 *   endpoint and keeps the scope JSON out of a client-exposed window
 *   fetch where a browser extension could capture it. The accept/decline
 *   actions are the only state-mutating surface; they live in a small
 *   client island (`EnquiryActions.tsx`).
 */
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import PhoneFrame from "@/components/PhoneFrame";
import { requireClaimedHireActor } from "@/lib/hire/session-identity";
import { readHireEnquiryForActor } from "@/lib/hire/rpc";
import { EnquiryActions } from "./EnquiryActions";
import { SectionCard } from "@/components/ui/SectionCard";

// Layout policy (owner directive, sealed): on desktop this page
// renders inside the iPhone chassis via <PhoneFrame/>; on mobile the
// chassis is dropped.

const ENQUIRY_UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function formatMinor(minor: number | null, currency: string | null): string {
  if (minor == null) return "—";
  const major = minor / 100;
  const cur = currency ?? "";
  // Keep the format intentionally minimal — the authoritative display
  // currency is always what the customer typed; we do not localise it.
  return `${cur} ${major.toFixed(2)}`.trim();
}

function formatDateISO(iso: string | null): string {
  if (!iso) return "—";
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return iso;
  return new Date(t).toISOString().slice(0, 10);
}

/**
 * Narrow helpers for the jsonb columns (`customer_deliverables`,
 * `customer_milestones`). The RPC layer deliberately types these as
 * `unknown` because the DB stores arbitrary jsonb; this page is the
 * presentation boundary where we accept the shape defined by the POST
 * route's zod schema and render it.
 */
interface DeliverableRow {
  label: string;
  note?: string | null;
}
interface MilestoneRow {
  label: string;
  dueAtISO?: string | null;
  note?: string | null;
}

function asDeliverables(v: unknown): DeliverableRow[] {
  if (!Array.isArray(v)) return [];
  const out: DeliverableRow[] = [];
  for (const item of v) {
    if (item && typeof item === "object") {
      const r = item as Record<string, unknown>;
      if (typeof r.label === "string") {
        out.push({
          label: r.label,
          note: typeof r.note === "string" ? r.note : null,
        });
      }
    }
  }
  return out;
}

function asMilestones(v: unknown): MilestoneRow[] {
  if (!Array.isArray(v)) return [];
  const out: MilestoneRow[] = [];
  for (const item of v) {
    if (item && typeof item === "object") {
      const r = item as Record<string, unknown>;
      if (typeof r.label === "string") {
        out.push({
          label: r.label,
          dueAtISO: typeof r.dueAtISO === "string" ? r.dueAtISO : null,
          note: typeof r.note === "string" ? r.note : null,
        });
      }
    }
  }
  return out;
}

export default async function HireEnquiryDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  if (!ENQUIRY_UUID_RE.test(id)) {
    notFound();
  }

  const actor = await requireClaimedHireActor();
  if (!actor.ok) {
    // A 401/claim redirect would normally live in an app-level redirect
    // helper. Until that lands, send the user back to the index with a
    // query flag so the shell can show a claim prompt. We deliberately
    // do not render the enquiry shell with a login modal overlay — that
    // would leak the enquiry id in the URL bar unnecessarily.
    redirect("/my-hires?claim=required");
  }

  const outcome = await readHireEnquiryForActor({
    hireEnquiryId: id,
    actorUserId: actor.visitor.id,
  });

  if (!outcome.ok) {
    if (outcome.code === "not_participant") {
      return (
        <main className="min-h-screen bg-ink-50/50 sm:bg-ink-100/40">
          <PhoneFrame ariaLabel="Hire enquiry — mobile preview">
            <div className="p-6">
              <h1 className="text-2xl font-semibold">Not available</h1>
              <p className="mt-4 text-sm text-gray-600">
                This enquiry is private to its customer and creator. If you
                believe you should have access, check that you are signed in
                under the same NEX account that was party to the enquiry.
              </p>
              <p className="mt-6 text-sm">
                <Link href="/my-hires" className="text-blue-600 hover:underline">
                  ← Back to My Hires
                </Link>
              </p>
            </div>
          </PhoneFrame>
        </main>
      );
    }
    if (outcome.code === "supabase_not_bound") {
      return (
        <main className="min-h-screen bg-ink-50/50 sm:bg-ink-100/40">
          <PhoneFrame ariaLabel="Hire enquiry — mobile preview">
            <div className="p-6">
              <h1 className="text-2xl font-semibold">Awaiting data binding</h1>
              <p className="mt-4 text-sm text-gray-600">
                Hire enquiries become visible once the NEX Supabase project
                is bound. Nothing is shown until the real data source is
                reachable — NEX does not fabricate activity.
              </p>
            </div>
          </PhoneFrame>
        </main>
      );
    }
    return (
      <main className="min-h-screen bg-ink-50/50 sm:bg-ink-100/40">
        <PhoneFrame ariaLabel="Hire enquiry — mobile preview">
          <div className="p-6">
            <h1 className="text-2xl font-semibold">Couldn&apos;t load enquiry</h1>
            <p className="mt-4 text-sm text-gray-600">{outcome.message}</p>
          </div>
        </PhoneFrame>
      </main>
    );
  }

  const enquiry = outcome.result;
  if (!enquiry) {
    notFound();
  }

  const role =
    enquiry.creatorUserId === actor.visitor.id ? "creator" : "customer";
  const deliverables = asDeliverables(enquiry.customerDeliverables);
  const milestones = asMilestones(enquiry.customerMilestones);
  const canAcceptOrDecline = role === "creator" && enquiry.status === "open";

  return (
    <main className="min-h-screen bg-ink-50/50 sm:bg-ink-100/40">
      <PhoneFrame ariaLabel="Hire enquiry — mobile preview">
        <div className="p-6 space-y-6">
      <nav className="text-sm">
        <Link href="/my-hires" className="text-blue-600 hover:underline">
          ← My Hires
        </Link>
      </nav>

      <header className="space-y-1">
        <h1 className="text-2xl font-semibold">
          {enquiry.serviceTitleSnapshot ?? "Hire enquiry"}
        </h1>
        <p className="text-sm text-gray-600">
          <span className="font-mono text-xs">{enquiry.id}</span>
          <span> · status </span>
          <span className="font-medium">{enquiry.status}</span>
          <span> · you are the {role}</span>
        </p>
        <p className="text-xs text-gray-500">
          Submitted {formatDateISO(enquiry.createdAtISO)}
        </p>
      </header>

      {/* Parties */}
      <SectionCard title="Parties" icon={<SectionPartiesGlyph />}>
        <dl className="mt-1 grid grid-cols-1 gap-3 text-sm sm:grid-cols-2 px-1">
          <div>
            <dt className="text-xs text-ink-500">Customer</dt>
            <dd className="font-medium">
              {enquiry.customerDisplayName ?? "(name unavailable)"}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-ink-500">Creator</dt>
            <dd className="font-medium">
              {enquiry.creatorDisplayName ?? "(name unavailable)"}
            </dd>
          </div>
        </dl>
      </SectionCard>

      {/* Agreed scope — the immutable customer_* snapshot */}
      <SectionCard title="Agreed scope" icon={<SectionScopeGlyph />}>
        <p className="text-[11px] text-ink-500 px-1">
          This is the server-authoritative, DB-immutable snapshot the
          customer submitted. Neither party can edit it after submission.
        </p>

        <dl className="mt-3 space-y-4 text-sm px-1">
          <div>
            <dt className="text-xs uppercase tracking-wide text-ink-500">
              Project description
            </dt>
            <dd className="mt-1 whitespace-pre-wrap text-ink-900">
              {enquiry.customerScopeDescription ?? "—"}
            </dd>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <dt className="text-xs uppercase tracking-wide text-ink-500">
                Agreed price
              </dt>
              <dd className="mt-1 font-mono">
                {formatMinor(
                  enquiry.customerPriceMinor,
                  enquiry.customerCurrency,
                )}
              </dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wide text-ink-500">
                Deadline
              </dt>
              <dd className="mt-1 font-mono">
                {formatDateISO(enquiry.customerDeadlineAtISO)}
              </dd>
            </div>
          </div>

          <div>
            <dt className="text-xs uppercase tracking-wide text-ink-500">
              Deliverables
            </dt>
            <dd className="mt-1">
              {deliverables.length === 0 ? (
                <span className="text-ink-500">
                  None listed by the customer.
                </span>
              ) : (
                <ul className="list-disc space-y-1 pl-5">
                  {deliverables.map((d, i) => (
                    <li key={i}>
                      <span className="font-medium">{d.label}</span>
                      {d.note ? (
                        <span className="text-ink-600"> — {d.note}</span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </dd>
          </div>

          <div>
            <dt className="text-xs uppercase tracking-wide text-ink-500">
              Milestones
            </dt>
            <dd className="mt-1">
              {milestones.length === 0 ? (
                <span className="text-ink-500">
                  No milestones specified. The customer indicated a single
                  delivery against the deadline above.
                </span>
              ) : (
                <ol className="space-y-2">
                  {milestones.map((m, i) => (
                    <li key={i} className="rounded border border-ink-100 p-2">
                      <div className="font-medium">{m.label}</div>
                      <div className="text-xs text-ink-500">
                        due {formatDateISO(m.dueAtISO ?? null)}
                      </div>
                      {m.note ? (
                        <div className="mt-1 text-ink-700">{m.note}</div>
                      ) : null}
                    </li>
                  ))}
                </ol>
              )}
            </dd>
          </div>
        </dl>
      </SectionCard>

      {/* Advertised product snapshot — the service as it was at enquiry time */}
      <SectionCard title="Advertised service snapshot" icon={<SectionListingGlyph />}>
        <p className="text-[11px] text-ink-500 px-1">
          The service listing as it stood at enquiry time. Preserved so
          the agreed scope can always be read in context, even if the
          creator later re-prices or retires the listing.
        </p>
        <dl className="mt-3 space-y-3 text-sm px-1">
          <div>
            <dt className="text-xs uppercase tracking-wide text-ink-500">
              Service
            </dt>
            <dd className="mt-1">
              {enquiry.serviceTitleSnapshot ?? "—"}
              {enquiry.variantLabelSnapshot ? (
                <span className="text-ink-600">
                  {" "}
                  · {enquiry.variantLabelSnapshot}
                </span>
              ) : null}
            </dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wide text-ink-500">
              Indicative price
            </dt>
            <dd className="mt-1 font-mono">
              {formatMinor(
                enquiry.indicativePriceMinorSnapshot,
                enquiry.indicativePriceCurrencySnapshot,
              )}
              {enquiry.indicativeTurnaroundSnapshot ? (
                <span className="text-ink-600">
                  {" "}
                  · {enquiry.indicativeTurnaroundSnapshot}
                </span>
              ) : null}
            </dd>
          </div>
          {enquiry.serviceDescriptionSnapshot ? (
            <div>
              <dt className="text-xs uppercase tracking-wide text-ink-500">
                Listing description
              </dt>
              <dd className="mt-1 whitespace-pre-wrap text-ink-900">
                {enquiry.serviceDescriptionSnapshot}
              </dd>
            </div>
          ) : null}
        </dl>
      </SectionCard>

      {/* Actions — creator-only, only when open */}
      {canAcceptOrDecline ? (
        <EnquiryActions
          enquiryId={enquiry.id}
          projectSummary={{
            price: formatMinor(
              enquiry.customerPriceMinor,
              enquiry.customerCurrency,
            ),
            deadline: formatDateISO(enquiry.customerDeadlineAtISO),
          }}
        />
      ) : null}

      {role === "customer" && enquiry.status === "open" ? (
        <section className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          Waiting on {enquiry.creatorDisplayName ?? "the creator"} to
          accept your request. You&apos;ll see the agreed project here
          with the same scope as soon as they do.
        </section>
      ) : null}
        </div>
      </PhoneFrame>
    </main>
  );
}

function SectionPartiesGlyph() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="9" cy="8" r="3" />
      <circle cx="17" cy="10" r="2.5" />
      <path d="M3 20c0-3 3-5 6-5s6 2 6 5" />
      <path d="M15 20c0-2 2-3.5 4-3.5" />
    </svg>
  );
}

function SectionScopeGlyph() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="4" y="4" width="16" height="16" rx="2" />
      <path d="M8 9h8M8 13h8M8 17h5" />
    </svg>
  );
}

function SectionListingGlyph() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 7l9-4 9 4-9 4-9-4z" />
      <path d="M3 12l9 4 9-4" />
      <path d="M3 17l9 4 9-4" />
    </svg>
  );
}
