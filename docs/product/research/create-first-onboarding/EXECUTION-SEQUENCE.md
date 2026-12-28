# NEX Creator Hire + Work Order — consolidated execution sequence

**Status:** Executable plan + inventory of authored artifacts. No applied migrations, no commits, no deployment.
**Repo:** `D:/nx` (canonical `Philip2024394/nx.git`).
**Canonical Supabase project ref:** `yhjbhovxzjpfsdktqenb` (canonical NX per `CLAUDE.md` § 8.a, sealed 2026-12-26). The ref `ijvqdvsvwtwxzcqmoqit` is nexapp's production project and is BLOCKED for NX. Superseded sandbox ref `msdonkkechxzgagyguoe` remains blacklisted.
**Date:** 2026-12-25.

This document is the single ordered implementation plan. Research specs (CREATOR-SERVICES-* , SUPABASE-MIGRATION-READINESS, WORK-ORDER-SYSTEM) are predecessors. Do not re-expand them. This file is the "what to do, in what order, with what approval" plan.

---

## 0. Governance (unchanged)

- **Authored locally:** migration files, API routes, TypeScript types, tests, export scripts, documentation.
- **Requires owner approval:** applying migrations to a bound Supabase project; creating buckets; deploying; committing; pushing; running export against production data.
- **Permanent invariants:** 0% NEX commission on Creator Hire; no NEX custody of Hire payments or tips; no fabricated completion/ratings/evidence; Live Sponsorship ≠ Creator Hire rule inheritance; no "paid" status for tips; no JSON fallback for new Hire/Work Order code.

---

## 1. Execution order

### Phase A — Supabase foundation

| # | Task | Authored artifact | Approval gate before next step |
|---|---|---|---|
| A1 | Canonical project binding | (owner action) | **Owner binds `yhjbhovxzjpfsdktqenb` (canonical NX per `CLAUDE.md` § 8.a, sealed 2026-12-26) + commits `.env.production` secrets out of band.** The ref `ijvqdvsvwtwxzcqmoqit` is nexapp's production project and is BLOCKED for NX. |
| A2 | Products column additions (`product_kind`, variant `description`/`turnaround`, soft-delete alignment) | `migrations/0014_product_kind_and_message_discriminator.sql` | — |
| A3 | Message discriminator + reactions normalisation | same as A2 | — |
| A4 | HireEnquiry table | `migrations/0015_hire_enquiries.sql` | — |
| A5 | HireEnquiry RPC | `migrations/0016_rpc_create_hire_enquiry.sql` | — |
| A6 | Chat transactional RPCs | `migrations/0017_chat_transactional.sql` | — |
| A7 | Claim identity fields | `migrations/0018_claim_identity.sql` | — |
| A8 | QuoteRequest table + RPC | `migrations/0019_quote_requests.sql` | — |
| A9 | Export script | `scripts/export-store-to-sql.ts` | **Owner reviews export output file before any INSERT runs** |
| A10 | Data reconciliation (dangling QuoteRequest.messageId) | (script run output) | **Owner sign-off on cleanup policy** |
| A11 | Apply A2–A8 against bound project | (owner command) | **Owner applies** |

### Phase B — Creator Hire wiring

| # | Task | Authored artifact | Approval gate before next step |
|---|---|---|---|
| B1 | TypeScript types for HireEnquiry | `src/lib/hire/types.ts` | — |
| B2 | Hire store module (Postgres-only; no JSON fallback) | `src/lib/hire/store.ts` | — |
| B3 | `POST /api/hire/enquiries` route | `src/app/api/hire/enquiries/route.ts` | — |
| B4 | Product schema extension (`productKind`, variant `turnaround`/`description`) | `src/lib/types.ts` (append) | — |
| B5 | Claim extension (email capture + `email_hash` + `email_verified_at`) | `src/app/api/claim/route.ts` (edit) + schema in A7 | — |
| B6 | OTP delivery provider | (owner decision + integration) | **S-15 OTP provider** |
| B7 | FeedPostView.creator `hasPublishedServiceProducts` + UI | `src/lib/live/types.ts` + PostCard slot | — |
| B8 | Chat opener message rendering (kind=`hire_enquiry_opener`) | `src/components/InboxClient.tsx` + message renderer | — |
| B9 | Hire flow E2E | `e2e/hire-enquiry-flow.spec.ts` | — |

### Phase C — Work Order foundation

| # | Task | Authored artifact | Approval gate before next step |
|---|---|---|---|
| C1 | Work Order 10-table schema | `migrations/0020_work_orders.sql` | — |
| C2 | Work Order 11 RPCs | `migrations/0021_rpc_work_orders.sql` | — |
| C3 | RLS policies for all new Hire + Work Order tables | `migrations/0022_rls_hire_and_work_orders.sql` | — |
| C4 | Storage policies for evidence bucket | `migrations/0023_work_order_evidence_storage.sql` | — |
| C5 | Apply C1–C4 against bound project | (owner command) | **Owner applies** |
| C6 | Create bucket `work-order-evidence` | (owner action in Supabase) | **Owner creates private bucket** |
| C7 | TypeScript types for Work Order entities | `src/lib/work-orders/types.ts` | — |
| C8 | Work Order store module | `src/lib/work-orders/store.ts` | — |
| C9 | Evidence upload presign handler | `src/app/api/work-orders/[id]/updates/[uid]/evidence/presign/route.ts` | — |
| C10 | Work Order 13 API handlers | `src/app/api/work-orders/**` | — |
| C11 | Work Order page UI | `src/app/work-orders/[id]/page.tsx` + components | — |
| C12 | "My Hires" customer surface | `src/app/my-hires/page.tsx` | — |
| C13 | Chat banner for active Work Order | `src/components/InboxClient.tsx` edit | — |
| C14 | Notification integration (S-WO-2 decision pending) | `src/lib/work-orders/notifications.ts` | — |
| C15 | Overdue sweep (pg_cron OR on-demand per S-WO-3) | job + RPC call site | — |
| C16 | Evidence orphan sweep | job | — |

### Phase D — Verification

| # | Task | Authored artifact |
|---|---|---|
| D1 | Vitest unit tests for store modules | `src/lib/hire/*.test.ts`, `src/lib/work-orders/*.test.ts` |
| D2 | Postgres integration tests (disposable DB) | `tests/integration/postgres/*.test.ts` |
| D3 | Playwright E2E across the full journey | `e2e/work-order-full-journey.spec.ts` |
| D4 | Typecheck `pnpm tsc --noEmit` | — |
| D5 | Lint | — |
| D6 | Regression: ordinary Chat + QuoteRequest + Shop | existing + new E2E |

---

## 2. Data preservation strategy

The export script (`scripts/export-store-to-sql.ts`) reads `data/store.json` and emits SQL that inserts into the new Postgres tables **in dependency order** using `ON CONFLICT DO NOTHING`. Validation rules:

- Every FK target must exist before the referencing row is emitted.
- Any orphaned `QuoteRequest.messageId` is flagged and NOT auto-emitted; owner reviews the report before any cleanup is applied.
- Script never writes to Supabase directly. It writes a reviewable SQL file at `migrations/exports/<ISO-timestamp>-store-export.sql`.
- Script is idempotent: re-running produces the same output for the same input.
- Script preserves original timestamps.

**Approval gate:** owner reviews the exported SQL file. Only then may the file be executed against the bound project.

---

## 3. Transaction design (honest atomicity map)

- **`create_hire_enquiry()`**: inserts hire_enquiries + upserts conversations + inserts messages (opener) in ONE Postgres transaction. Idempotent on `(customer_user_id, client_request_id)`.
- **`insert_message()`** (new chat RPC): inserts messages + updates conversations.last_message_at in ONE transaction.
- **`find_or_create_conversation()`**: idempotent find-or-create; serialised with advisory lock.
- **`activate_work_order()`**: inserts work_orders + 3 timeline events + messages opener in ONE transaction.
- **`create_work_order_update()`**: inserts work_order_updates + N work_order_evidence rows + timeline event in ONE transaction. Files are pre-uploaded to Storage (external commit; mitigated by orphan sweep).
- **`submit_final_work()`**: inserts submissions row (server-computed `server_on_time_flag`) + evidence rows + updates work_orders.status + timeline event in ONE transaction.
- **`accept_submission()`**: updates submission + updates work_orders.status + inserts outcomes row + inserts 2 timeline events in ONE transaction.

Everything that needs multiple writes gets a `security definer` RPC. Direct INSERT/UPDATE/DELETE by users is blocked by RLS.

---

## 4. Rollback plan

Per migration:
1. **Reversible column adds** (`alter table add column`): drop the column.
2. **New tables**: `drop table if exists ... cascade` in reverse FK order.
3. **New functions**: `drop function if exists ...`.
4. **RLS policies**: `drop policy`.
5. **Buckets**: NEVER drop automatically. Owner-only action.

Rollback files are not bundled with each migration. A rollback must be authored and reviewed against the then-current state before any apply.

---

## 5. Production impact

**Before owner applies migrations:**
- Zero impact. Migration files are inert text.

**After owner applies migrations A2–A8:**
- New columns added with defaults; existing rows unchanged.
- New tables empty.
- New RPCs available; no caller uses them until API routes deploy.

**After owner deploys Hire API routes (B3+):**
- Creator Hire available on the product.
- Existing Shop/Chat/QuoteRequest surfaces must continue to work — verified by regression tests D6.

**After owner applies migrations C1–C4 + creates bucket C6 + deploys Work Order routes:**
- Work Order surface available.
- Existing surfaces unchanged.

---

## 6. BUILT / WIRED / VERIFIED / REMAINING / BLOCKED (as of this turn)

See the companion report in chat after this file is authored.
