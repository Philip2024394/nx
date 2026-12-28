/**
 * Supabase support adapter — PURE CORE (Stage S1).
 *
 * This file contains the adapter logic WITHOUT the `server-only`
 * import. The server-only guard lives in the thin wrapper at
 * `./store-supabase.ts`, which is what the route imports. Splitting
 * the two lets Node's test runner load this module directly — the
 * `server-only` package throws unconditionally at CJS load outside
 * of Next's RSC loader.
 *
 * Nothing else should import this module. Route handlers and server
 * components must go through `./store-supabase.ts` so the server-only
 * boundary is enforced.
 *
 * Design notes repeated here for the file-level audit trail:
 *   - The adapter is a thin contract: `append(record)`. No reads. No
 *     list endpoints. Support rows are consumed out-of-band by
 *     operators via the service-role key, not by any application
 *     surface in this repository.
 *   - The Supabase client is injected (optional parameter). In
 *     production the thin wrapper calls `createSupabaseSupportAdapterCore()`
 *     with no argument and the factory lazily imports and resolves
 *     `admin()` from `src/lib/server/supabase-admin.ts`. Tests pass
 *     a fake client implementing the minimal surface we touch.
 *   - Fail-closed: any Supabase error is converted into a thrown
 *     `Error`. The route handler maps a thrown error to a 500
 *     `persist_failed` response. There is NO JSON-file fallback from
 *     this path — see the route branch and the acceptance tests.
 */
import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Minimum shape the adapter needs from a Supabase client. Declaring
 * this locally lets tests pass a hand-built fake without importing
 * `@supabase/supabase-js` into the test harness.
 */
export interface SupportInsertableClient {
  from(table: string): {
    insert(row: Record<string, unknown>): Promise<{
      error: { code?: string; message: string } | null;
    }>;
  };
}

/**
 * Shape handed to the adapter. Field names match the current
 * SupportRequestRecord in `src/app/api/support/route.ts` (camelCase);
 * the adapter maps them to snake_case columns as defined in
 * migration 0033. A single place to update if either side renames.
 */
export interface SupportPersistenceRecord {
  reference: string;
  receivedAt: string;
  nexId: string;
  slug: string | null;
  tier: 'free' | 'paid' | 'paid_business';
  planId: string;
  email: string;
  categoryId: string;
  transactionReference: string | null;
  description: string;
}

export interface SupportAdapter {
  append(record: SupportPersistenceRecord): Promise<void>;
}

/**
 * Build a SupportAdapter. Pass a client to inject a fake in tests;
 * omit it in production and the service-role `admin()` client is
 * lazily resolved via dynamic import.
 */
export function createSupabaseSupportAdapterCore(
  client?: SupportInsertableClient | SupabaseClient,
): SupportAdapter {
  return {
    async append(record: SupportPersistenceRecord): Promise<void> {
      let c: SupportInsertableClient;
      if (client) {
        c = client as SupportInsertableClient;
      } else {
        const { admin } = await import('../server/supabase-admin.ts');
        c = admin() as unknown as SupportInsertableClient;
      }

      const { error } = await c.from('support_requests').insert({
        reference: record.reference,
        received_at: record.receivedAt,
        nex_id: record.nexId,
        slug: record.slug,
        tier: record.tier,
        plan_id: record.planId,
        email: record.email,
        category_id: record.categoryId,
        transaction_reference: record.transactionReference,
        description: record.description,
      });

      if (error) {
        // Preserve the Supabase error code where available so the
        // route can log it server-side, but never surface the raw
        // message to the client — the route returns the generic
        // `persist_failed` envelope.
        throw new Error(
          `supabase_support_insert_failed:${error.code ?? 'unknown'}`,
        );
      }
    },
  };
}
