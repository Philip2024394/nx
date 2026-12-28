/**
 * Supabase-backed support request adapter — SERVER ONLY (Stage S1).
 *
 * This file is the server-only boundary wrapper for
 * `./store-supabase-core.ts`. Route handlers and server components
 * MUST import `createSupabaseSupportAdapter` from this file, not from
 * the core. The `import 'server-only'` below fails the Next build if
 * any client bundle pulls this module in.
 *
 * Why the split: the `server-only` package throws unconditionally at
 * CJS load time outside of Next's RSC loader, which means Node's test
 * runner cannot load an `import 'server-only'` module directly. The
 * core module (identical logic, no server-only import) is unit-testable
 * in isolation; this wrapper preserves the production boundary.
 *
 * See `./store-supabase-core.ts` for the adapter logic and
 * documentation.
 */
import 'server-only';

export {
  createSupabaseSupportAdapterCore as createSupabaseSupportAdapter,
  type SupportAdapter,
  type SupportInsertableClient,
  type SupportPersistenceRecord,
} from './store-supabase-core.ts';
