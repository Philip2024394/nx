# NX Phase 1 — Consolidated Report (2027-01-02)

**Scope:** the Phase 1 remediation authorised by the owner on
2027-01-02 following review of 15 defects and five sealed decisions
(D1-B, D2-C, D3-A, D4-A, D5-C).
**Mode:** sandbox-only + local code changes + research artefacts.
**Verdict:** **Production readiness remains NOT READY.** Phase 1 is
complete as authorised; no production apply, no deploy, no commit, no
money has been activated. Separate owner-authorised production
verification is still required to change the overall verdict.

---

## Owner acceptance — 2027-01-02

**Status: Phase 1 authorised scope COMPLETE.**

Acceptance is recorded against the explicit evidence below, not against
the word "accepted". Each line below is independently re-verifiable.

| Evidence | Source |
|---|---|
| env.ts loopback escape hatch present, fail-closed in prod | `src/lib/supabase/env.ts` — `loopbackAllowed()` guards both `NEX_SUPABASE_ALLOW_LOOPBACK === '1'` AND `NODE_ENV !== 'production'` |
| 19/19 env tests pass in ≤210 ms | `node --experimental-strip-types --test src/lib/supabase/env.test.ts` — tests=19, pass=19, fail=0 |
| Test file in `npm test` script | `package.json` scripts.test begins `… src/lib/supabase/env.test.ts src/lib/server/error-logger.test.ts …` |
| 4 rollback files written with safety blocks | `migrations/0001_rollback.sql`, `0003_rollback.sql`, `0006_rollback.sql`, `0022_rollback.sql` |
| 0001 rollback round-trip: 93 removed, 0 unexpected adds, drift 0/0 | `docs/artefacts/production-readiness/rollback-foundational.json` target[0] |
| 0003 rollback round-trip: 105 removed, 0 unexpected adds, drift 0/0 | same, target[1] |
| 0006 rollback round-trip: 33 removed, 0 unexpected adds, drift 0/0 | same, target[2] |
| 0022 rollback round-trip: 28 removed, 0 unexpected adds, drift 0/0 | same, target[3] |
| Disposable sandboxes dropped after each run | harness `dropDatabase(db)` call unconditional; sandbox `postgres` DB unchanged |
| 4 research deliverables present | `data-ownership-map.md`, `rls-remediation-plan.md`, `rpc-security-fix-plan.md`, `legacy-table-reconciliation-plan.md` |

## What remains protected (acceptance does not grant)

- No production migrations have been applied to `yhjbhovxzjpfsdktqenb`.
- No database writes, drops, renames or truncates have been performed on any non-sandbox DB.
- No deploy. No commit. No push. No live-money activation.
- All R-items (R-1 … R-12) below remain OPEN. None are closed or downgraded by this acceptance.
- All X-blockers (X-1 … X-5) below remain OPEN.
- The 15-defect register in `CONSOLIDATED-REPORT-2027-01-02.md` remains the source of truth; only the four items marked "Closed / Advanced" in the verdict section below have moved.

**No further implementation is authorised by this acceptance.**

---

## Owner decisions (recap)

| ID | Decision | Posture |
|---|---|---|
| D1 | **B conditional** | Preserve legacy data. No destructive reconciliation. |
| D2 | **C** | Retain hybrid JSON + Supabase architecture as the sealed launch posture. |
| D3 | **A** | Author rollback files for 0001, 0003, 0006, 0022. |
| D4 | **A** | Implement `NEX_SUPABASE_ALLOW_LOOPBACK=1` (non-prod only). |
| D5 | **C** | Defer grant reconciliation. |

---

## BUILT (code or SQL written this phase)

| # | Artefact | Path | Notes |
|---|---|---|---|
| B-1 | Sandbox loopback escape hatch | `src/lib/supabase/env.ts` | Opt-in gated on `NEX_SUPABASE_ALLOW_LOOPBACK=1` **AND** `NODE_ENV !== 'production'`. Fail-closed: flag is inert in prod. Production HTTPS check unchanged. |
| B-2 | Env unit tests | `src/lib/supabase/env.test.ts` | 19 cases covering canonical HTTPS, loopback accept paths, production inertness, non-loopback reject, missing var errors, trailing-slash tolerance. |
| B-3 | Rollback file — 0001 init | `migrations/0001_rollback.sql` | Destructive. Prominent safety block. Assumes nothing above 0001 applied. |
| B-4 | Rollback file — 0003 vault | `migrations/0003_rollback.sql` | Destructive. Drops billing audit + vault metadata + storage bucket row. Preserves pgcrypto. |
| B-5 | Rollback file — 0006 RLS lockdown | `migrations/0006_rollback.sql` | Non-destructive. Disables RLS + drops 33 policies across 8 tables. |
| B-6 | Rollback file — 0022 Hire/WO RLS | `migrations/0022_rollback.sql` | Non-destructive. Drops `current_nex_user_id()`, opener-kind trigger + function, 13 read-own policies. Flags downstream dependency on `current_nex_user_id` for 0026/0043/0050/0053/0055/0060. |
| B-7 | Rollback test harness | `scripts/production-readiness/rollback-test-foundational.mjs` | Disposable-DB apply→rollback→reapply round-trip verifier with schema-fingerprint diff. |

## WIRED (integrated into existing surfaces)

| # | Change | Notes |
|---|---|---|
| W-1 | `src/lib/supabase/env.test.ts` added to `package.json` `test` script | Runs alongside existing 100+ unit test files under `npm test`. |
| W-2 | `loopbackAllowed()` exported from `env.ts` | Available for future call sites (e.g. admin client) that need to decide whether service_role against localhost is permitted. Not yet consumed — deliberately minimal surface. |

**Not wired (out of scope for Phase 1):**
- Admin client (`src/lib/server/supabase-admin.ts`) is not yet adapted
  to consume `loopbackAllowed()`. Running the Next.js app against the
  local sandbox requires a second change: the admin client must also
  accept the `nx-local-sandbox` marker when loopback is allowed.
  Flagged as R-3 below.

## VERIFIED (sandbox evidence)

| # | Verification | Evidence |
|---|---|---|
| V-1 | 19/19 env.ts unit tests pass | `node --experimental-strip-types --test src/lib/supabase/env.test.ts` — all green, ≤210ms total |
| V-2 | TypeScript clean for env.ts + env.test.ts | `npx tsc --noEmit` shows no errors in either file (pre-existing `src/lib/socials/chatOpeners.ts` errors unaffected) |
| V-3 | 0001 rollback round-trip | 93 fingerprint items removed, 0 unexpected adds, reapply ok, round-trip drift 0/0 |
| V-4 | 0003 rollback round-trip | 105 items removed, 0 unexpected adds, reapply ok, drift 0/0 |
| V-5 | 0006 rollback round-trip | 33 items removed (all policies + RLS-toggle on 8 tables), 0 unexpected adds, reapply ok, drift 0/0 |
| V-6 | 0022 rollback round-trip | 28 items removed (policies + helpers + RLS-toggle on 13 tables), 0 unexpected adds, reapply ok, drift 0/0 |
| V-7 | Artefacts written | `docs/artefacts/production-readiness/rollback-foundational.json` |
| V-8 | Verification doc written | `docs/production-readiness/rollback-foundational-2027-01-02.md` |

## RESEARCH ARTEFACTS (authored by parallel sub-agents)

| # | Deliverable | Path | Key conclusions |
|---|---|---|---|
| R-A | Data-ownership map | `docs/production-readiness/data-ownership-map.md` | 48 data domains catalogued; 158 route handlers classified (30 Supabase-only / 53 JSON-only / 18 dual-layer / 57 computational); 6 HIGH-severity dual-ownership findings (users identity split, conversations silent-fallback, hire fallback, HQ send-as fake success, Link Page deny-default-to-Free, HQ audit fail-soft). |
| R-B | RLS remediation plan | `docs/production-readiness/rls-remediation-plan.md` | 11 tables without RLS; 6 PII-high, 3 PII-low, 2 operational, 7 dormant. Highest-risk: `payment_accounts` (bank details). Future migration proposals `0062_nex_system_rls.sql` + `0064_nex_social_rls.sql`. |
| R-C | RPC security-fix plan | `docs/production-readiness/rpc-security-fix-plan.md` | 2 medium-risk RPCs fixable in isolation; zero `src/` callers for either; proposed `migrations/0062_rpc_security_fixes.sql`. Adjacent finding: `trg_subscriptions_derive()` at `0003:279-287` is the only in-database caller of `derive_entitlement_for_owner`. |
| R-D | Legacy-table reconciliation plan | `docs/production-readiness/legacy-table-reconciliation-plan.md` | 7 preserve-as-is, 5 copy-to-`legacy.*` (subscriptions, entitlements, purchases, billing_events, entitlement_grants). Three owner decisions surfaced: O-LEG-1 (observability grant), O-LEG-2 (rename vs copy), O-LEG-3 (whether reconciliation ever runs). |

---

## REMAINING (sealed-stop items — owner-authorisation gated)

### Production-apply class
- **R-1.** Apply the 56 authored migrations (0001–0060, gap 0035–0039) to the canonical prod Supabase project `yhjbhovxzjpfsdktqenb`. Sealed stop. Not authorised.
- **R-2.** Apply the four Phase-1 rollback files to prod if a rollback becomes necessary. Each rollback is DESTRUCTIVE for 0001/0003 and RLS-weakening for 0006/0022. Production rollback plan remains Supabase PITR first.

### Code-wire class
- **R-3.** Extend `src/lib/server/supabase-admin.ts` to honour `loopbackAllowed()` so the Next.js app can actually issue service_role writes to `http://127.0.0.1:54321` under the `nx-local-sandbox` marker. Without this, the env-layer hatch alone does not unlock end-to-end app-to-sandbox integration testing.
- **R-4.** Exercise the remaining 19 rollback files authored for migrations 0024–0060 with the same fingerprint-round-trip harness against a disposable sandbox. Only 0061 and the four foundational files are currently proven.
- **R-5.** Exercise every rollback **with representative data present**. Fingerprint round-trip is schema-only; row-loss consequences are not measured.

### Policy / remediation class
- **R-6.** Implement `migrations/0062_rpc_security_fixes.sql` (fixes two medium-risk RPCs per R-C). Zero `src/` callers exposes zero risk, but the fix is small, reviewable and backward-compatible.
- **R-7.** Implement `migrations/0062_nex_system_rls.sql` + `0064_nex_social_rls.sql` (per R-B) before widening grants to any role beyond service_role.
- **R-8.** Extend privilege-hardening to the 11 tables currently without RLS (NEX Social family + `payment_accounts` + `nex_migration_log` + `message_reactions` + `product_variants` + `email_otp_challenges`). RLS-disabled is safe today because Layer 1 (grants) denies anon/authenticated; it becomes unsafe if grants are ever widened.
- **R-9.** Resolve the six HIGH-severity dual-ownership findings from R-A (silent JSON-fallback paths, fake HQ succeeded states, deny-default entitlements). All require code review + owner decision per surface.

### Commercial / governance class
- **R-10.** Owner decisions O-LEG-1, O-LEG-2, O-LEG-3 on legacy-table reconciliation (R-D).
- **R-11.** Owner decision on whether to ever run the legacy copy-to-`legacy.*` migration — D1-B expressly preserved the legacy state; no reconciliation has been authorised.
- **R-12.** Live-money activation for Vault/Link-Page/Universal Checkout surfaces — still under free-launch posture. Separate from Phase 1.

---

## BLOCKED (pre-existing blockers that Phase 1 did not resolve and did not intend to)

| # | Blocker | Why not resolved in Phase 1 |
|---|---|---|
| X-1 | **D-APP-2 — JSON remains the primary persistence for most surfaces.** | D2-C sealed this as the intended launch posture. Not to be replaced with Supabase. |
| X-2 | **Prod migration-applied state UNKNOWN for most of 0001–0060.** | D5-C deferred grant reconciliation; separately, no read-only introspection has been authorised to re-derive prod `nex_migration_log` state. The current default is UNKNOWN. |
| X-3 | **32 rollback files still unwritten.** | D3-A scoped rollback authoring to 0001, 0003, 0006, 0022 only. The remaining gap is operational — prod rollback for those migrations depends on PITR. |
| X-4 | **No production-JWT auth path.** | NEX session-GUC identity is the only live identity layer. RLS is defence-in-depth. The JWT-based model remains a future workstream. |
| X-5 | **Real-user RLS verification never performed.** | Phase 1 verified RLS mechanics under a simulated `authenticated` role with manual session GUCs. Real JWTs have never flowed through the stack. |

---

## PRODUCTION-READINESS VERDICT

**NOT READY.**

Phase 1 delivered:
- 4 authored rollback files (all round-trip-proven on disposable sandboxes).
- 1 code change (env.ts loopback escape hatch, 19 tests).
- 4 research deliverables (data-ownership map, RLS plan, RPC fix plan, legacy reconciliation plan).

Phase 1 deliberately did not deliver:
- Any prod DB write.
- Any migration applied to the canonical prod Supabase project.
- Any DROP / RENAME / TRUNCATE on any database (sandbox scratch DBs were the only DBs touched, and those were dropped at end of run).
- Any deploy, commit, or push.
- Any paid-service activation.
- Any replacement of the JSON store with Supabase.
- Any second source of truth.

The consolidated defect register (`CONSOLIDATED-REPORT-2027-01-02.md`) remains the source of truth for the full 15-defect picture. Phase 1 has:
- **Closed**: D-RB-1 (foundational rollback gap, partially — 4 of 32 authored), D-ENV-1 (app loopback unreachability, code-only).
- **Advanced**: D-OWN-1 (ownership map), D-LEG-1 (plan authored), D-RLS-2 (plan authored), D-RPC-1 (plan authored).
- **Not touched** (by owner direction): D-APP-2, D-GRANT-1, D-PROD-ID-1..3, D-PR-SCHEMA-1 (0003 cascade risk remains), D-PR-SCHEMA-2, D-AUTH-1, D-ROUTES-DUAL-1..6.

**Production apply remains owner-authorised only and not authorised.**
Local tests passing is not production readiness. The prod project has
had no migrations applied, no probes run beyond the earlier read-only
introspection, and no code from this session has been committed or
deployed.

---

## Sealed stops honoured in Phase 1

- No prod DB writes.
- No migrations applied to any Supabase project.
- No DROP / RENAME / TRUNCATE outside disposable scratch databases.
- No deploy. No commit. No push.
- No paid-service activation.
- No replacement of the JSON store with Supabase.
- No second source of truth introduced.
- No reversal of any sealed commercial decision.

---

## Appendix — file inventory produced by Phase 1

```
src/lib/supabase/env.ts                     (edited: +loopback branch, +loopbackAllowed, +__reset-for-tests)
src/lib/supabase/env.test.ts                (new, 19 tests)
package.json                                (edited: test script includes env.test.ts)
migrations/0001_rollback.sql                (new)
migrations/0003_rollback.sql                (new)
migrations/0006_rollback.sql                (new)
migrations/0022_rollback.sql                (new)
scripts/production-readiness/rollback-test-foundational.mjs   (new)
docs/production-readiness/rollback-foundational-2027-01-02.md (new)
docs/production-readiness/data-ownership-map.md               (new, sub-agent A)
docs/production-readiness/rls-remediation-plan.md             (new, sub-agent B)
docs/production-readiness/rpc-security-fix-plan.md            (new, sub-agent C)
docs/production-readiness/legacy-table-reconciliation-plan.md (new, sub-agent D)
docs/production-readiness/PHASE-1-REPORT-2027-01-02.md        (this file)
docs/artefacts/production-readiness/rollback-foundational.json (new)
```

No file outside `D:\nx\` was modified. No git operations performed.
