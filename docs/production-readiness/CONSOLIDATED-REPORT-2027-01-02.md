# NX PRODUCTION-READINESS VERIFICATION — 2027-01-02

**Mode:** autonomous read-only introspection of prod; sandbox operations; no production write; no deploy; no commit.
**Scope:** NX application at `D:\nx`. Not nexapp. Not any other project.
**Canonical prod Supabase project ref:** `yhjbhovxzjpfsdktqenb` (sealed owner decision 2026-12-26).
**Standing directive:** autonomous engineering on NX; stop gates = production migration apply, deploy, commit, money, unreversed sealed commercial decisions.

---

## PHASE 1 STATUS STAMP — 2027-01-02

**Phase 1 authorised scope: COMPLETE.** Details + evidence: `PHASE-1-REPORT-2027-01-02.md` § "Owner acceptance".

**Defect register effect:** only the items noted in PHASE-1-REPORT § "Production-readiness verdict" have moved (partial close on rollback coverage + close on D-ENV-1). All other defects in this consolidated report remain OPEN. No R-item or X-blocker has been closed or downgraded by Phase 1 acceptance.

**Overall verdict unchanged by Phase 1 acceptance.**

---

## VERDICT

**NOT READY** for production migration apply.

This verdict is driven by two findings, either of which alone would block a clean prod apply, and several defects that the owner should resolve before the next readiness review:

1. **D-PR-SCHEMA-1 (schema diff)** — Production is not empty; it holds 12 legacy tables from migrations 0001 / 0003 / 0004 / 0005. Migration 0003 contains `DROP TABLE IF EXISTS subscriptions CASCADE`, and the canonical prod already has a `subscriptions` table (row count unknown; service_role is revoked so HEAD probe returns `42501`). A forward apply of 0001–0060 is therefore a conflict-resolution scenario, NOT a clean apply.
2. **D-APP-2 (app integration)** — The NX application's primary runtime persistence is still `src/lib/data/store.ts` (JSON file). Supabase is consumed by 26 route handlers (HQ / Vault / billing / entitlements / error logger); the remaining surface writes to JSON. Applying migrations 0001–0060 to prod without first wiring the app onto Supabase would create a schema with no live writers for the majority of tables.

None of the other findings (D-PR-2..D-PR-7 below) are alone sufficient to block a prod apply; each is an owner decision or a focused remediation.

---

## BUILT this session

| # | Artefact | Location |
|---|---|---|
| 1 | Production-readiness baseline | `docs/production-readiness/baseline-2027-01-02.md` |
| 2 | Per-migration schema diff (0001–0060) | `docs/production-readiness/schema-diff-2027-01-02.md` |
| 3 | SECURITY DEFINER RPC security review | `docs/production-readiness/rpc-security-review-2027-01-02.md` |
| 4 | Grant manifest | `docs/grant-manifest.md` |
| 5 | Sandbox RLS verification report | `docs/production-readiness/rls-verification-2027-01-02.md` |
| 6 | Sandbox rollback verification report | `docs/production-readiness/rollback-verification-2027-01-02.md` |
| 7 | App integration report (this session's §8) | `docs/production-readiness/app-integration-2027-01-02.md` |
| 8 | Consolidated report (this file) | `docs/production-readiness/CONSOLIDATED-REPORT-2027-01-02.md` |
| 9 | Prod introspection artefacts | `docs/artefacts/production-readiness/{prod-openapi.json, sandbox-openapi.json, openapi-diff.json, prod-probe.json}` |
| 10 | Sandbox harness artefacts | `docs/artefacts/production-readiness/{rls-harness.json, rollback-test-0061.json}` |
| 11 | Scripts | `scripts/production-readiness/{prod-probe.mjs, parse-openapi-diff.mjs, rls-harness.mjs, rollback-test.mjs}` |

## VERIFIED this session

| # | Claim | Evidence |
|---|---|---|
| V-1 | Sandbox schema is internally consistent | 56 forward migrations apply clean on a fresh sandbox (prior proof-of-operation 2027-01-02) |
| V-2 | Sandbox DB-layer accepts expected CRUD | 6/6 + 4/4 smoke pass via `sandbox-smoke-local.mjs` (prior) |
| V-3 | Sandbox has `anon` + `authenticated` roles with NO grants on any NX table | 50/50 privilege-gate probes (`rls-harness.mjs`) |
| V-4 | Sandbox RLS policies filter correctly when grants are temporarily restored | 15/15 policy probes |
| V-5 | `current_nex_user_id()` resolves from session GUC and fails safe on NULL/invalid | 3/3 probes |
| V-6 | `is_hq_admin(uuid)` correctly identifies HQ grantee vs non-HQ vs NULL | 3/3 probes |
| V-7 | 0061 apply/rollback/reapply is schema-idempotent and round-trip clean | `rollback-test-0061.json`: fpCountBefore==fpCountAfter==1398 |
| V-8 | 5/5 SECURITY DEFINER RPCs patched by 0060 have correct widened `search_path` | RPC security review, cross-checked in `pg_proc.proconfig` |
| V-9 | Zero RISK-HIGH SECURITY DEFINER RPCs in sandbox; 2 RISK-MEDIUM (`derive_entitlement_for_owner`, `mark_overdue_work_orders`) | RPC security review |
| V-10 | 20/56 migrations have paired rollback files; 36 do not | Filesystem audit |
| V-11 | Production has 12 PostgREST-exposed tables, 1 RPC (`derive_entitlement_for_owner`), 3 storage buckets, and service_role revoked on every exposed table (42501) | `prod-probe.json` |

## FIXED this session

Nothing in NX source code, per the read-only nature of this workstream. All findings are reported as defects against the current codebase / schema / grant posture.

## REMAINING — defects raised this session

| ID | Severity | Summary | Where | Remediation owner |
|---|---|---|---|---|
| D-PR-SCHEMA-1 | BLOCKER | 0003 `DROP TABLE subscriptions CASCADE` would destroy prod `subscriptions` rows | `migrations/0003_vault.sql:98` | Owner |
| D-PR-SCHEMA-2 | HIGH | 0003 re-creates policies unqualified (`create policy` without `drop policy if exists`) — re-apply against prod would raise `42710 duplicate policy` | `migrations/0003_vault.sql:165-196, 208` | Owner |
| D-PR-SCHEMA-3 | HIGH | 0001 creates `subscriptions` with the legacy shape (user_id uuid PK + plan_id enum); prod already has 0003-shape; `if not exists` makes this a silent no-op + runtime landmine | `migrations/0001_init.sql:66` | Owner |
| D-PR-SCHEMA-4 | MEDIUM | 0056 references `public.businesses`, a table no migration in 0001–0060 creates | `migrations/0056_product_commercial_modes.sql` | Owner |
| D-PR-SCHEMA-5 | LOW | 0051 dynamic `ALTER TABLE messages DROP CONSTRAINT` via `format(...)` — the constraint name is resolved at runtime and was not determinable from source inspection alone | `migrations/0051_payment_cards.sql` | Owner |
| D-PR-RLS-1 | MEDIUM | 11 NX tables lack RLS entirely: NEX Social family + `payment_accounts` + `nex_migration_log` + `message_reactions` + `product_variants` + `email_otp_challenges` | Grant manifest D-GM-2 | Engineering |
| D-PR-RB-1 | HIGH | 36/56 migrations have no rollback file; includes all of 0001–0023 (foundational schema + core RLS) | See §4 report | Owner (decision), Engineering (implementation) |
| D-PR-RB-2 | LOW | Rollback files for 0024, 0031, 0032, 0034, 0040–0060 were NOT round-tripped in this session (only 0061 was) | See §4 report | Engineering |
| D-PR-GRANT-1 | HIGH | Sandbox grants do not match prod's service_role-revoked posture on the 12 legacy tables; reconciliation path undefined | Grant manifest D-GM-1 | Owner |
| D-PR-GRANT-2 | LOW | 4 storage buckets in sandbox have no MIME type allowlist and no size limit | Grant manifest D-GM-4 | Engineering |
| D-PR-GRANT-3 | LOW | `is_hq_admin(uuid)` retains PUBLIC EXECUTE — allows anon to probe HQ membership of an arbitrary uuid | Grant manifest D-GM-5 | Engineering |
| D-PR-RPC-1 | MEDIUM | `derive_entitlement_for_owner(p_owner text)` trusts the p_owner string; NX server layer is the only authz gate. This is the one RPC live in prod today. | RPC review | Owner review + Engineering |
| D-PR-RPC-2 | LOW | `mark_overdue_work_orders(p_now timestamptz)` has no caller-identity check and does not clamp `p_now` — safe only if invoked from a server-side scheduler | RPC review | Engineering |
| D-APP-1 | BLOCKER FOR §8 | `src/lib/supabase/env.ts:48` rejects any non-`https://<ref>.supabase.co` URL. The app cannot be pointed at the local Docker sandbox without a code change. | App integration report | Owner |
| D-APP-2 | BLOCKER (overall) | `src/lib/data/store.ts` is JSON-file persistence; majority of NX app does not write to Supabase at runtime. Migrations represent a planned-but-unadopted persistence layer. | App integration report | Owner |

## BLOCKED — outside this workstream's authority

| # | Item | Why |
|---|---|---|
| B-1 | Apply migrations 0001–0060 to canonical prod | Explicit owner authorisation required per sealed stops |
| B-2 | Remove service_role revocation on the 12 legacy prod tables | Production grant change; owner-sealed posture |
| B-3 | Deploy NX app | Sealed stop |
| B-4 | Commit changes in `D:\nx` | Sealed stop |
| B-5 | Modify `src/lib/supabase/env.ts` to permit loopback URLs | Owner decision per D-APP-1 remediation options |
| B-6 | Swap `src/lib/data/store.ts` to Supabase-backed implementation | Multi-month workstream; requires D-APP-1 resolved first |
| B-7 | Author rollback files for the 36 forward migrations that lack them | Owner decision per D-PR-RB-1 |
| B-8 | Stand up a cloud Supabase test project separate from canonical prod | Sealed canonical-ref rule 2026-12-26 |

## RECOMMENDED OWNER DECISIONS

These are the decisions the owner must make before a next readiness review can move to **CONDITIONALLY READY** or **READY FOR OWNER REVIEW**. They are presented as options, not recommendations.

### Decision 1 — Reconcile prod state vs sandbox schema (D-PR-SCHEMA-1/2/3/4)

The current prod state is not "empty": it holds 12 legacy tables including `subscriptions`, `customers`, `vault_items`, `vault_quotas`, `vault_auth`, `purchases`, `entitlements`, `entitlement_grants`, `billing_events`, `policy_acceptances`, `door_knocker_campaigns`, `door_knocker_deliveries`, with service_role revoked on all of them. Applying 0001–0060 is a conflict-resolution scenario.

Options:
- **A.** Point-in-time restore prod to empty, then forward-apply 0001–0060. Loses whatever legacy data exists; requires paid backup plan. The one existing RPC (`derive_entitlement_for_owner`) is re-created by migration.
- **B.** Author a pre-apply reconciliation migration 0000 that (i) snapshots the legacy 12 tables to `legacy.*`, (ii) drops them in a single transaction after confirming row counts are tolerable, (iii) restores service_role grants (reversing the current revoke), then (iv) apply 0001–0060 forward.
- **C.** Stand up a fresh Supabase project and promote it to canonical. Deprecates `yhjbhovxzjpfsdktqenb`. Conflicts with the sealed-2026-12-26 canonical-ref rule.

### Decision 2 — Resolve app ↔ DB adoption gap (D-APP-2)

Migrations validated in the sandbox describe a DB the app does not currently write to.

Options:
- **A.** Swap `src/lib/data/store.ts` to Supabase before launch. Large workstream.
- **B.** Launch with JSON-file persistence; leave migrations 0001–0060 unapplied to prod; revisit Supabase migration post-launch.
- **C.** Hybrid: keep the current split (HQ/Vault/billing on Supabase, rest on JSON) as the sealed launch posture. Cement it in documentation so later sessions stop treating Supabase as the persistence target.

### Decision 3 — Rollback coverage (D-PR-RB-1)

36 migrations have no rollback; the foundational 0001–0023 is the entire exposed surface.

Options:
- **A.** Author rollback files for 0001, 0003, 0006, 0022 at minimum before any prod apply. These are the highest-blast-radius migrations.
- **B.** Rely entirely on Supabase PITR / point-in-time restore for anything in 0001–0033. Requires paid backup plan + response plan.
- **C.** Accept the gap; document "0001–0023 is effectively one-way" and proceed.

### Decision 4 — Sandbox escape hatch for app (D-APP-1)

The app cannot talk to the local Docker sandbox in its current form.

Options:
- **A.** Add `NEX_SUPABASE_ALLOW_LOOPBACK=1` gated on `NODE_ENV !== 'production'`. Scope: a ~5-line change in `env.ts`. Unlocks app-layer integration tests against the sandbox.
- **B.** Stand up a cloud Supabase test project (conflicts with canonical-ref rule).
- **C.** Never integration-test app→DB until prod. Relies on sandbox DB-layer + unit tests as the only proof.

### Decision 5 — Grant posture reconciliation (D-PR-GRANT-1)

Prod has revoked service_role on the 12 legacy tables. Sandbox does not. Migration `0045_grant_fix.sql` reinstates service_role grants. Applying 0045 to prod undoes the current revoke.

Options:
- **A.** Apply 0045 (matches sandbox); service_role regains table access. Simplifies operational model.
- **B.** Skip 0045; author a replacement 0045a that only grants on the NX-new tables, leaving the 12 legacy tables with service_role revoked.
- **C.** Defer decision until D-APP-2 is resolved — if the app is never going to hit those tables, the revoke can stay.

## WHAT THIS SESSION DID NOT DO

- Did NOT apply any migration to prod.
- Did NOT modify any prod row, schema, grant, or policy.
- Did NOT deploy NX.
- Did NOT commit or push any change in `D:\nx`.
- Did NOT enable any paid service, R2, Stripe live mode, Midtrans.
- Did NOT run the NX Next.js dev server against the sandbox (blocked by D-APP-1).
- Did NOT exercise rollback files 0024, 0031, 0032, 0034, 0040–0060 end-to-end (only 0061 was round-tripped).
- Did NOT test app-layer HQ customer / Vault PIN / billing / entitlement flows against a reachable DB.
- Did NOT verify the pre-existing 16 TypeScript errors in test fixtures (they are prior, out of scope).

## SEALED STOPS PRESERVED

- Production migration apply: REQUIRES owner authorisation
- Production schema / record / grant / policy / function change: REQUIRES owner authorisation
- Deploy, commit, push, enable paid services, change prod storage: REQUIRES owner authorisation

Production release remains a separate owner decision and requires the owner's explicit approval per the directive that opened this session.

---

*End of report. Next step is owner review of the four to five recommended decisions above, then a follow-on workstream that can either (a) close the blocker defects, or (b) document the accepted-risk posture for launch.*
