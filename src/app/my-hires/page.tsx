/**
 * NEX "My Hires" — index for the logged-in user showing Hire Enquiries and
 * Work Orders where they are the customer OR the creator.
 *
 * Status: UI shell. Reads from Supabase when bound; otherwise shows the
 * awaiting-binding state (no fabricated rows).
 */
import Link from "next/link";
import PhoneFrame from "@/components/PhoneFrame";
import { getOrCreateVisitor } from "@/lib/session/session";
import { adminOrNull } from "@/lib/server/supabase-admin";
import type { WorkOrderStatus } from "@/lib/work-orders/types";
import type { HireEnquiryStatus } from "@/lib/hire/types";

// Layout policy (owner directive, sealed): on desktop this page
// renders inside the iPhone chassis via <PhoneFrame/>; on mobile the
// chassis is dropped.

interface HireEnquiryRow {
  id: string;
  service_title_snapshot: string;
  status: HireEnquiryStatus;
  created_at: string;
  customer_user_id: string;
  creator_user_id: string;
}

interface WorkOrderIndexRow {
  id: string;
  project_code: string;
  status: WorkOrderStatus;
  deadline_at: string;
  customer_user_id: string;
  creator_user_id: string;
}

export default async function MyHiresPage() {
  const visitor = await getOrCreateVisitor();
  const client = adminOrNull();

  if (!client) {
    return (
      <main className="min-h-screen bg-ink-50/50 sm:bg-ink-100/40">
        <PhoneFrame ariaLabel="My Hires — mobile preview">
          <div className="p-6">
            <h1 className="text-2xl font-semibold">My Hires</h1>
            <p className="mt-4 text-sm text-gray-600">
              Hire Enquiries and Work Orders become visible here once the NEX
              Supabase project is bound. Nothing is shown until the real data
              source is reachable — NEX does not fabricate activity.
            </p>
          </div>
        </PhoneFrame>
      </main>
    );
  }

  const [{ data: enquiries }, { data: orders }] = await Promise.all([
    client
      .from("hire_enquiries")
      .select("id, service_title_snapshot, status, created_at, customer_user_id, creator_user_id")
      .or(`customer_user_id.eq.${visitor.id},creator_user_id.eq.${visitor.id}`)
      .order("created_at", { ascending: false })
      .limit(100),
    client
      .from("work_orders")
      .select("id, project_code, status, deadline_at, customer_user_id, creator_user_id")
      .or(`customer_user_id.eq.${visitor.id},creator_user_id.eq.${visitor.id}`)
      .order("created_at", { ascending: false })
      .limit(100),
  ]);

  const enquiryRows = (enquiries ?? []) as unknown as HireEnquiryRow[];
  const workOrderRows = (orders ?? []) as unknown as WorkOrderIndexRow[];

  return (
    <main className="min-h-screen bg-ink-50/50 sm:bg-ink-100/40">
      <PhoneFrame ariaLabel="My Hires — mobile preview">
        <div className="p-6 space-y-8">
          <h1 className="text-2xl font-semibold">My Hires</h1>

      <section>
        <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-600">
          Work Orders
        </h2>
        {workOrderRows.length === 0 ? (
          <p className="mt-2 text-sm text-gray-500">No Work Orders yet.</p>
        ) : (
          <ul className="mt-2 divide-y divide-gray-200">
            {workOrderRows.map((w) => {
              const role = w.creator_user_id === visitor.id ? "creator" : "customer";
              return (
                <li key={w.id} className="py-3">
                  <Link href={`/work-orders/${w.id}`} className="block hover:underline">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="font-mono text-xs text-gray-500">{w.project_code}</div>
                        <div className="text-sm">
                          <span className="font-medium">{w.status}</span>
                          <span className="text-gray-500"> · {role}</span>
                        </div>
                      </div>
                      <div className="text-xs text-gray-500">
                        deadline {new Date(w.deadline_at).toISOString().slice(0, 10)}
                      </div>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section>
        <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-600">
          Hire Enquiries
        </h2>
        {enquiryRows.length === 0 ? (
          <p className="mt-2 text-sm text-gray-500">No Hire Enquiries yet.</p>
        ) : (
          <ul className="mt-2 divide-y divide-gray-200">
            {enquiryRows.map((e) => {
              const role = e.creator_user_id === visitor.id ? "creator" : "customer";
              return (
                <li key={e.id} className="py-3">
                  <Link href={`/my-hires/${e.id}`} className="block hover:underline">
                    <div className="text-sm">
                      <span className="font-medium">{e.service_title_snapshot}</span>
                      <span className="text-gray-500"> · {e.status} · {role}</span>
                    </div>
                    <div className="text-xs text-gray-500">
                      created {new Date(e.created_at).toISOString().slice(0, 10)}
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
        </div>
      </PhoneFrame>
    </main>
  );
}
