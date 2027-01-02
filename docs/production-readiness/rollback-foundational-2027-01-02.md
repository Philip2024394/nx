# NX foundational rollback verification — 2027-01-02

**Mode:** disposable-sandbox (scratch Postgres databases inside
`supabase_db_nx` container). Never touches the main sandbox `postgres`
database or any prod project.

**Scope:** proves the four newly-authored rollback files for
foundational migrations 0001, 0003, 0006, 0022 (Phase 1 D3-A) produce
clean schema round-trips.

## Summary

| Target | Chain | fp after apply | removed by rollback | unexpected adds | reapplied | round-trip drift | Verdict |
|---|---|--:|--:|--:|---|---|---|
| 0001 init                    | 0001                                    | 129  | 93  | 0 | ok | 0 / 0 | **PASS** |
| 0003 vault                   | 0001 → 0002 → 0003                      | 281  | 105 | 0 | ok | 0 / 0 | **PASS** |
| 0006 rls_lockdown            | 0001 → 0002 → 0003 → 0004 → 0005 → 0006 | 418  | 33  | 0 | ok | 0 / 0 | **PASS** |
| 0022 rls_hire_and_work_orders | 0001 → … → 0022                         | 1193 | 28  | 0 | ok | 0 / 0 | **PASS** |

**Files**
- Harness: `scripts/production-readiness/rollback-test-foundational.mjs`
- Artefact: `docs/artefacts/production-readiness/rollback-foundational.json`
- Rollback files: `migrations/0001_rollback.sql`, `0003_rollback.sql`,
  `0006_rollback.sql`, `0022_rollback.sql`

## Harness design

For each target:
1. **Drop + recreate** a scratch DB `nx_rollback_test_<id>` in the
   sandbox Postgres container.
2. **Bootstrap** the Supabase-provided scaffolding that foundational
   migrations assume exist: `auth.uid()`, `auth.role()`, `auth.jwt()`,
   `storage.buckets`, `storage.objects`, `storage.foldername()`,
   `pgcrypto`. These are stubs; their runtime behaviour is irrelevant
   to schema round-trip verification.
3. **Apply forward chain** of prerequisite migrations + target.
4. **Snapshot A** — schema fingerprint = tables + columns + indexes +
   constraints + policies + RLS flags + functions in `public` schema.
5. **Run rollback file.**
6. **Snapshot B.**
7. **Diff A vs B:**
   - `removedByRollback = A \ B` (objects the rollback took out).
   - `addedByRollback = B \ A` (objects the rollback introduced).
   - `unexpectedAdds = addedByRollback` EXCLUDING `R|<table>|<bool>|<bool>`
     rows, because RLS-toggle rows legitimately flip value when a
     rollback disables RLS (the old `true` row is removed, a new
     `false` row takes its place — accounting artefact, not drift).
8. **Re-apply** the target forward migration.
9. **Snapshot C.**
10. **Round-trip drift = A ⊕ C**; must be empty.
11. **Final rollback** (best-effort) to leave the scratch DB clean
    before it is dropped.

**Pass rule** (all four must hold):
- `removedByRollback > 0` — the rollback actually reversed something.
- `unexpectedAdds == 0` — no stray objects introduced.
- `reappliedOk == true` — forward migration is idempotent under apply
  → rollback → re-apply.
- `roundTripDrift == 0/0` — reapply lands us on the exact original
  fingerprint.

## What each rollback reversed (from artefact)

### 0001 — initial schema
- Removed 93 fingerprint rows: `users`, `sessions`, `conversations`,
  `messages`, `products`, `subscriptions` (0001 shape) + all their
  columns, indexes, constraints.

### 0003 — vault + three-layer billing
- Removed 105 fingerprint rows: `vault_items`, `vault_auth`,
  `vault_quotas`, `subscriptions` (0003 shape), `billing_events`,
  `entitlements` + columns, indexes, constraints, policies + the
  `derive_entitlement_for_owner(text)`, `trg_subscriptions_derive()`
  functions + the `subscriptions_derive_entitlement` trigger.
- Storage bucket row `vault-media` removed from `storage.buckets`.
- Storage policy `vault_media_owner_read` dropped from
  `storage.objects`.
- pgcrypto extension intentionally preserved (used by other
  migrations).

### 0006 — RLS lockdown
- Removed 33 policies and flipped RLS off on 8 tables (`users`,
  `sessions`, `conversations`, `messages`, `products`, `statuses`,
  `status_views`, `status_mentions`).
- Data preserved entirely — no table drops.

### 0022 — Hire + Work Order RLS
- Removed 28 fingerprint rows: policies + the helper function
  `current_nex_user_id()` + the opener-kind trigger function
  `messages_block_opener_kind_direct()` + trigger + flipped RLS
  off on 13 tables.
- Data preserved entirely.

## Safety caveats surfaced by this verification

1. **0001 rollback is destructive.** It drops every user, session,
   conversation, message, product and subscription row. The rollback
   file contains a prominent `SAFETY — DESTRUCTIVE` block and requires
   that all later migrations (0002+) be rolled back first; otherwise
   orphan FKs remain.
2. **0003 rollback deletes billing audit state.** Drops
   `billing_events` including every webhook audit row. The rollback
   file flags this and requires evacuation of `storage.objects` bytes
   from the `vault-media` bucket before removal of the bucket row.
3. **0006 + 0022 rollbacks are non-destructive for data** but weaken
   the RLS posture. Combined with `0044_privilege_hardening` they are
   safe; without 0044 they expose tables to client roles.
4. **0022 drops `current_nex_user_id()`** — later migrations
   (`0026_project_reviews`, `0043_chat_plane_rpcs`, `0050_insert_message_dedup`,
   `0053_city_rls`, `0055_city_streets_rls`, `0060_rpc_search_path_extensions`)
   depend on it. 0022's rollback MUST be run only after those
   migrations have been rolled back or the function has been
   recreated. The rollback file flags this and includes a grep
   checklist.

## Production-apply implication

These four rollbacks are now available. They do NOT, on their own,
make the foundational set production-safe:

- They are **sandbox-verified only**. Production rollback of 0001
  destroys every NX user, session, conversation, message, product
  and subscription row — a Supabase PITR snapshot remains the real
  production rollback plan.
- They do not resolve the **32 other migrations without rollback
  files** (see `rollback-verification-2027-01-02.md`).
- They have **not been exercised with data present**. Fingerprint
  round-trip is schema-only. Row-loss consequences are not
  measured here.

## Sealed stops

- No prod operation, no deploy, no commit.
- Scratch databases `nx_rollback_test_0001`, `…_0003`, `…_0006`,
  `…_0022` were created and dropped within the harness run; current
  sandbox `postgres` database state was not modified.
- No rollback file was edited after the first harness pass — the
  only harness change was to treat R|-row flips as a legitimate RLS
  state transition rather than spurious additions.
