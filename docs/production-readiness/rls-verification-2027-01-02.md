# NX RLS verification — sandbox, 2027-01-02

**Mode:** sandbox-only (`postgresql://postgres:postgres@127.0.0.1:54322/postgres`). Never touches canonical prod `yhjbhovxzjpfsdktqenb`.

**No service_role used for any probe in this harness.** Every probe that tests RLS executes under role `authenticated` with `request.jwt.claims` and `nex.user_id` set to the simulated user. The one exception is the seed phase, which runs as `postgres` with `row_security = off` (to populate fixtures without tripping the policies we are about to test) and then cleans those rows out at the end of the run.

## Summary

| Layer | What it tests | Pass / Total |
|---|---|---|
| L1 | Privilege gate: `anon` and `authenticated` roles have NO grants on any NX table | 50 / 50 |
| L2 | RLS policies filter correctly when roles are temporarily granted access (inside a rolled-back tx) | 15 / 15 |
| L3 | `is_hq_admin(uuid)` helper returns correct boolean for HQ grantee, non-HQ user, and NULL input | 3 / 3 |
| L4 | `current_nex_user_id()` resolves from `nex.user_id` session GUC and fails safe on NULL / invalid | 3 / 3 |
| **Total** | | **71 / 71** |

**Artefact:** `docs/artefacts/production-readiness/rls-harness.json`
**Harness:** `scripts/production-readiness/rls-harness.mjs`

## Layer 1 — Privilege gate

For every NX table in the sandbox, both `anon` and `authenticated` roles receive `ERROR: permission denied for table X` on a bare `SELECT`. Tables exercised:

```
users, sessions, conversations, messages, products,
vault_items, vault_quotas, vault_auth,
subscriptions, purchases, entitlements, entitlement_grants,
hire_enquiries, work_orders, work_order_updates, work_order_evidence,
quote_requests, link_pages, link_page_entries,
hq_role_grants, hq_operations, hq_audit_events, hq_bootstrap_state, hq_elevations,
nex_registrations
```

This confirms the lockdown established by `migrations/0044_privilege_hardening.sql` is in effect in the sandbox: a direct Postgres client connecting as `anon` or `authenticated` is denied at the privilege layer BEFORE any RLS policy runs.

**Implication for prod apply:** when migrations 0001–0060 land in prod, this hardening will apply to prod too. If the server layer ever switches from `service_role` to a user-JWT model, RLS becomes the live auth layer (Layer 2 evidence).

## Layer 2 — RLS policy correctness

Because `authenticated` has no grants, the realistic threat (direct client connection) is caught at Layer 1 and RLS never runs. To verify the RLS policies themselves would filter correctly IF grants were ever restored, each probe wraps its work in a transaction:

```
begin;
grant select, insert, update, delete on <table> to authenticated;
set local role authenticated;
set local "request.jwt.claims" = '{"sub":"<uid>","role":"authenticated"}';
set local "nex.user_id" = '<uid>';
<probe>
rollback;   -- grant reverts; no permanent change
```

### Probes (all PASS)

| # | Probe | Expected | Observed |
|---|---|---|---|
| L2-1 | User B reads A's `users` row | 0 rows (auth.uid() mismatch) | 0 rows |
| L2-2 | User B reads own `users` row | 1 row | 1 row |
| L2-3 | User B (visitor) reads shared conversation | 1 row | 1 row |
| L2-4 | User B reads A-only conversation | 0 rows | 0 rows |
| L2-5 | User B reads messages in A-only conversation | 0 rows | 0 rows |
| L2-6 | User B inserts message spoofing A as sender | RLS violation | RLS violation |
| L2-7 | User B reads A's published product | 1 row | 1 row |
| L2-8 | User B reads A's unpublished product | 0 rows | 0 rows |
| L2-9 | User B inserts product into A's shop | RLS violation | RLS violation |
| L2-10 | User B updates A's product | 0 rows affected | 0 rows affected |
| L2-11 | User B deletes A's product | 0 rows affected | 0 rows affected |
| L2-12 | User B reads A's vault item | 0 rows | 0 rows |
| L2-13 | User B inserts vault item spoofing A as owner | RLS violation | RLS violation |
| L2-14 | User A reads own vault item | ≥1 row | 1 row |
| L2-15 | Unauthenticated (no claims, no `nex.user_id`) reads `vault_items` | 0 rows | 0 rows |

## Layer 3 — `is_hq_admin(uuid)` helper

The helper resolves via `hq_role_grants` joined to `users.nex_id`. Probe seeds a `hq_role_grants` row for user HQ with `role='admin', grant_mechanism='bootstrap'`.

| # | Probe | Expected | Observed |
|---|---|---|---|
| L3-1 | `is_hq_admin(UID_HQ)` for seeded HQ grantee | `t` | `t` |
| L3-2 | `is_hq_admin(UID_A)` for non-HQ user | `f` | `f` |
| L3-3 | `is_hq_admin(NULL)` | `f` | `f` (null-safe via `exists` subquery) |

## Layer 4 — `current_nex_user_id()` plumbing

| # | Probe | Expected | Observed |
|---|---|---|---|
| L4-1 | `nex.user_id` set to valid uuid | returns that uuid | returns uuid |
| L4-2 | `nex.user_id` unset | returns NULL | returns NULL |
| L4-3 | `nex.user_id` set to non-uuid text | returns NULL (exception swallowed) | returns NULL |

Matches `migrations/0022_rls_hire_and_work_orders.sql:27` — function catches uuid-cast errors and returns NULL, which policies treat as "no identity" and deny.

## Findings vs production posture

1. **Sandbox lockdown matches the documented NX threat model.** The primary access control is *grants* (no client role can touch NX tables). RLS is pure defense-in-depth layered under that.
2. **`current_nex_user_id()` plumbing is correct** — the session-GUC mechanism NX uses to carry identity into Postgres resolves as designed in the sandbox.
3. **HQ admin check is correct** — joins through `users.nex_id` as the RPCs expect.
4. **Production has NOT had this lockdown applied yet.** The prod probe shows service_role is revoked on 12 tables, but migration `0044_privilege_hardening.sql` itself has not been applied. Applying 0044 on prod will extend the same lockdown to every NX table created by 0001–0060.
5. **Known gap (from grant manifest):** 11 NX tables in the sandbox have RLS *disabled* entirely (NEX Social family + `payment_accounts` + `nex_migration_log` + `message_reactions` + `product_variants` + `email_otp_challenges`). This probe series did not seed rows in those tables; their lockdown depends entirely on Layer 1 (no grants), which they do share. That is safe today, but if grants were ever widened without enabling RLS first, the NEX Social family would leak. Flagged as **D-RLS-1** for remediation.

## Sealed stops

- Production apply remains owner-authorised only; this verification does not change that.
- No rows were modified in prod by this work.
- No grant was made permanent in sandbox — every `grant` statement was inside a `rollback`-terminated transaction.
