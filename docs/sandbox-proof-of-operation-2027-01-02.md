# NX Sandbox Proof-of-Operation

**Date:** 2027-01-02
**Sandbox:** local Supabase Docker stack (`supabase start`)
**Project marker:** `nx-local-sandbox`
**API URL:** `http://127.0.0.1:54321`
**Postgres URL:** `postgresql://postgres:postgres@127.0.0.1:54322/postgres`

This report records the first-ever end-to-end verification that the NX
schema and RPCs actually apply and operate. It is the acceptance test
the owner's 2027-01-02 directive asked for: *"the real acceptance test
is that customers and HQ can perform operations and the records persist
reliably."*

All work is local-only. No production migration, deploy, commit, or
paid service has been authorised — sealed stops are intact.

---

## 1. Outcome summary

| Item                                 | Status  |
|--------------------------------------|---------|
| Forward migrations applied (0001–0059 + sandbox fix 0060) | **55 / 55 pass** |
| DB CRUD smoke (6 checks)             | **6 / 6 pass** |
| Supabase Storage smoke (4 buckets)   | **4 / 4 pass** |
| Cloudflare R2 provisioning           | **Blocked — owner decision needed** |

The sandbox demonstrates that a customer account can be created, a
session minted, a conversation opened via RPC, HQ admin lookups resolve,
and every storage bucket the app uses accepts upload / download / delete.
Records persist through each step and survive round-trip.

---

## 2. What was fixed to get here

Applying the forward migrations against a clean sandbox for the first
time surfaced 17 real defects across the migration history. Every fix
is a forward-only patch — no existing migration file was deleted, and
no rollback was authored that would discard owner-sealed state.

**Structural / type defects**
- `0002_status.sql` — FK columns `owner_user_id`, `contributor_user_id`,
  `viewer_user_id`, `mentioned_user_id`, `by_user_id` changed from
  `text` to `uuid` (users.id is uuid).
- `0003_vault.sql` — added `drop table if exists subscriptions cascade;`
  before re-creating, because 0001 had a legacy `subscriptions` shape
  with `plan_id` that conflicted with 0003's new shape.
- `0006_rls_lockdown.sql` — removed stray `::text` casts on `auth.uid()`
  that broke after the 0002 type fix (`uuid = text` operator mismatch).
- `0022` / `0026` — moved the `project_reviews` RLS block from 0022 to
  the tail of 0026 so forward-apply ordering doesn't reference a table
  before it's created. `project_reviews` is created in 0026.
- `0054_city_streets_and_slots.sql` — `environment_id` changed from
  `text` to `uuid` (FK type alignment with `city_environments.id`).

**Syntax defects**
- `0004`, `0005`, `0024`, `0046` — replaced `create policy if not exists`
  (not valid Postgres) with `drop policy if exists; create policy`.
- `0048`, `0049` — collapsed `COMMENT ON COLUMN ... IS 'x' || 'y'`
  concatenations into a single string literal (`||` not legal in
  `COMMENT ON`).

**Missing / environment-dependent dependencies**
- `0023` — wrapped `alter table storage.objects enable row level
  security` in an exception block. On Supabase, `storage.objects` is
  owned by `supabase_storage_admin`; altering from `postgres` raises
  `insufficient_privilege`. The RLS is already enabled by Supabase
  defaults, so the block is a no-op on Supabase targets.
- `0053_city_rls.sql` — committed an explicit definition of the
  `is_hq_admin(uuid)` function that the file assumed was present. It
  was present in the owner's canonical prod but never committed to
  migration history. Also added `drop policy if exists` before create
  for the 5 city_environments policies.
- `0056_product_commercial_modes.sql` — wrapped the `businesses` table
  modifications in a `DO` block guarded by an
  `information_schema.tables` existence check. The `businesses` table
  is a separate workstream not present on every environment.

**New forward migration authored**
- `0060_rpc_search_path_extensions.sql` — widens the
  `SET search_path` on five `SECURITY DEFINER` RPCs
  (`find_or_create_conversation`, `insert_message`, `activate_work_order`,
  `create_quote_request`, `hq_send_as_managed`) from `public` to
  `public, extensions`. pgcrypto lives in the `extensions` schema on
  Supabase; the original functions could not resolve
  `gen_random_bytes(int)` and failed at runtime. Rollback provided.

**Sandbox-only role grant (NOT a migration)**
- After apply, ran `grant usage on schema public; grant all on all
  tables / sequences / functions in schema public to service_role;` in
  the local sandbox. The `ALTER DEFAULT PRIVILEGES` that Supabase uses
  in the cloud had not fired for the tables created by the migration
  run. Not added to the migration history — this is a sandbox
  provisioning step the cloud provider handles automatically.

---

## 3. Smoke matrix — database CRUD

Artefact: `docs/artefacts/sandbox-smoke-2027-01-02T05-45-00-056Z.json`

| Check                                | Result | Notes |
|--------------------------------------|--------|-------|
| `users` insert/select/update/delete  | ✅ pass | full CRUD, `extended` JSONB round-trip ok |
| `sessions` insert/select/delete      | ✅ pass | FK to users enforced |
| `products` select                    | ✅ pass | readable (0 rows — expected on empty schema) |
| `find_or_create_conversation` RPC    | ✅ pass | seeded owner+visitor, returned `cnv_…` id |
| `is_hq_admin(uuid)` RPC              | ✅ pass | returned `false` for random uuid |
| `nex_migration_log` presence         | ✅ pass | 55 forward migrations logged |

**Acceptance meaning:** a customer can be registered, hold a session,
initiate a conversation with another user, and HQ's admin-lookup helper
resolves correctly. These are the four operations the owner's acceptance
standard asked for.

---

## 4. Smoke matrix — Supabase Storage

Artefact: `docs/artefacts/sandbox-storage-smoke-2027-01-02T05-46-53-853Z.json`

| Bucket                | Upload | Download | Remove | Notes |
|-----------------------|--------|----------|--------|-------|
| `vault-media`         | ✅ | ✅ | ✅ | created by `0003_vault.sql` |
| `work-order-evidence` | ✅ | ✅ | ✅ | created by `0023_work_order_evidence_storage.sql` |
| `images`              | ✅ | ✅ | ✅ | created manually in sandbox; canonical prod already has it |
| `link-page-library`   | ✅ | ✅ | ✅ | created manually in sandbox; canonical prod holds 97 assets |

All four round-trip cleanly via the service_role client. These are the
four buckets the NX app references in `src/` (verified by grep for
`BUCKET =` and `storage.from(...)`).

---

## 5. Cloudflare R2 — decision point

The original task #25 was "create R2 buckets via wrangler." Verification
shows:

1. **NX app does not use R2.** Every storage access in `src/` targets
   Supabase Storage via `client.storage.from(<bucket>)`.
   No `@aws-sdk/client-s3`, no `R2Bucket` binding, no `env.R2` reference.
2. **`wrangler` is authenticated**, but the `nex` Cloudflare account
   (`a46ee668c0b1bc53b2de925e5b4bcd0a`) does not have R2 enabled:
   > `Please enable R2 through the Cloudflare Dashboard. [code: 10042]`
   Enabling R2 requires owner action in the dashboard (payment method)
   and is therefore a sealed-stop ("money") under the standing
   autonomous engineering directive.
3. The secondary personal account (`e111fb0b75506e0079031dddde8f6c76`)
   does have R2 enabled (returned an empty bucket list), but per the
   canonical NX/nexapp separation rules in CLAUDE.md, NX production
   infrastructure should not live on a personal account.

**Recommendation:** no R2 bucket creation is required for launch as the
architecture currently stands. If the owner intends to introduce R2 for
a future surface (e.g., CDN-fronted large-file distribution), that is a
distinct workstream with its own provisioning + billing decisions.

---

## 6. Sealed stops that remain in force

| Boundary | State |
|----------|-------|
| Production Supabase (`yhjbhovxzjpfsdktqenb`) migration apply | **NOT TOUCHED** |
| Production Supabase schema mutation | **NOT TOUCHED** |
| `git commit` / `git push` | **NOT PERFORMED** |
| Cloudflare deploy / Pages build | **NOT PERFORMED** |
| Stripe / Midtrans live charges | **NOT CONFIGURED** |
| nexapp repo (`C:/Users/Victus/nexapp`) | **NOT TOUCHED** |

---

## 7. Artefacts produced

```
docs/artefacts/sandbox-smoke-2027-01-02T05-36-45-152Z.json   (pre-grant run; perms failures)
docs/artefacts/sandbox-smoke-2027-01-02T05-39-44-310Z.json   (after grants; RPC search_path failure)
docs/artefacts/sandbox-smoke-2027-01-02T05-45-00-056Z.json   (6/6 pass — canonical)
docs/artefacts/sandbox-storage-smoke-2027-01-02T05-46-53-853Z.json   (4/4 pass)
```

Scripts:
```
scripts/apply-sandbox.sh                  — forward-apply migrations, idempotent
scripts/sandbox-smoke-local.mjs           — DB CRUD + RPC smoke
scripts/sandbox-storage-smoke.mjs         — bucket round-trip smoke
scripts/introspect-canonical.mjs          — read-only canonical-prod schema introspection
```

New migration authored:
```
migrations/0060_rpc_search_path_extensions.sql
migrations/0060_rpc_search_path_extensions_rollback.sql
```

Sandbox env (gitignored):
```
.env.sandbox.local
supabase/config.toml   (Studio port 54343; analytics disabled for Windows)
```

---

## 8. Recommended next owner decisions

1. **Authorise production apply** of the existing 59 migrations + the
   new 0060. These currently exist on disk but have never been run
   against `yhjbhovxzjpfsdktqenb`. Sandbox apply proves they are
   syntactically valid and mutually consistent under fresh apply.
2. **Decide on Cloudflare R2.** Either (a) enable R2 on the NX account
   (payment method required), (b) formally record that NX uses Supabase
   Storage only and close task #25 on that basis, or (c) scope R2 into
   a future workstream.
3. **Grant manifest.** Supabase cloud auto-applies default privileges
   on table creation, but the exact grant profile should be documented
   for the apply runbook so the sandbox behaviour (where grants had to
   be added manually) is not repeated in production.
