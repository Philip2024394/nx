/**
 * NEX Work Order detail page.
 *
 * Status: UI shell. Reads the work_order row + its timeline via Supabase
 * admin() when the canonical project is bound; otherwise renders the
 * "awaiting binding" state. When the binding lands, this page displays
 * the live Work Order; action buttons will wire to the API routes authored
 * alongside this file.
 *
 * The page NEVER fabricates completion, ratings, evidence, or tip-paid
 * status. If a datum is absent it is shown as absent, not inferred.
 */
import { notFound } from "next/navigation";
import PhoneFrame from "@/components/PhoneFrame";
import { getOrCreateVisitor } from "@/lib/session/session";
import { adminOrNull } from "@/lib/server/supabase-admin";
import type { WorkOrderStatus, WorkOrderTimelineEventType } from "@/lib/work-orders/types";

// Layout policy (owner directive, sealed): on desktop this page
// renders inside the iPhone chassis via <PhoneFrame/>; on mobile the
// chassis is dropped.

interface WorkOrderRow {
  id: string;
  project_code: string;
  customer_user_id: string;
  creator_user_id: string;
  scope_description_snapshot: string;
  price_minor_snapshot: number;
  currency_snapshot: string;
  deadline_at: string;
  deadline_original: string;
  status: WorkOrderStatus;
  created_at: string;
}

interface TimelineRow {
  id: string;
  event_type: WorkOrderTimelineEventType;
  actor_user_id: string | null;
  created_at: string;
  payload: Record<string, unknown> | null;
}

function fmtMoney(minor: number, currency: string): string {
  const major = minor / 100;
  return `${currency} ${major.toFixed(2)}`;
}

function fmtDate(iso: string): string {
  return new Date(iso).toISOString().replace("T", " ").slice(0, 16) + " UTC";
}

export default async function WorkOrderPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const visitor = await getOrCreateVisitor();
  const client = adminOrNull();

  if (!client) {
    return (
      <main className="min-h-screen bg-ink-50/50 sm:bg-ink-100/40">
        <PhoneFrame ariaLabel="Work Order — mobile preview">
          <div className="p-6">
            <h1 className="text-2xl font-semibold">Work Order</h1>
            <p className="mt-4 text-sm text-gray-600">
              Work Orders become operational once the NEX Supabase project is bound.
              The schema, transactional RPCs, and policies are authored and ready
              for review at <code>D:/nx/migrations/0014–0023</code>. Until then this
              page is intentionally empty — NEX does not fabricate state.
            </p>
          </div>
        </PhoneFrame>
      </main>
    );
  }

  const { data: wo, error: woErr } = await client
    .from("work_orders")
    .select(
      "id, project_code, customer_user_id, creator_user_id, scope_description_snapshot, price_minor_snapshot, currency_snapshot, deadline_at, deadline_original, status, created_at",
    )
    .eq("id", id)
    .maybeSingle();
  if (woErr || !wo) {
    notFound();
  }
  const order = wo as unknown as WorkOrderRow;
  if (
    order.customer_user_id !== visitor.id &&
    order.creator_user_id !== visitor.id
  ) {
    // Return 404 rather than 403 to prevent enumeration.
    notFound();
  }

  const role = order.creator_user_id === visitor.id ? "creator" : "customer";

  const { data: events } = await client
    .from("work_order_timeline_events")
    .select("id, event_type, actor_user_id, created_at, payload")
    .eq("work_order_id", id)
    .order("created_at", { ascending: true })
    .limit(500);

  const timeline = (events ?? []) as unknown as TimelineRow[];

  const terminal: WorkOrderStatus[] = [
    "completed_on_time",
    "completed_late",
    "cancelled_by_customer",
    "cancelled_by_creator",
    "cancelled_mutual",
    "failed_review",
  ];
  const isTerminal = terminal.includes(order.status);

  return (
    <main className="min-h-screen bg-ink-50/50 sm:bg-ink-100/40">
      <PhoneFrame ariaLabel="Work Order — mobile preview">
        <div className="p-6 space-y-6">
      <header>
        <div className="text-xs uppercase tracking-wide text-gray-500">
          {order.project_code}
        </div>
        <h1 className="text-2xl font-semibold">Work Order</h1>
        <div className="mt-1 text-sm text-gray-700">
          Status: <span className="font-medium">{order.status}</span>
          {" · "}
          Role: <span className="font-medium">{role}</span>
        </div>
      </header>

      <section className="rounded border border-gray-200 p-4">
        <h2 className="text-sm font-semibold">Agreed scope (immutable)</h2>
        <p className="mt-2 whitespace-pre-wrap text-sm text-gray-800">
          {order.scope_description_snapshot}
        </p>
        <dl className="mt-4 grid grid-cols-2 gap-2 text-sm">
          <dt className="text-gray-500">Agreed price</dt>
          <dd>{fmtMoney(order.price_minor_snapshot, order.currency_snapshot)}</dd>
          <dt className="text-gray-500">Original deadline</dt>
          <dd>{fmtDate(order.deadline_original)}</dd>
          <dt className="text-gray-500">Current deadline</dt>
          <dd>{fmtDate(order.deadline_at)}</dd>
        </dl>
        {order.deadline_at !== order.deadline_original && (
          <p className="mt-2 text-xs text-gray-600">
            The deadline has been changed via amendment. The original is
            preserved above and never overwritten.
          </p>
        )}
      </section>

      <section>
        <h2 className="text-sm font-semibold">Timeline</h2>
        <ol className="mt-2 space-y-2 text-sm">
          {timeline.length === 0 ? (
            <li className="text-gray-500">No events yet.</li>
          ) : (
            timeline.map((e) => (
              <li key={e.id} className="border-l-2 border-gray-200 pl-3">
                <div className="font-mono text-xs text-gray-500">
                  {fmtDate(e.created_at)}
                </div>
                <div>
                  <span className="font-medium">{e.event_type}</span>
                  {e.payload ? (
                    <code className="ml-2 text-xs text-gray-600">
                      {JSON.stringify(e.payload)}
                    </code>
                  ) : null}
                </div>
              </li>
            ))
          )}
        </ol>
      </section>

      {isTerminal ? (
        <p className="text-xs text-gray-500">
          This Work Order is in a terminal state. No further actions change its
          outcome. Any tip actions are user-reported only — NEX does not process
          or verify Hire-related payments.
        </p>
      ) : (
        <p className="text-xs text-gray-500">
          Action buttons (post update, submit, accept, request changes, propose
          amendment, cancel) wire to the authored API routes once the canonical
          Supabase project is bound.
        </p>
      )}
        </div>
      </PhoneFrame>
    </main>
  );
}
