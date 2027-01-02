# Schema diff — production vs sandbox — 2027-01-02

Companion to `docs/production-readiness/baseline-2027-01-02.md`. Read-only
analysis. No SQL was executed against production.

## 1. Overall framing

A forward-apply of `migrations/0001_init.sql` through
`migrations/0060_rpc_search_path_extensions.sql` against the current
canonical NX Supabase project (`yhjbhovxzjpfsdktqenb`) is **not a
clean-apply scenario**.

Prod currently exposes 12 tables (all members of the
0003/0004/0005 billing + vault + door-knocker lineage) plus 1 RPC
(`derive_entitlement_for_owner`). The rest of the NX product surface —
`users`, `sessions`, `messages`, `conversations`, `products`,
`link_pages`, `work_orders`, `hq_*`, `statuses`, `city_*`, `live_*`,
`nex_social_*`, `nex_registrations`, `nex_migration_log` — **does not
exist in prod**. Additionally, `service_role` has been explicitly
revoked on all 12 tables (HEAD probes return `42501`). There is no
`nex_migration_log` table, so there is no in-database ledger of which
migrations have actually been applied: "applied" here is inferred only
from the presence of the tables.

The conflict surface is therefore narrow but sharp:

- migration 0001 will try to create a `subscriptions` table with a shape
  **incompatible** with the `subscriptions` row currently in prod
  (0001 defines `user_id uuid PK + plan_id enum`, prod holds the 0003
  shape `id uuid PK + provider/plan_code/...`);
- migration 0003 contains `drop table if exists subscriptions cascade`
  which, against prod, will drop the *current production* subscriptions
  table plus any object that depends on it via FK or policy;
- migrations 0003/0004/0005 will try to `CREATE TABLE IF NOT EXISTS` 11
  other tables that already exist — idempotent for the *table* itself
  but the policies attached to them (0003 uses `create policy` without
  `drop policy if exists`) will fail with `42710 duplicate policy`;
- migration 0045 is the only migration whose entire purpose is to fix a
  drift that actually exists in prod (`service_role` grants).

Everything 0007–0060 is purely additive against prod, because prod has
nothing they touch.

## 2. Per-migration classification

Legend:
- **CLEAN-ADD** — creates only objects that don't exist in prod.
- **COLLISION** — creates/alters an object that already exists in prod.
- **SAFE-NOOP** — idempotent and prod already satisfies it.
- **DESTRUCTIVE** — drops or rewrites existing prod data.
- **DATA-MIGRATION** — rewrites rows.
- **UNKNOWN** — evidence insufficient.

Rollback files are paired with their forward file and marked `rollback`.

| # | File | Purpose | Class | Notes vs current prod |
|---|------|---------|-------|------------------------|
| 0001 | `0001_init.sql` | Initial NX schema: `users`, `sessions`, `conversations`, `messages`, `products`, `subscriptions` (legacy user_id PK) | **COLLISION** on `subscriptions`; CLEAN-ADD on users/sessions/conversations/messages/products | `CREATE TABLE IF NOT EXISTS subscriptions` (0001:66) is a no-op at CREATE time because the prod table already exists, but the legacy shape `user_id uuid PK + plan_id enum` is **never applied** against prod's current `subscriptions` row shape — the IF NOT EXISTS silently keeps prod's 0003-shape table. Downstream code in this migration assumes the legacy shape; none of it runs here (DDL only). The mismatch becomes a runtime hazard if any later code references `subscriptions.user_id` / `subscriptions.plan_id` / `subscriptions.market`. |
| 0002 | `0002_status.sql` | Status feature: `statuses`, `status_views`, `status_mentions`; `messages.reply_to_status_id` FK column | **CLEAN-ADD** | None of the three tables exist in prod. The `ALTER TABLE messages ADD COLUMN IF NOT EXISTS reply_to_status_id` (0002:105) is moot because `messages` itself does not exist in prod. Will succeed only because 0001 created `messages` earlier in the same apply run. |
| 0003 | `0003_vault.sql` | Vault + billing lineage: `vault_items`, `vault_auth`, `vault_quotas`, `billing_events`, `entitlements`; rewrites `subscriptions`; `derive_entitlement_for_owner` RPC + trigger; `vault-media` storage bucket + policy | **DESTRUCTIVE** on `subscriptions` (`drop table if exists subscriptions cascade`, 0003:98); **COLLISION** on `vault_items`/`vault_auth`/`vault_quotas`/`billing_events`/`entitlements` (all exist in prod) | See §3 deep-dive. `CREATE TABLE IF NOT EXISTS` on the five vault/billing tables is idempotent at the table level but the unqualified `create policy` statements (0003:165-196) will raise `42710 duplicate policy` if the policies with the same names already exist in prod (they do, per 0003's authored history). `insert into storage.buckets … on conflict do nothing` (0003:202) is safe — bucket `vault-media` already exists in prod. `create policy vault_media_owner_read on storage.objects` (0003:208) will **fail** if that policy already exists. The RPC + trigger are `create or replace` / `drop trigger if exists` — safe. |
| 0004 | `0004_universal_billing.sql` | `customers`, `purchases`, `policy_acceptances`, `entitlement_grants` + RLS | **COLLISION** on all four tables (all exist in prod) | `CREATE TABLE IF NOT EXISTS` no-ops at table level. Policies use `drop policy if exists` + `create policy` (0004:111-129) which is the idempotent idiom — safe to re-run. No destructive ops. |
| 0005 | `0005_door_knocker_campaigns.sql` | `door_knocker_campaigns`, `door_knocker_deliveries` + RLS | **COLLISION** (both exist in prod) | Same pattern as 0004 — idempotent policy recreate. No DROPs. Safe to re-run against prod as-is. |
| 0006 | `0006_rls_lockdown.sql` | Enable RLS + owner-scoped policies on every 0001/0002 table (users/sessions/conversations/messages/products/statuses/status_views/status_mentions) | **CLEAN-ADD** — but depends on 0001/0002 tables | Will not execute against prod until 0001/0002 have created the underlying tables. Comment at 0006:354 explicitly declines to touch `subscriptions` to avoid the 0001-vs-0003 shape question. |
| 0007 | `0007_error_log.sql` | `error_log` table (HQ error capture) | **CLEAN-ADD** | Not in prod. |
| 0008 | `0008_hq_and_analytics.sql` | `hq_role_grants`, `hq_elevations`, `hq_bootstrap_tokens`, `hq_bootstrap_state`, `hq_audit_events`, `page_view`, `funnel_event`, `signin_event` | **CLEAN-ADD** | None of the 8 exist in prod. |
| 0009 | `0009_account_preferences.sql` | 6 × `ALTER TABLE users ADD COLUMN IF NOT EXISTS` for shop/status/enquiries/visibility flags | **CLEAN-ADD** (via 0001-created `users`) | `users` not in prod; executes only after 0001 lands. |
| 0010 | `0010_products.sql` | Extend `products` with rich columns; add `product_variants` | **CLEAN-ADD** (via 0001-created `products`) | Same dependency chain. |
| 0011 | `0011_products_create_cap_gate.sql` | SECURITY DEFINER `create_product` cap-gate function | **CLEAN-ADD** | Function only. |
| 0012 | `0012_link_pages.sql` | `link_pages`, `link_page_entries`, `link_page_events` | **CLEAN-ADD** | Not in prod. |
| 0013 | `0013_live_feed.sql` | 10 × `live_*` tables (posts/reactions/comments/views/connect_requests/reports/blocks/not_interested/saves/tips) | **CLEAN-ADD** | Not in prod. |
| 0014 | `0014_product_kind_and_message_discriminator.sql` | Extend products + messages; add `message_reactions` | **CLEAN-ADD** (operates on 0001 tables) | |
| 0015 | `0015_hire_enquiries.sql` | `hire_enquiries` + FK on `messages` | **CLEAN-ADD** | |
| 0016 | `0016_rpc_create_hire_enquiry.sql` | SECURITY DEFINER RPC `create_hire_enquiry` | **CLEAN-ADD** | |
| 0017 | `0017_chat_transactional.sql` | RPCs `find_or_create_conversation`, `insert_message`, `mark_conversation_read`, `soft_delete_message`, `update_conversation_status` | **CLEAN-ADD** | |
| 0018 | `0018_claim_identity.sql` | `user_private_contact`, `email_otp_challenges`; extend `users` | **CLEAN-ADD** | |
| 0019 | `0019_quote_requests.sql` | `quote_requests` + RPC `create_quote_request` | **CLEAN-ADD** | |
| 0020 | `0020_work_orders.sql` | 10 × `work_order*` tables | **CLEAN-ADD** | |
| 0021 | `0021_rpc_work_orders.sql` | 11 × work-order RPCs | **CLEAN-ADD** | |
| 0022 | `0022_rls_hire_and_work_orders.sql` | RLS on 0015 + 0020 tables | **CLEAN-ADD** | |
| 0023 | `0023_work_order_evidence_storage.sql` | Storage bucket `work-order-evidence` + policies | **CLEAN-ADD** | Bucket not in prod (prod has `vault-media`, `images`, `link-page-library`). |
| 0024 | `0024_link_page_backgrounds.sql` | `link_page_uploads` + `images` bucket + `link-page-library` bucket | **CLEAN-ADD** for the table; **SAFE-NOOP** for the buckets (both already present in prod via 2026-12-26 seed) | `insert into storage.buckets … on conflict do nothing` handles the collision. |
| 0024r | `0024_rollback.sql` | `drop table if exists link_page_uploads` + storage cleanup | rollback | |
| 0025 | `0025_rpc_decline_hire_enquiry.sql` | RPC | **CLEAN-ADD** | |
| 0026 | `0026_project_reviews.sql` | `project_reviews` | **CLEAN-ADD** | |
| 0027 | `0027_rpc_project_reviews.sql` | RPC `submit_hire_project_review` | **CLEAN-ADD** | |
| 0028 | `0028_hire_enquiry_scope_snapshot.sql` | Extend `hire_enquiries` with scope JSON | **CLEAN-ADD** | |
| 0029 | `0029_rpc_accept_hire_enquiry.sql` | RPC | **CLEAN-ADD** | |
| 0030 | `0030_rpc_create_hire_enquiry_scope.sql` | Extend RPC | **CLEAN-ADD** | |
| 0031 | `0031_link_page_location.sql` | Extend `link_pages` with location cols | **CLEAN-ADD** | |
| 0031r | `0031_rollback.sql` | reverse | rollback | |
| 0032 | `0032_link_page_location_parking.sql` | Add `parking` tri-state | **CLEAN-ADD** | |
| 0032r | `0032_rollback.sql` | reverse | rollback | |
| 0033 | `0033_support_requests.sql` | `support_requests` | **CLEAN-ADD** | |
| 0034 | `0034_link_page_video_backgrounds.sql` | Extend `link_page_uploads` + `link_pages` for video backgrounds | **CLEAN-ADD** | |
| 0034r | `0034_rollback.sql` | reverse | rollback | |
| *gap* | *no 0035–0039 on disk* | — | — | Gap left by owner governance; not a missing migration. |
| 0040 | `0040_hq_managed_accounts.sql` | 6 × `ALTER TABLE users ADD COLUMN IF NOT EXISTS` for HQ managed-account trail + 2 × on `products` (soft-delete) | **CLEAN-ADD** | `users`/`products` don't exist in prod until 0001 runs. |
| 0040r | `0040_hq_managed_accounts_rollback.sql` | reverse | rollback | |
| 0041 | `0041_hq_operations_ledger.sql` | `hq_operations` append-only ledger | **CLEAN-ADD** | |
| 0041r | `0041_hq_operations_ledger_rollback.sql` | reverse | rollback | |
| 0042 | `0042_hq_send_as_managed.sql` | RPC `hq_send_as_managed` | **CLEAN-ADD** | |
| 0042r | `0042_hq_send_as_managed_rollback.sql` | reverse | rollback | |
| 0043 | `0043_chat_plane_rpcs.sql` | Additional chat-plane RPCs | **CLEAN-ADD** | |
| 0043r | `0043_chat_plane_rpcs_rollback.sql` | reverse | rollback | |
| 0044 | `0044_privilege_hardening.sql` | `REVOKE EXECUTE ... FROM PUBLIC` on every SECURITY DEFINER RPC created 0011/0016/0017/0021/0025/0027/0029/0030/0042/0043 | **DESTRUCTIVE** on default grants; **SAFE-NOOP** in effect (the only RPC in prod is `derive_entitlement_for_owner` which is owned by 0003, not a target here) | If any of the target RPCs don't exist yet (because their earlier migrations haven't run), 0044 will raise `42883 function does not exist`. Applies only after 0011+0016+0017+0021+0025+0027+0029+0030+0042+0043. |
| 0044r | `0044_privilege_hardening_rollback.sql` | restore PUBLIC EXECUTE | rollback | |
| 0045 | `0045_grant_fix.sql` | `GRANT` DML to `service_role` on all 12 prod-present tables + `ALTER DEFAULT PRIVILEGES` | **DATA-MIGRATION in posture, not rows** — this is the one migration authored specifically to resolve the current prod drift | Running 0045 **in isolation** against prod resolves the `42501` probe errors reported in `prod-probe.json`. This is the single forward-only step with highest value and lowest risk. |
| 0046 | `0046_user_tier.sql` | Add `tier` / `tier_source` / `tier_updated_at` on `users`; add `user_tier_events` table | **CLEAN-ADD** (via 0001-created `users`) | |
| 0047 | `0047_live_feed_policies.sql` | RLS on 0013 live-feed tables | **CLEAN-ADD** | Renamed from accidental 0013 duplicate — see header. |
| 0048 | `0048_nex_registrations_and_support_identity.sql` | `nex_registrations` table + `messages.sent_by_hq` column | **CLEAN-ADD** | |
| 0048r | `0048_rollback.sql` | `DROP TABLE nex_registrations` | rollback | |
| 0049 | `0049_session_version.sql` | Add `session_version` persistence on `sessions` / `users` | **CLEAN-ADD** | |
| 0049r | `0049_session_version_rollback.sql` | reverse | rollback | |
| 0050 | `0050_insert_message_dedup.sql` | `ALTER TABLE messages` + update `insert_message` RPC for client dedup key | **CLEAN-ADD** (dependent on 0001+0017) | |
| 0050r | `0050_insert_message_dedup_rollback.sql` | reverse | rollback | |
| 0051 | `0051_payment_cards.sql` | `payment_accounts` + snapshot columns on `messages` | **CLEAN-ADD**; one `execute format('alter table messages drop constraint %I'...)` inside a conditional DO block — **UNKNOWN** impact until the constraint name is known at runtime. Reads safely as a conditional rebind, not a sweep | |
| 0052 | `0052_city_environments.sql` | `city_environment_category` enum + `city_assets`, `city_environments`, `city_placements` | **CLEAN-ADD** | |
| 0052r | `0052_city_environments_rollback.sql` | reverse | rollback | |
| 0053 | `0053_city_rls.sql` | RLS on 0052 tables | **CLEAN-ADD** | |
| 0054 | `0054_city_streets_and_slots.sql` | `city_streets` + extend `city_placements` | **CLEAN-ADD** (dep on 0052) | |
| 0054r | `0054_city_streets_and_slots_rollback.sql` | reverse | rollback | |
| 0055 | `0055_city_streets_rls.sql` | RLS on `city_streets` | **CLEAN-ADD** | |
| 0056 | `0056_product_commercial_modes.sql` | Extend `products` + `businesses` with commercial-mode jsonb | **CLEAN-ADD** for products; references `businesses` which does not exist in the sandbox (77 tables) or prod — **UNKNOWN** if apply will succeed; header references a table this migration series does not create | Worth flagging: `0056_product_commercial_modes_rollback.sql` also references `public.businesses`. This may require a prerequisite migration not in the 0001–0060 range. |
| 0056r | `0056_product_commercial_modes_rollback.sql` | reverse | rollback; same `businesses` dependency question |
| 0057 | `0057_city_placements_country.sql` | Add `country` column on `city_placements` | **CLEAN-ADD** | |
| 0057r | `0057_city_placements_country_rollback.sql` | reverse | rollback | |
| 0058 | `0058_users_extended_jsonb.sql` | Add `users.extended jsonb` for NexUser drift | **CLEAN-ADD** (dep on 0001) | |
| 0058r | `0058_rollback.sql` | drop column | rollback | |
| 0059 | `0059_nex_social.sql` | 3 enums + 6 × `nex_social_*` tables | **CLEAN-ADD** | Uses bare `create table` (not `if not exists`) — would fail on re-run. Fresh prod has none of these, so first apply is fine. |
| 0059r | `0059_nex_social_rollback.sql` | reverse | rollback | |
| 0060 | `0060_rpc_search_path_extensions.sql` | `ALTER FUNCTION ... SET search_path = public, extensions` on 5 RPCs | **CLEAN-ADD** (sandbox-fix); dependent on the target RPCs having been created | Applied to sandbox. Safe against prod after their parent migrations run. Header explicitly states "applied to SANDBOX only". |
| 0060r | `0060_rpc_search_path_extensions_rollback.sql` | reverse | rollback |

## 3. Deep-dive on migration 0003 — the single highest-risk statement

The load-bearing statement is at `migrations/0003_vault.sql:98`:

```sql
drop table if exists subscriptions cascade;
create table if not exists subscriptions (
  id                        uuid         primary key default gen_random_uuid(),
  owner_id                  text         not null,
  provider                  text         not null check (provider in ('stripe', 'midtrans')),
  ...
);
```

### What it does against current prod

Prod already has a `subscriptions` table with the 0003 shape (it is one
of the 12 exposed tables, and its columns per `prod-openapi.json` match
the 0003 shape — `id/owner_id/provider/provider_customer_id/
provider_subscription_id/plan_code/status/current_period_end/expired_at/
created_at/updated_at`). Running 0003 against prod will therefore:

1. **Execute `DROP TABLE subscriptions CASCADE` against the real
   production table.** This is not a no-op. It drops the table and every
   dependent object.
2. Recreate it immediately with the same shape, but empty.
3. Re-create the unique index and owner index (both `IF NOT EXISTS`, safe
   after the drop).

### What CASCADE drops along with it

From `0003_vault.sql` alone, the known dependents of `subscriptions`
that would be dropped by the CASCADE are:

- **All policies on `subscriptions`** — 0003 authors none beyond the
  `enable row level security` at 0003:160; prod may have additional
  owner-authored policies. Unknown without a direct `pg_policies` query,
  which this workstream is not authorised to run against prod.
- **Trigger `subscriptions_derive_entitlement`** (0003:290) — dropped
  and recreated on the new table by the same migration, safe.
- **Any foreign key from another table into `subscriptions`** — none in
  the 0001–0060 series. Prod has no foreign keys into `subscriptions`
  because none of the post-0003 tables that might have referenced it
  (`entitlement_grants.source_ref`, `user_tier_events.tier_source`) use
  a typed FK; both store it as `text`. **No known downstream data loss
  via CASCADE.**

### What rows are at risk

Every row currently in production's `subscriptions` table is
**permanently lost**. Per `prod-probe.json`, HEAD-count probes returned
`42501 permission denied` (because service_role is revoked), so the
actual row count is **unknown to this workstream**. It could be zero
(the 0003-sealed doctrine of "no live subscriptions until Stripe wired"
suggests so) or it could be non-zero — owner must confirm with a direct
sandbox/admin session before 0003 is ever applied against prod.

### Other dependents worth naming

Prod-present tables that 0003 does not touch but that live in the same
CASCADE graph if any historical owner-authored FK exists:

- `purchases.provider_payment_intent` (0004:42) — not a FK to subs.
- `entitlements.owner_id` (0003:137) — not FK to subs.
- `entitlement_grants.source_ref` (0004:86) — text, not FK.
- `billing_events.event_id` (0003:120) — independent.

None of the 12 prod-present tables have a formal FK to `subscriptions`
per the migration source. But: this is inference from the 0001–0060
files. If the owner has applied any hot-fix migration outside this
series (evidence: no `nex_migration_log` — impossible to verify), those
FKs are unknown.

### Conclusion for 0003 against prod

Running 0003 as-is against prod is **not safe without owner
authorisation** even though the table shapes coincide. The correctness
argument reduces to "the drop-and-rebuild is a no-op because prod
already has the target shape and zero rows" — which is a statement the
owner must confirm, not the migration.

## 4. Legacy-vs-NX name collisions (the 12 prod tables)

Grep of every migration for every prod-present table name returned 7
files that touch any of them: `0001, 0003, 0004, 0005, 0006, 0045,
0046`. Of those, `0006` only mentions them in comments and `0046` only
in comments (the `alter table` calls in 0046 target `users`, not any of
the 12). So the real touches are:

| Prod table | Migration that touches it | Operation | Shape conflict? |
|---|---|---|---|
| `subscriptions` | 0001:66 | CREATE TABLE IF NOT EXISTS (legacy shape) | **YES** — legacy `user_id` PK shape vs prod's 0003 shape. IF NOT EXISTS means prod is preserved, but any code relying on the legacy shape will fail. |
| `subscriptions` | 0003:98 | DROP CASCADE + recreate | **See §3**. |
| `vault_items` | 0003:38 | CREATE IF NOT EXISTS | No — shape matches; only column format mismatch `size_bytes` is `int64/bigint` in both but prod exposes via `int64` format tag (`openapi-diff.json` line 221). This is a PostgREST presentation difference, not a storage difference. |
| `vault_auth` | 0003:60 | CREATE IF NOT EXISTS | No — `pin_iterations`, `recovery_iterations`, `failed_attempts` column format tags differ between prod (`int32`) and sandbox (`integer`) in the OpenAPI, but the underlying type (`int`) is the same. Cosmetic. |
| `vault_quotas` | 0003:81 | CREATE IF NOT EXISTS | No — same format-tag cosmetic diff on `bytes_used`, `item_count`, `bytes_cap`, `item_cap`. |
| `billing_events` | 0003:120 | CREATE IF NOT EXISTS | No diff reported by `openapi-diff.json`. |
| `entitlements` | 0003:137 | CREATE IF NOT EXISTS | No diff reported. |
| `customers` | 0004:25 | CREATE IF NOT EXISTS | No diff reported. |
| `purchases` | 0004:42 | CREATE IF NOT EXISTS | Column `amount_minor` reports `int64` (prod) vs `bigint` (sandbox). Cosmetic. |
| `policy_acceptances` | 0004:67 | CREATE IF NOT EXISTS | No diff reported. |
| `entitlement_grants` | 0004:86 | CREATE IF NOT EXISTS | No diff reported. |
| `door_knocker_campaigns` | 0005:47 | CREATE IF NOT EXISTS | `doors_target`, `doors_knocked` column format tags differ (prod `int32`, sandbox `integer`). Cosmetic. |
| `door_knocker_deliveries` | 0005:113 | CREATE IF NOT EXISTS | No diff reported. |

### Column-level incompatibilities (from `openapi-diff.json` `columnDiffs`)

`openapi-diff.json` summary: 5 tables with column diffs, **0
columns-only-in-prod**, **0 columns-only-in-sandbox**. All diffs are
type-metadata only — prod exposes numeric columns with format tags
`int32` / `int64`, sandbox exposes `integer` / `bigint`. Both map to
the same underlying Postgres `int` / `bigint` type. The difference is
almost certainly a PostgREST / PostgreSQL minor-version metadata tag
change between the two environments, **not a storage-shape
difference**.

No table has a column prod knows that sandbox doesn't, or vice versa.
The 12 common tables are shape-identical.

### Known non-table drift

- **service_role grants** — revoked in prod on all 12 tables (42501).
  Migration 0045 is authored for exactly this.
- **Storage bucket parity** — prod has 3 buckets (`images`,
  `vault-media`, `link-page-library`); sandbox has 4 (adds
  `work-order-evidence`). The missing `work-order-evidence` is created
  by 0023.
- **RPC parity** — prod has 1 RPC, sandbox has 35. Prod is missing the
  32 RPCs created by 0011/0016/0017/0021/0025/0027/0029/0030/0042/0043
  + the 5 RPCs `ALTER FUNCTION ... SET search_path = extensions`ed by
  0060. These are all CLEAN-ADD.

## 5. Reconciliation options

Three ordered strategies. None is recommended here; the owner will
choose.

### Option A — Targeted forward-apply: 0045 first, then skip past 0001–0005

**Prereqs:** owner confirms prod `subscriptions` row count (probably 0);
owner confirms prod has no owner-authored policies on the 12 tables
beyond what 0003/0004/0005 created; owner confirms 0001/0003/0004/0005
are "conceptually already applied" in prod (the tables exist with the
matching 0003/0004/0005 shape).

**Steps:**
1. Apply `0045_grant_fix.sql` against prod in isolation. Restores
   service_role access on the 12 present tables. Verifies via the 3
   example probes in the migration's own tail comment.
2. Skip forward: declare 0001, 0003, 0004, 0005 "applied" in whatever
   ledger the owner decides to start keeping (no `nex_migration_log`
   exists today).
3. Apply 0002, 0006–0060 forward in order. Every migration after 0045
   is CLEAN-ADD against prod.

**Reversibility:** 0045 itself is forward-only (per its tail comment,
"No rollback required"). Everything 0006+ has a paired rollback file.

**Owner decisions required:**
- Confirm prod `subscriptions` rowcount and shape before skipping 0003.
- Confirm no hidden FKs from legacy objects.
- Authorise the "skip" concept — migrations 0001/0003/0004/0005 will
  never have their DDL executed against prod, by design.
- Authorise 0045 apply.

### Option B — Reconciliation migration 0061 that inspects prod first

**Prereqs:** owner authorises authoring a new `0061_reconciliation.sql`
that is safe to run *first* against any state of prod.

**Steps:**
1. Author 0061 as a `DO $$ ... $$` block that introspects
   `information_schema.tables` and `pg_policies` to:
   - Assert the 12 prod tables exist with expected shape; raise
     otherwise.
   - Recreate missing policies on the 12 tables using
     `drop policy if exists` + `create policy`.
   - Grant service_role (subsumes 0045's body).
   - Optionally truncate or preserve `subscriptions` based on an
     owner-set GUC or a separate review.
2. Apply 0061 against prod.
3. Apply 0002, 0006–0060 (and any new migrations) forward.

**Reversibility:** 0061 is authored to be idempotent and re-runnable;
rollback is a no-op because it only grants + recreates policies.

**Owner decisions required:**
- Authorise authoring 0061.
- Confirm whether prod `subscriptions` rows should be preserved, counted
  only, or truncated.
- Decide how 0061 will be recorded — likely by creating
  `nex_migration_log` as part of 0061 itself.

### Option C — Wipe-and-restore, then clean-apply 0001–0060

**Prereqs:** owner authorises data loss on the 12 prod tables.

**Steps:**
1. Back up every row of every one of the 12 prod tables to owner-held
   offline storage.
2. `DROP TABLE` all 12 in dependency order against prod. Drop the one
   RPC and the `vault-media` bucket policies.
3. Apply `0001` through `0060` in order — now a true clean-apply.
4. Optionally reload the backed-up rows.

**Reversibility:** Only via the offline backup. Destructive against
prod until step 4 completes.

**Owner decisions required:**
- Full DDL + data authority on prod.
- Acceptance that `subscriptions`, `vault_items`, `vault_auth`,
  `vault_quotas`, `billing_events`, `entitlements`, `customers`,
  `purchases`, `policy_acceptances`, `entitlement_grants`,
  `door_knocker_campaigns`, `door_knocker_deliveries` all go through a
  drop/restore cycle.

## 6. Sealed-stops reminder

This document does **not** authorise any of:

- Applying any migration file against production or any non-sandbox
  environment.
- Changing production schema, policies, grants, or storage bucket
  configuration.
- Running `GRANT` or `REVOKE` against production.
- Deploying, committing, or pushing.
- Enabling, configuring, or exercising Stripe, Midtrans, or any other
  paid-service integration.
- Reconciling the `subscriptions` shape conflict by any means.
- Declaring 0001/0003/0004/0005 "applied" in any migration ledger
  without an explicit owner instruction naming those files.

All production apply, schema change, grant change, deploy, commit, push
and paid-service enablement remain owner-authorised only, per the
canonical NX governance rules in `D:/nx/CLAUDE.md` and
`C:/Users/Victus/.claude/CLAUDE.md`. Ownership of which of options A/B/C
to pursue is an owner decision.
