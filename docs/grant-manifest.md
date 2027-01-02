# NX Grant Manifest

**As of:** 2027-01-02
**Source of truth:** sandbox Supabase Docker stack
(`postgresql://postgres:postgres@127.0.0.1:54322/postgres`) with 55 forward
migrations + `0060_rpc_search_path_extensions.sql` applied.
**Production reference:** canonical prod `yhjbhovxzjpfsdktqenb`. Prod has
`service_role` EXPLICITLY REVOKED on all 12 legacy tables (HEAD probes return
`42501 permission denied for table X`). The sandbox does NOT reproduce that
posture.
**Scope:** read-only catalogue. No `GRANT`, `REVOKE`, `ALTER`, or `CREATE
POLICY` was executed by this document.

Migration paths referenced below are rooted at `D:/nx/migrations/`.

---

## 1. Role inventory

Query: `SELECT rolname, rolsuper, rolcanlogin, rolbypassrls, rolconfig FROM pg_roles ORDER BY rolname;`

Relevant roles (standard Supabase + NX view). `bypass_rls = true` means the
role is NOT constrained by any RLS policy.

| Role | Super | Can login | Bypass RLS | Purpose in NX | Represents |
|---|---|---|---|---|---|
| `anon` | no | no | no | PostgREST role when no JWT is presented. Assumed by `authenticator` via `SET ROLE`. | Unauthenticated user |
| `authenticated` | no | no | no | PostgREST role when a valid Supabase JWT is presented. `auth.uid()` is populated from the JWT's `sub` claim. | Signed-in user |
| `authenticator` | no | **yes** | no | PostgREST's DB login role. It only has `SET ROLE` to `anon` / `authenticated` / `service_role`. | System (PostgREST worker) |
| `service_role` | no | no | **yes** | Trusted server role used by Next.js route handlers (`src/lib/server/supabase-admin.ts`). JWT-signed with `role=service_role`. Not used by client code. | NX Next.js server, HQ backend jobs |
| `postgres` | no | yes | **yes** | Owner of the `public` schema and all NX migrations' DDL. Used only by migrations / DBA. | Migrator / DBA |
| `supabase_admin` | **yes** | yes | **yes** | Supabase platform owner. Owns `auth`, `storage`, `realtime`, `vault`, `graphql_public`, `net`, `supabase_functions` schemas. | System (platform) |
| `supabase_auth_admin` | no | yes | no | GoTrue (Supabase Auth) DB user. Writes to `auth.*`. | System (Auth) |
| `supabase_storage_admin` | no | yes | no | Supabase Storage DB user. Writes to `storage.*`. | System (Storage) |
| `supabase_realtime_admin` | no | no | no | Realtime subscriptions. | System (Realtime) |
| `supabase_read_only_user` | no | yes | **yes** | Read-only reporting role (`default_transaction_read_only=on`). | System (read replica analogue) |
| `dashboard_user` | no | no | no | Supabase dashboard queries. Not used by NX app code. | System (dashboard UI) |
| `pgbouncer` | no | yes | no | Connection pooler. No DML on NX tables. | System (pooler) |
| `authenticator` statement_timeout | – | – | – | 8s | – |
| `anon` statement_timeout | – | – | – | 3s | – |
| `authenticated` statement_timeout | – | – | – | 8s | – |

Role configs of note (from `rolconfig`):
- `anon`: `statement_timeout=3s`
- `authenticated`: `statement_timeout=8s`
- `authenticator`: `session_preload_libraries=safeupdate, statement_timeout=8s, lock_timeout=8s`
- `postgres`: `search_path="$user", public, extensions` (bypasses RLS)
- `supabase_admin`: `search_path="$user", public, auth, extensions` (superuser, bypasses RLS)
- `service_role`: no rolconfig; `rolbypassrls = true` means RLS is skipped.

Built-in PG roles (`pg_read_all_data`, `pg_write_all_data`, etc.) exist but
are not granted to any NX role.

---

## 2. Table grant matrix (schema `public`)

76 base tables in `public` (plus the view `link_page_uploads_retention_expired`).
Zero tables exist in a dedicated `nx` schema — `\dn` confirms there is no
such schema in sandbox.

**Summary of direct grants to client-facing roles on `public.*`:**

| Grantee | Tables with any grant | SELECT | INSERT | UPDATE | DELETE |
|---|---|---|---|---|---|
| `anon` | **0** | 0 | 0 | 0 | 0 |
| `authenticated` | **0** | 0 | 0 | 0 | 0 |
| `service_role` | **77** (all tables + view) | 77 | 77 | 77 | 77 |
| `postgres` (owner) | 77 | 77 | 77 | 77 | 77 |

`anon` and `authenticated` have **no direct table grants** on `public.*`.
All client reads/writes go through PostgREST, which `SET ROLE`s to
`anon` / `authenticated` and relies on `USAGE` on the schema (granted via
Supabase default) plus RLS policies. This means an RLS-disabled table is
still not directly readable by `anon` / `authenticated` via PostgREST —
but it IS readable by `service_role` with no row filter.

### 2.1 RLS-enabled status per table

65 of 76 tables have RLS enabled. 11 tables **do NOT have RLS enabled**:

| Table | RLS | FORCE RLS | Notes |
|---|---|---|---|
| `email_otp_challenges` | **off** | off | OTP challenge records. No client grants, so only `service_role` (bypass) and `postgres` can read. Acceptable IF the app never exposes this via anon PostgREST and `service_role` is only used server-side. |
| `message_reactions` | **off** | off | Chat message reactions. **Likely defect** — chat tables around it all have RLS. |
| `nex_migration_log` | **off** | off | Migration ledger. Server-only. Acceptable by convention. |
| `nex_social_block` | **off** | off | NEX Social (migration 0059). **Likely defect.** |
| `nex_social_first_meeting_pref` | **off** | off | NEX Social. **Likely defect.** |
| `nex_social_invitation` | **off** | off | NEX Social. **Likely defect.** |
| `nex_social_profile` | **off** | off | NEX Social. **Likely defect.** |
| `nex_social_profile_intent` | **off** | off | NEX Social. **Likely defect.** |
| `nex_social_report` | **off** | off | NEX Social. **Likely defect.** |
| `payment_accounts` | **off** | off | Holds payment account descriptors. **Defect severity high** — owner-PII class. |
| `product_variants` | **off** | off | Joined to `products` (which does have RLS). If only joined server-side, lower risk. Check usage. |

FORCE RLS (`relforcerowsecurity = true`) is enabled on 23 tables. This
forces RLS evaluation even for the table owner, closing the "owner sees
everything" loophole. Tables with FORCE RLS include the entire
`work_orders*` family, `link_pages`, `link_page_entries`, `link_page_events`,
`live_*`, `hire_enquiries`, `project_reviews`, `quote_requests`,
`support_requests`, `user_private_contact`, `user_tier_events`. The 42
tables with RLS enabled but FORCE RLS off rely on the convention that
`postgres` (owner) is only touched by migrations, not runtime code.

### 2.2 Per-table service_role grant origin

All `service_role` grants trace to two migrations and Postgres defaults:

- **Migration `0045_grant_fix.sql`** explicitly grants
  `SELECT, INSERT, UPDATE, DELETE` to `service_role` on 12 legacy tables:
  `subscriptions, vault_items, vault_auth, vault_quotas, billing_events,
  entitlements, customers, purchases, policy_acceptances,
  entitlement_grants, door_knocker_campaigns, door_knocker_deliveries`.
  It also sets `ALTER DEFAULT PRIVILEGES … IN SCHEMA public GRANT … TO
  service_role`, which is why tables created by later migrations inherit
  `service_role` DML automatically.
- **Supabase project initialisation** grants `service_role` full DML on
  tables created directly on the managed platform (storage.objects etc.).

No migration file contains a `GRANT … TO anon` or `GRANT … TO authenticated`
for `public.*` tables. Verified via `grep -iE "grant\s+.*\s+to\s+(anon|authenticated)"` across all migrations — zero matches in `public.*` DDL.

---

## 3. RLS policy inventory

108 policies across 58 tables in `public`. Identity references are split
across two models (a known architectural tension):

- **`auth.uid()` model (Supabase JWT):** ~55 policies. Used by `users`,
  `customers`, `purchases`, `entitlements`, `entitlement_grants`,
  `subscriptions`, `policy_acceptances`, `sessions`, `products`,
  `link_pages`, `link_page_entries`, `link_page_uploads`, `conversations`,
  `messages`, `statuses`, `status_mentions`, `status_views`,
  `vault_auth`, `vault_items`, `vault_quotas`, `user_tier_events`,
  `door_knocker_campaigns`, `door_knocker_deliveries`, `error_log`.
- **`current_nex_user_id()` model (NX app-set GUC `nex.user_id`):** ~40 policies. Used by `hire_enquiries`, `quote_requests`, `work_orders*` family, `project_reviews`, `live_*` family, `user_private_contact`.
- **`is_hq_admin(auth.uid())` model (HQ admin gate):** used by `city_assets`, `city_environments`, `city_placements`, `city_streets`.

### 3.1 Policies grouped by table

Reported by `pg_policies.roles` column. `{public}` = policy applies to
any role (PostgREST sees it for both `anon` and `authenticated`);
`{authenticated}` = restricted to signed-in Supabase users.

**City (HQ-administered, some public read):**
- `city_assets` — 4 policies on `{authenticated}`: `city_assets_hq_{read,insert,update,delete}` all gated by `is_hq_admin(auth.uid())`. No public read.
- `city_environments` — 4 HQ policies + `city_environments_public_read` for `{public}` with `(is_published = true)`.
- `city_placements` — 4 HQ policies + `city_placements_public_read` for `{public}` gated by joined `city_environments.is_published`.
- `city_streets` — `{public}` `city_streets_hq_all` (gated by `is_hq_admin`) + `city_streets_public_read` `(is_published = true)`.

**Chat / messages:**
- `conversations` — `select/insert/update participant` on `{public}`, gated by `owner_user_id = auth.uid() OR visitor_user_id = auth.uid()`.
- `messages` — `select/insert/update participant` on `{public}`, joined to conversations via `auth.uid()`.
- `message_reactions` — **RLS disabled**. Policy inventory empty.

**Identity / billing:**
- `users` — `users_select_own`, `users_update_own` on `{public}` via `id = auth.uid()`.
- `customers`, `purchases`, `entitlements`, `entitlement_grants`, `policy_acceptances`, `subscriptions`, `sessions`, `user_tier_events`, `error_log` — all `_select_own` on `{public}` via `owner_id = auth.uid()::text` or equivalent. Writes go through `service_role`; no client INSERT/UPDATE/DELETE policies.
- `nex_registrations` — **no policies listed in `pg_policies`**, but RLS is enabled. This means all client access is denied; only `service_role` (RLS bypass) can read/write. Intentional if registration flow is server-mediated.

**Live feed (NX identity via `current_nex_user_id()`):**
- `live_posts` — 5 policies: `read_own`, `read_public`, `read_selected`, `insert_own`, `update_own` — all gated by `current_nex_user_id()` and block checks against `live_blocks`.
- `live_comments` — 3 policies with visibility guard via `live_posts_is_visible_to(post_id, current_nex_user_id())`.
- `live_connect_requests` — 4 policies; insert guarded against reverse blocks.
- `live_blocks`, `live_not_interested`, `live_reactions`, `live_reports`, `live_saves`, `live_tips`, `live_views` — uniformly self-scoped via `user_id = current_nex_user_id()`.

**Hire / quotes / work orders (NX identity):**
- `hire_enquiries` — `hire_enquiries_read_own` on `{public}`: customer OR creator matches `current_nex_user_id()`. FORCE RLS on.
- `quote_requests` — same pattern.
- `work_orders` — customer OR creator. All 9 child tables (`work_order_amendments`, `comments`, `deadline_history`, `evidence`, `outcomes`, `submissions`, `timeline_events`, `tips`, `updates`) have `_read_own` policies that join back through `work_orders` to check `current_nex_user_id()`.
- `project_reviews` — joined through `work_orders`.

**Vault (auth.uid()):**
- `vault_auth` — insert/select/update own on `owner_id = auth.uid()::text`.
- `vault_items` — insert/select/update/delete own.
- `vault_quotas` — select own.

**Statuses:**
- `statuses` — 5 policies (select own / selected / insert own / update own / delete own).
- `status_mentions`, `status_views` — two and four policies respectively, all scoped by `auth.uid()`.

**Link pages:**
- `link_pages` — `link_pages_public_read` for `{public}` gated by `(published = true)`. Owner writes not visible in `pg_policies` — writes route through server (`service_role`).
- `link_page_entries` — public read if parent page is published and `enabled = true`.
- `link_page_uploads` — owner CRUD on `{public}` via `owner_user_id = auth.uid()`.
- `link_page_events` — RLS on, FORCE RLS on, **zero policies** — write-only via `service_role`.

**Support / other:**
- `support_requests` — RLS on, FORCE RLS on, no policies visible here (server-mediated).
- `user_private_contact` — read self via `current_nex_user_id()`. FORCE RLS on.

### 3.2 Policy gaps worth flagging

- `live_tips` has only a SELECT policy. No INSERT/UPDATE/DELETE policy. Writes must go via `service_role`.
- `live_reports` has INSERT and SELECT but no UPDATE/DELETE — acceptable if moderation happens server-side.
- `work_orders` and all 9 child tables: **only SELECT** policies are defined. INSERT/UPDATE/DELETE must go through SECURITY DEFINER RPCs that call `current_nex_user_id()` themselves.
- `products`: full CRUD policies via `shop_user_id = auth.uid()` — the only table where a client can directly mutate via RLS rather than RPC.
- `conversations` and `messages`: clients can INSERT/UPDATE directly under `auth.uid()` gates (no RPC indirection required for basic chat writes).
- Tables with **RLS enabled but zero policies**: `nex_registrations`, `funnel_event`, `signin_event`, `page_view`, `hq_audit_events`, `hq_bootstrap_state`, `hq_bootstrap_tokens`, `hq_elevations`, `hq_operations`, `hq_role_grants`, `link_page_events`, `support_requests`. On these, `authenticated`/`anon` can read nothing; only `service_role` (bypass) touches them.

---

## 4. Function grant inventory (routines)

45 functions/procedures in `public` (`pg_proc` count). 90 EXECUTE grants
visible in `information_schema.routine_privileges`:

| Grantee | EXECUTE count | Notes |
|---|---|---|
| `PUBLIC` | 12 | Trigger functions + two utilities (see list below) |
| `postgres` | 45 | Owner, all routines |
| `service_role` | 45 | All routines, as granted by migrations 0042/0043 + default-privileges rule from 0045 |
| `anon` | **0** | No direct EXECUTE grants to `anon` |
| `authenticated` | **0** | No direct EXECUTE grants to `authenticated` |

### 4.1 Functions still exposed to PUBLIC

`PUBLIC` in Postgres means "every role", which through PostgREST includes
`anon` and `authenticated`. Each is reviewed below:

| Function | Likely caller | Exposure assessment |
|---|---|---|
| `current_nex_user_id()` | Used inside RLS policies | Reads a session GUC. Returns NULL if unset. Safe — reveals nothing the caller didn't set. |
| `is_hq_admin(uuid)` | Used inside RLS policies | Reads `hq_role_grants` with elevated rights. Boolean output. Acceptable leak surface — reveals only whether a given uuid has HQ role. |
| `live_posts_is_visible_to(uuid,text)` | RLS helper | Boolean. Used inside policy predicates. Low risk. |
| `city_environments_touch_updated_at()` | **Trigger function** | Trigger functions do not expose data through PostgREST; grant is cosmetic. |
| `city_streets_touch_updated_at()` | **Trigger function** | Same. |
| `hire_enquiries_block_snapshot_updates()` | **Trigger function** | Same. |
| `live_comments_pin_identity_fn()` | **Trigger function** | Same. |
| `live_connect_pin_identity_fn()` | **Trigger function** | Same. |
| `live_posts_pin_identity_fn()` | **Trigger function** | Same. |
| `live_views_pin_identity_fn()` | **Trigger function** | Same. |
| `messages_block_opener_kind_direct()` | **Trigger function** | Same. |
| `trg_subscriptions_derive()` | **Trigger function** | Same. |
| `work_orders_block_snapshot_updates()` | **Trigger function** | Same. |

**Assessment:** the 12 PUBLIC grants are 10 trigger functions (not
directly callable from clients — Postgres invokes them on `BEFORE`/`AFTER`
events) plus 2 RLS helpers (`current_nex_user_id`, `is_hq_admin`,
`live_posts_is_visible_to`). None of the 26 business RPCs locked down by
migration `0044_privilege_hardening.sql` are PUBLIC-accessible.

### 4.2 Explicit client-callable RPCs — none

There is **no function with `EXECUTE GRANT TO anon` or `EXECUTE GRANT TO authenticated`** anywhere in `public`. Business RPCs are strictly server-mediated under `service_role`.

This is tighter than Supabase default (which grants `PUBLIC` on
every function). Migrations 0042, 0043, 0044 methodically revoked
`PUBLIC` / `anon` / `authenticated` EXECUTE and re-granted to
`service_role` only.

Migration references:
- `0042_hq_send_as_managed.sql` — `hq_send_as_managed` explicit grant to `service_role`.
- `0043_chat_plane_rpcs.sql` — chat plane RPC explicit grants.
- `0044_privilege_hardening.sql` — retroactive revoke on 26 older SECURITY DEFINER functions.
- `0050_insert_message_dedup.sql` — `insert_message` explicit grant.
- `0060_rpc_search_path_extensions.sql` — sandbox-fix: pins `search_path` on RPCs.

---

## 5. Storage bucket policy inventory

### 5.1 Buckets

| Bucket | Public | MIME allowlist | Size limit | Purpose |
|---|---|---|---|---|
| `images` | **public** | none (NULL) | NULL | General images (user avatars, product images). |
| `link-page-library` | **public** | none (NULL) | NULL | NX-owned Link Page background library (97 assets, ref `docs/…/library_live_on_supabase`). |
| `vault-media` | private | none (NULL) | NULL | NX Vault (paid Photos/Videos). |
| `work-order-evidence` | private | none (NULL) | NULL | Work-order evidence uploads. |

No bucket has a `file_size_limit` or `allowed_mime_types` configured in
sandbox. This is a **hardening gap** — the app must enforce both at
write time in route handlers, because the database does not.

### 5.2 `storage.objects` policies (NX-authored)

Queried via `pg_policies WHERE schemaname='storage'`. Only **two** NX-authored
policies exist. Both are SELECT.

| Policy | Role | cmd | Effect |
|---|---|---|---|
| `vault_media_owner_read` | `{public}` | SELECT | `bucket_id = 'vault-media' AND auth.uid()::text = (storage.foldername(name))[1]` — owner reads own folder. |
| `work_order_evidence_read_participants` | `{public}` | SELECT | `bucket_id = 'work-order-evidence'` AND caller matches `work_orders.customer_user_id` or `creator_user_id` via `current_nex_user_id()`. |

**Implications:**
- Uploads, updates, and deletes to `vault-media` and `work-order-evidence`
  are **not** covered by client-facing policies. Writes must go through
  `service_role` (the Next.js server), not direct from the browser with a
  user JWT.
- `images` and `link-page-library` are public buckets — `anon` and
  `authenticated` can `SELECT` any object in either bucket via the URL
  pattern `storage/v1/object/public/<bucket>/<path>`. This is intended
  for Link Page library and product imagery.
- No policy restricts writes on the public buckets. On a standard
  Supabase setup, `anon` has `INSERT` DML on `storage.objects` at the
  table-grant layer (confirmed — see §5.3). Without storage INSERT
  policies, anon uploads are currently DENIED by RLS (default deny).
  Writes must happen via server with `service_role`.

### 5.3 Direct table grants on `storage.*`

| Grantee | Tables touched | Notes |
|---|---|---|
| `anon` | 9 tables (incl. `objects`, `buckets`, `buckets_analytics`, `buckets_vectors`, `iceberg_namespaces`, `iceberg_tables`, `s3_multipart_uploads`, `s3_multipart_uploads_parts`, `vector_indexes`) | Default Supabase posture. Full DML exists at the grant layer; RLS is the gatekeeper. |
| `authenticated` | Same 9 tables | Same. |
| `service_role` | All storage tables (17) | Bypasses RLS. |

This is Supabase's default, unchanged by NX migrations.

---

## 6. Production delta — known divergence

Known state of prod (`yhjbhovxzjpfsdktqenb`), recorded by the
workstream baseline: `service_role` has been **explicitly REVOKED** on
all 12 legacy tables originally granted by `0045_grant_fix.sql`. HEAD
probes under `service_role` return `42501 permission denied for table X`.

The sandbox state is the OPPOSITE. Migration `0045_grant_fix.sql` was
designed exactly to restore those grants after the same 42501 problem
was observed in prod, but in prod the grant was apparently revoked
again (or 0045 was never applied). The 12 tables below show
`service_role | SELECT|INSERT|UPDATE|DELETE` in sandbox:

| Table | Prod status (HEAD probe) | Sandbox grants | Delta |
|---|---|---|---|
| `subscriptions` | 42501 denied | service_role full DML | **Sandbox ≠ prod** |
| `vault_items` | 42501 denied | service_role full DML | **Sandbox ≠ prod** |
| `vault_auth` | 42501 denied | service_role full DML | **Sandbox ≠ prod** |
| `vault_quotas` | 42501 denied | service_role full DML | **Sandbox ≠ prod** |
| `billing_events` | 42501 denied | service_role full DML | **Sandbox ≠ prod** |
| `entitlements` | 42501 denied | service_role full DML | **Sandbox ≠ prod** |
| `customers` | 42501 denied | service_role full DML | **Sandbox ≠ prod** |
| `purchases` | 42501 denied | service_role full DML | **Sandbox ≠ prod** |
| `policy_acceptances` | 42501 denied | service_role full DML | **Sandbox ≠ prod** |
| `entitlement_grants` | 42501 denied | service_role full DML | **Sandbox ≠ prod** |
| `door_knocker_campaigns` | 42501 denied | service_role full DML | **Sandbox ≠ prod** |
| `door_knocker_deliveries` | 42501 denied | service_role full DML | **Sandbox ≠ prod** |

Secondary delta, unknown magnitude: every table created by migrations
0008 onward inherits `service_role` DML through the `ALTER DEFAULT
PRIVILEGES` rule in `0045_grant_fix.sql`. If 0045 was never applied to
prod (and prod was manually hardened), then prod is likely missing
`service_role` grants on a **larger set** than the 12 listed — every NX
table introduced after 0008 could also be 42501ing in prod. This has
not been verified end-to-end; owner decision is needed before assuming
0045's default-privileges rule holds in prod.

**The sandbox permission model does NOT match the production-hardened
posture. Before any production apply, a reconciliation decision is
needed.**

---

## 7. Owner decisions needed

Each is framed as a question with options, no recommendation.

### D-GM-1. `service_role` grants on the 12 legacy tables

Prod currently denies `service_role` on
`subscriptions, vault_items, vault_auth, vault_quotas, billing_events, entitlements, customers, purchases, policy_acceptances, entitlement_grants, door_knocker_campaigns, door_knocker_deliveries`.
The NX Next.js server cannot read or write these tables in prod today.

Options:

- **A.** Apply `0045_grant_fix.sql` in prod (restore `service_role` DML on the 12 tables + default privileges for future tables). Consequence: `admin()` client works; RLS policy is the sole authorisation check. Matches sandbox.
- **B.** Keep prod hardened and refactor the app to stop using `service_role` against the 12 tables (route all writes through signed-in Supabase sessions + RLS). Large code change; not currently possible for webhook flows (Stripe).
- **C.** Apply `0045_grant_fix.sql` but narrow it to SELECT-only for the 12 tables, keeping writes impossible from service_role. Webhook flows break.

### D-GM-2. `ALTER DEFAULT PRIVILEGES` for `public`

`0045_grant_fix.sql` installs a default-privileges rule so future tables
created by `postgres` inherit `service_role` DML. Prod may or may not
have this rule.

Options:

- **A.** Keep the default-privileges rule (inherit SR DML on new tables).
- **B.** Drop the rule — every new migration must explicitly GRANT to `service_role`, or suffer 42501 on first PostgREST hit. Matches the pattern prod is apparently already in.

### D-GM-3. Tables without RLS

11 tables have RLS disabled in sandbox: `email_otp_challenges,
message_reactions, nex_migration_log, nex_social_block,
nex_social_first_meeting_pref, nex_social_invitation, nex_social_profile,
nex_social_profile_intent, nex_social_report, payment_accounts,
product_variants`.

Because `anon`/`authenticated` have zero direct table grants on these,
PostgREST cannot read them today regardless of RLS. But if any future
grant is made (or the default-privileges rule fires incorrectly), these
tables would have no row-level protection.

Options:

- **A.** Enable RLS on all 11 (defence in depth) and author explicit
  `service_role`-only policies (or no policies + rely on bypass).
- **B.** Leave RLS off, accept the reliance on the zero-grant posture as
  the only gate.
- **C.** Audit each case: RLS only for the NEX Social family and
  `payment_accounts` / `message_reactions`; leave system tables
  (`nex_migration_log`) alone.

### D-GM-4. Storage bucket hardening

None of the 4 buckets have `file_size_limit` or `allowed_mime_types`
configured at the storage layer.

Options:

- **A.** Configure per-bucket limits (e.g. `vault-media` ≤ 500 MB, allow
  `image/*`, `video/*`; `work-order-evidence` ≤ 100 MB, allow
  `image/*`, `application/pdf`). Let Storage reject bad uploads before
  they hit the app.
- **B.** Keep null and enforce limits only in the Next.js route
  handlers. Less safe; relies on the server never bypassing the route
  helper.

### D-GM-5. PUBLIC EXECUTE on `is_hq_admin(uuid)`

`is_hq_admin(auth.uid())` is PUBLIC-executable. A caller can probe
whether any UUID is an HQ admin.

Options:

- **A.** Leave PUBLIC — required for RLS-time evaluation under `anon`
  sessions visiting HQ-gated tables. The information leak is minimal
  (you only learn if a UUID you supply is HQ).
- **B.** Revoke from `PUBLIC` and grant only to `anon`, `authenticated`,
  `service_role` — RLS still works, probing surface shrinks (still
  identical, strictly speaking, because `anon`/`authenticated` together
  == `PUBLIC` for Supabase clients).
- **C.** Replace the function with a SECURITY DEFINER variant that
  requires the caller uuid to equal `auth.uid()` — eliminates probing
  but breaks RLS policies that pass `auth.uid()` explicitly (they'd still
  work).

### D-GM-6. Policy gaps for RLS-on / zero-policy tables

`nex_registrations`, `funnel_event`, `signin_event`, `page_view`,
`hq_audit_events`, `hq_bootstrap_state`, `hq_bootstrap_tokens`,
`hq_elevations`, `hq_operations`, `hq_role_grants`, `link_page_events`,
`support_requests` have RLS on but zero policies (effective "deny to
client, allow to service_role bypass").

Options:

- **A.** Leave as is — implicit server-only model, documented here.
- **B.** Add explicit "deny all to client" policies for clarity (no
  functional change, but auditable in `pg_policies`).
- **C.** For `support_requests`, add an owner-read policy so users can
  inspect their own tickets client-side without an RPC.

### D-GM-7. Writes under `auth.uid()` vs `current_nex_user_id()`

Two identity models coexist. Chat, statuses, vault, products, users,
customers, link_pages, link_page_uploads use `auth.uid()`. Live feed,
hire, work orders, quotes, reviews, private contact use
`current_nex_user_id()`.

Options:

- **A.** Keep both (documented dual model). Server layer is responsible
  for `SET LOCAL nex.user_id` before every query for the NX-model tables.
  Miss the `SET` and RLS silently denies everything.
- **B.** Converge on `auth.uid()` for everything by replacing
  `current_nex_user_id()` with `auth.uid()` in 40 policies.
- **C.** Converge on `current_nex_user_id()` by deriving it from
  `auth.uid()` in a standard session hook and rewriting the 55 auth.uid()
  policies.

### D-GM-8. Migration 0044 apply status in prod

Sandbox has 0044 applied (no anon/authenticated EXECUTE on any
`public` RPC). Prod state unverified.

Options:

- **A.** Verify prod state with the query at the foot of 0044 and, if
  missing, apply.
- **B.** Assume prod is in the same hardened state and move on.

---

## Appendix A. Key data queries used to produce this manifest

```sql
-- Role inventory
SELECT rolname, rolsuper, rolcanlogin, rolbypassrls, rolconfig
  FROM pg_roles ORDER BY rolname;

-- Table grants (client-facing roles)
SELECT table_schema, table_name, grantee, privilege_type
  FROM information_schema.role_table_grants
 WHERE table_schema IN ('public','nx')
   AND grantee IN ('anon','authenticated','service_role','postgres')
 ORDER BY table_schema, table_name, grantee, privilege_type;

-- RLS enabled per table
SELECT n.nspname, c.relname, c.relrowsecurity, c.relforcerowsecurity
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
 WHERE n.nspname IN ('public','nx') AND c.relkind = 'r'
 ORDER BY n.nspname, c.relname;

-- Policies
SELECT schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
  FROM pg_policies
 WHERE schemaname IN ('public','nx','storage')
 ORDER BY schemaname, tablename, policyname;

-- Routine grants
SELECT routine_schema, routine_name, grantee, privilege_type
  FROM information_schema.routine_privileges
 WHERE routine_schema IN ('public','nx')
   AND grantee IN ('anon','authenticated','service_role','postgres','PUBLIC')
 ORDER BY routine_schema, routine_name, grantee;

-- Storage buckets
SELECT id, name, public, file_size_limit, allowed_mime_types
  FROM storage.buckets ORDER BY id;
```

## Appendix B. Migration files that define grants / revokes / policies

From `grep -iE '^\s*(GRANT|REVOKE)\s'` across `D:/nx/migrations/`:

- `0042_hq_send_as_managed.sql` — grants EXECUTE on `hq_send_as_managed` to service_role; revokes PUBLIC/anon/authenticated.
- `0043_chat_plane_rpcs.sql` — same pattern for chat RPCs.
- `0044_privilege_hardening.sql` — retroactive REVOKE on 26 SECURITY DEFINER functions (0003/0011/0015/0016/0017/0019/0021/0023/0025/0029); explicit GRANT to service_role.
- `0045_grant_fix.sql` — GRANT service_role DML on 12 legacy tables; sets `ALTER DEFAULT PRIVILEGES`.
- `0046_user_tier.sql`, `0047_live_feed_policies.sql`, `0048_nex_registrations_and_support_identity.sql`, `0049_session_version.sql`, `0050_insert_message_dedup.sql` — add policies + RPC EXECUTE grants on new tables.

Policy creation (`CREATE POLICY`) appears in virtually every feature migration
from 0001 onward; grep confirms ~108 `CREATE POLICY` statements across the
migration set, matching the 108 rows seen in `pg_policies`.

---

## Report summary for caller

- **NX tables without RLS enabled (likely defects):** 11
  (`email_otp_challenges`, `message_reactions`, `nex_migration_log`,
   `nex_social_block`, `nex_social_first_meeting_pref`,
   `nex_social_invitation`, `nex_social_profile`,
   `nex_social_profile_intent`, `nex_social_report`, `payment_accounts`,
   `product_variants`). Mitigated today only because `anon` /
   `authenticated` have zero direct table grants on `public.*` — if any
   future default-privileges rule or explicit grant changes that, these
   tables become unprotected.

- **Anon-accessible tables / functions that look questionable:**
  - No `public.*` table is `anon`-accessible at the grant layer. RLS is
    the only gate the clients see, and RLS policies exclude `anon` on
    every NX-introduced table.
  - Public storage buckets (`images`, `link-page-library`) expose every
    object to any `anon` caller. Intended, but worth naming in the
    launch checklist.
  - `is_hq_admin(uuid)` is PUBLIC-executable. It only returns a boolean
    but allows probing whether a supplied UUID is an HQ admin.
    Flagged under D-GM-5.
  - 12 functions are PUBLIC-executable; 10 are trigger functions (not
    callable via PostgREST) and the 2 remaining are `is_hq_admin` and
    `live_posts_is_visible_to` — both are boolean RLS helpers returning
    scalar data only.
  - Zero business RPCs are client-executable. Migration 0044 enforces
    this in the sandbox.

- **Production delta flagged:** sandbox grants `service_role` full DML
  on the 12 legacy tables via `0045_grant_fix.sql`. Prod currently
  denies `service_role` on the same 12 tables (42501). D-GM-1 captures
  the reconciliation decision required before any production apply.

<!-- END grant-manifest.md -->
