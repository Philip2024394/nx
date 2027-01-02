# NX sandbox rollback verification — 2027-01-02

**Mode:** sandbox-only (local Supabase Docker stack). No prod operation.

## Summary

| Metric | Value |
|---|---|
| Forward migrations authored (0001–0061) | 56 distinct ids |
| Forward migrations currently applied in sandbox | 55 (0001–0060; gap 0035–0039 was skipped by numbering convention; 0061 not yet applied) |
| Forward migrations with a paired rollback file | **20** |
| Forward migrations with NO rollback authored | **36** |
| Round-trip proof executed | 0061 apply → rollback → reapply → rollback; schema fingerprint identical before vs after |

**Verdict:** The rollback MECHANISM is proven clean for one migration end-to-end. But **36 of 56 forward migrations have no rollback authored**, so a production incident on any of those is irrecoverable by `psql -f` — it would require either a point-in-time restore from Supabase backup, or hand-written `DROP`/`ALTER` remediation under time pressure.

## Files

- **Script:** `scripts/production-readiness/rollback-test.mjs`
- **Artefact:** `docs/artefacts/production-readiness/rollback-test-0061.json`

## Round-trip test — 0061

0061 was chosen because it is (a) authored with a paired rollback, (b) not yet in `nex_migration_log`, so we perturb no existing state.

```
[A]  snapshot BEFORE apply     →  1398 schema objects in public,   0 matching /city_category_mismatch_reviews/
[apply 0061]                    →  OK
[B]  snapshot AFTER apply      →  1419 schema objects,              8 matching
[rollback 0061]                 →  OK
[C]  snapshot AFTER rollback   →  1398 schema objects,              0 matching
[reapply 0061]                  →  OK
[final rollback]                →  OK
[D]  final snapshot            →  1398 schema objects, identical to [A]
```

Diff A↔C: `onlyInA=0, onlyInC=0`. Diff A↔D: `onlyInA=0, onlyInD=0`. Schema fingerprint = tables + columns + indexes + constraints on schema `public`. Confirms no stray indexes, no stray constraints, no residual columns after a rollback, and the forward migration is idempotent under reapply.

## Coverage audit — which migrations have rollbacks

### Migrations WITH rollback file (20)

```
0024  link_page_backgrounds
0031  link_page_location
0032  link_page_location_parking
0034  link_page_video_backgrounds
0040  hq_managed_accounts
0041  hq_operations_ledger
0042  hq_send_as_managed
0043  chat_plane_rpcs
0044  privilege_hardening
0048  nex_registrations_and_support_identity
0049  session_version
0050  insert_message_dedup
0052  city_environments
0054  city_streets_and_slots
0056  product_commercial_modes
0057  city_placements_country
0058  users_extended_jsonb
0059  nex_social
0060  rpc_search_path_extensions
0061  city_category_mismatch_reviews   ← round-trip proven
```

Pattern: rollbacks were authored disciplined from ~0040 onwards. The 2026-12-28+ policy appears to have been "every new migration ships with a rollback."

### Migrations WITHOUT rollback file (36)

```
0001  init                          ← creates users, sessions, conversations, messages, products, subscriptions
0002  status
0003  vault                         ← contains DROP TABLE IF EXISTS subscriptions CASCADE  (highest-risk statement in series)
0004  universal_billing
0005  door_knocker_campaigns
0006  rls_lockdown                  ← enables RLS on every 0001–0005 table
0007  error_log
0008  hq_and_analytics
0009  account_preferences
0010  products
0011  products_create_cap_gate
0012  link_pages
0013  live_feed
0014  product_kind_and_message_discriminator
0015  hire_enquiries
0016  rpc_create_hire_enquiry
0017  chat_transactional
0018  claim_identity
0019  quote_requests
0020  work_orders
0021  rpc_work_orders
0022  rls_hire_and_work_orders       ← enables RLS on hire + WO tables
0023  work_order_evidence_storage
0025  rpc_decline_hire_enquiry
0026  project_reviews
0027  rpc_project_reviews
0028  hire_enquiry_scope_snapshot
0029  rpc_accept_hire_enquiry
0030  rpc_create_hire_enquiry_scope
0033  support_requests
0045  grant_fix                      ← remediates prod service_role revoke state
0046  user_tier
0047  live_feed_policies
0051  payment_cards                  ← flagged UNKNOWN in schema-diff
0053  city_rls                       ← enables city RLS (requires is_hq_admin)
0055  city_streets_rls
```

### Risk analysis of the "no rollback" set

High-concern buckets in the unrollbackable-36:

- **0001–0005 foundational schema.** If any of these fails mid-apply on prod (e.g. 0003's `DROP TABLE subscriptions CASCADE` hits an unexpected FK or policy), the only way back is PITR restore. There is no formal down-migration.
- **0006, 0022, 0053, 0055 RLS enables.** No rollback means if a policy is wrong you can `drop policy ... ; alter table ... disable row level security` by hand, but there is no scripted file for it.
- **0015–0030 customer/work-order schema + RPCs.** Each SECURITY DEFINER RPC creation is irreversible except by hand-written `drop function` with the exact signature. Given some are 6-arg + overloaded (0050's `insert_message`), writing the correct `drop function` under pressure is non-trivial.
- **0045 grant_fix.** This is the one migration that directly rectifies current prod drift (re-GRANTing service_role on the 12 legacy tables). It has no rollback — but its inverse is trivial (`revoke ... from service_role`) and would be hand-written if needed.

## Operational implications

1. **Before production apply** — own a Supabase paid backup or PITR snapshot taken within the last 30 minutes. That is the only real rollback plan for 0001–0033.
2. **Before production apply** — decide whether to author rollback stubs for 0001, 0003, 0006, 0022 at minimum. These are the highest-impact irreversible operations in the stack.
3. **0061 reapply path is safe** — the forward migration uses `create table if not exists` + `create index if not exists`, so it is idempotent; rollback is `drop table if exists`. That pair is a good template for future migrations.
4. **Rollback MECHANISM works** — proven end-to-end. The gap is COVERAGE not plumbing.

## What this verification did NOT test

- Does not test that rollback files for 0024, 0031, 0032, 0034, 0040–0060 actually produce clean schema round-trips. Only 0061 was round-tripped. Each of the other 19 should be exercised against a fresh sandbox before it is ever needed under production pressure. (Deferred.)
- Does not test rollback with DATA present. The 0061 test ran against an empty table. For tables that accumulate rows (messages, conversations, vault_items), a rollback also has to confront row loss — a policy decision, not just a schema mechanic.
- Does not cover the unrollbackable 36 — there is nothing to test.

## Sealed stops

No prod operation. No rollback file was modified. `nex_migration_log` entry `0061_test` was created and deleted within the harness run; current `nex_migration_log` state matches pre-test state.
