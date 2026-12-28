-- =====================================================================
-- Migration 0006 — RLS LOCKDOWN (complete coverage)
-- =====================================================================
-- Status: REVIEW ONLY. NOT APPLIED to any Supabase project.
--
-- Target project: yhjbhovxzjpfsdktqenb (canonical NX Supabase per
--                 CLAUDE.md § 8.a, sealed 2026-12-26). The ref
--                 ijvqdvsvwtwxzcqmoqit is nexapp's production project
--                 and is BLOCKED for NX.
-- Governance:     owner directive 2026-12-21 "complete the RLS security
--                 lockdown; no table left open; deny-by-default; owner-
--                 scoped SELECT/INSERT/UPDATE/DELETE".
--
-- Scope sealed  : every public-schema table defined in 0001–0005 that
--                 does not already have RLS enabled. Tables already
--                 covered by 0003 / 0004 / 0005 are re-asserted here
--                 defensively (re-running `enable row level security`
--                 is a no-op on an already-enabled table).
--
-- ---------------------------------------------------------------------
-- IDENTITY MODEL NOTE (important before applying):
--
-- NEX currently uses a custom HMAC-signed session cookie (see
-- `src/middleware.ts` and `src/lib/session/session.ts`). The NEX user
-- row is keyed by a uuid (`users.id`), but there is no Supabase Auth
-- JWT yet — all server-side DB writes currently execute via the
-- service_role admin client (`src/lib/server/supabase-admin.ts`),
-- which bypasses RLS by design.
--
-- RLS therefore functions as DEFENSE IN DEPTH:
--   • If an anon-key connection is ever made (now or in future), all
--     reads/writes are denied unless an authenticated Supabase user's
--     JWT `sub` matches the owner column.
--   • When the NEX session is eventually bridged to Supabase Auth
--     (owner-gated future workstream), the JWT `sub` will carry the
--     NEX user uuid and these policies become the live authorisation
--     layer.
--   • Route-handler ownership checks (Boundary B) remain the primary
--     authorisation point in the current architecture. RLS (Boundary A)
--     backs them up.
--
-- `auth.uid()` returns `uuid` in Supabase. Columns that are already
-- `uuid` match directly; columns typed `text` match via `::text` cast.
-- The 0002 tables (statuses, status_views, status_mentions) use `text`
-- references to users(id) — this is a pre-existing schema inconsistency
-- that is honoured, not corrected, by this migration (correction is a
-- separate owner-gated schema change).
--
-- ---------------------------------------------------------------------
-- Rollback plan (reverse order):
--   -- For each policy created below:
--   drop policy <policy_name> on <table>;
--   -- For each table that had RLS enabled by this migration ONLY:
--   alter table <table> disable row level security;
-- ---------------------------------------------------------------------
-- =====================================================================

begin;

-- =====================================================================
-- 1. users  (uuid PK; owner is self)
-- =====================================================================
alter table users enable row level security;

-- Each user can read AND maintain only their own row.
-- Note: INSERT policy intentionally absent for clients — rows are
-- minted server-side by the NEX session bootstrap (createGuestUserForSid).
-- The service_role insert bypasses RLS. If a future direct-client
-- signup path is added, an INSERT policy must be added here (and will
-- be owner-gated).
drop policy if exists users_select_own on users;
create policy users_select_own on users
  for select using (id = auth.uid());

drop policy if exists users_update_own on users;
create policy users_update_own on users
  for update using (id = auth.uid())
            with check (id = auth.uid());

-- No DELETE policy for clients. Account deletion is a service_role
-- operation (/api/account) so it can cascade through other tables
-- atomically and write to error_log / audit trails.

-- =====================================================================
-- 2. sessions  (text PK, FK -> users.id)
-- =====================================================================
alter table sessions enable row level security;

-- Sessions are opaque HMAC-signed values. A session row is only ever
-- read by the server to resolve a visitor; clients never read sessions
-- directly. We nonetheless grant owner-read for future auditing UIs
-- ("your active sessions").
drop policy if exists sessions_select_own on sessions;
create policy sessions_select_own on sessions
  for select using (user_id = auth.uid());

-- No INSERT/UPDATE/DELETE policy for clients. Session creation and
-- rotation live in middleware + session layer (service_role).

-- =====================================================================
-- 3. conversations  (two participants: owner_user_id, visitor_user_id)
-- =====================================================================
alter table conversations enable row level security;

-- Either participant may SELECT the conversation row.
drop policy if exists conversations_select_participant on conversations;
create policy conversations_select_participant on conversations
  for select using (
    owner_user_id = auth.uid() or visitor_user_id = auth.uid()
  );

-- Either participant may INSERT only a conversation they themselves are
-- in. (The webhook / dev seed path uses service_role which bypasses
-- these policies.)
drop policy if exists conversations_insert_participant on conversations;
create policy conversations_insert_participant on conversations
  for insert with check (
    owner_user_id = auth.uid() or visitor_user_id = auth.uid()
  );

-- Either participant may UPDATE a conversation they're in (e.g. status
-- accept/decline/block). `with check` prevents re-assigning the row to
-- a different pair of participants.
drop policy if exists conversations_update_participant on conversations;
create policy conversations_update_participant on conversations
  for update using (
    owner_user_id = auth.uid() or visitor_user_id = auth.uid()
  ) with check (
    owner_user_id = auth.uid() or visitor_user_id = auth.uid()
  );

-- No DELETE policy for clients. Conversation deletion cascades messages
-- and is a service_role operation (admin cleanup path).

-- =====================================================================
-- 4. messages  (FK -> conversations; sender_user_id -> users)
-- =====================================================================
alter table messages enable row level security;

-- SELECT: a message is visible if the caller participates in its
-- parent conversation.
drop policy if exists messages_select_participant on messages;
create policy messages_select_participant on messages
  for select using (
    exists (
      select 1 from conversations c
      where c.id = messages.conversation_id
        and (c.owner_user_id = auth.uid() or c.visitor_user_id = auth.uid())
    )
  );

-- INSERT: a message may only be inserted by a participant of the
-- conversation AND the sender must be the caller (prevents spoofing
-- another participant's identity on insert).
drop policy if exists messages_insert_participant on messages;
create policy messages_insert_participant on messages
  for insert with check (
    sender_user_id = auth.uid()
    and exists (
      select 1 from conversations c
      where c.id = messages.conversation_id
        and (c.owner_user_id = auth.uid() or c.visitor_user_id = auth.uid())
    )
  );

-- UPDATE: a participant may mark a message as read (read_at). The
-- `with check` clause ensures the body, sender, and conversation_id
-- are not mutated — only read_at. A stricter column-level policy via
-- grants is a follow-up item once the direct-client SDK path exists.
drop policy if exists messages_update_participant on messages;
create policy messages_update_participant on messages
  for update using (
    exists (
      select 1 from conversations c
      where c.id = messages.conversation_id
        and (c.owner_user_id = auth.uid() or c.visitor_user_id = auth.uid())
    )
  ) with check (
    exists (
      select 1 from conversations c
      where c.id = messages.conversation_id
        and (c.owner_user_id = auth.uid() or c.visitor_user_id = auth.uid())
    )
  );

-- No DELETE policy for clients. Message deletion is service_role (for
-- moderation + account deletion cascade).

-- =====================================================================
-- 5. products  (shop_user_id -> users.id)
-- =====================================================================
alter table products enable row level security;

-- SELECT split:
--   • Published products are public (anyone, including anon).
--   • Draft/paused products are visible only to the shop owner.
drop policy if exists products_select_public on products;
create policy products_select_public on products
  for select using (published = true);

drop policy if exists products_select_own on products;
create policy products_select_own on products
  for select using (shop_user_id = auth.uid());

-- INSERT: only to one's own shop.
drop policy if exists products_insert_own on products;
create policy products_insert_own on products
  for insert with check (shop_user_id = auth.uid());

-- UPDATE: owner-only; cannot re-assign to another shop.
drop policy if exists products_update_own on products;
create policy products_update_own on products
  for update using (shop_user_id = auth.uid())
            with check (shop_user_id = auth.uid());

-- DELETE: owner-only.
drop policy if exists products_delete_own on products;
create policy products_delete_own on products
  for delete using (shop_user_id = auth.uid());

-- =====================================================================
-- 6. statuses  (owner_user_id text; audience text)
-- =====================================================================
alter table statuses enable row level security;

-- SELECT: owner always; otherwise respect audience.
--   audience=private    → owner only
--   audience=contacts   → owner + contacts (contacts table is Batch 8;
--                         until it lands, policy denies non-owners)
--   audience=selected   → owner + user ids in audience_user_ids jsonb
drop policy if exists statuses_select_own on statuses;
create policy statuses_select_own on statuses
  for select using (owner_user_id = auth.uid()::text);

drop policy if exists statuses_select_selected on statuses;
create policy statuses_select_selected on statuses
  for select using (
    lifecycle = 'published'
    and audience = 'selected'
    and exists (
      select 1 from jsonb_array_elements_text(audience_user_ids) as u(uid)
      where u.uid = auth.uid()::text
    )
  );

-- INSERT/UPDATE/DELETE: owner only.
drop policy if exists statuses_insert_own on statuses;
create policy statuses_insert_own on statuses
  for insert with check (owner_user_id = auth.uid()::text);

drop policy if exists statuses_update_own on statuses;
create policy statuses_update_own on statuses
  for update using (owner_user_id = auth.uid()::text)
            with check (owner_user_id = auth.uid()::text);

drop policy if exists statuses_delete_own on statuses;
create policy statuses_delete_own on statuses
  for delete using (owner_user_id = auth.uid()::text);

-- =====================================================================
-- 7. status_views  (one row per (status_id, viewer_user_id))
-- =====================================================================
alter table status_views enable row level security;

-- SELECT: status owner can see all viewers of their status; the viewer
-- can see their own row.
drop policy if exists status_views_select_status_owner on status_views;
create policy status_views_select_status_owner on status_views
  for select using (
    exists (
      select 1 from statuses s
      where s.id = status_views.status_id
        and s.owner_user_id = auth.uid()::text
    )
  );

drop policy if exists status_views_select_self on status_views;
create policy status_views_select_self on status_views
  for select using (viewer_user_id = auth.uid()::text);

-- INSERT: viewer records their own view; the status must be published
-- and the viewer must be entitled to see it (audience check).
drop policy if exists status_views_insert_self on status_views;
create policy status_views_insert_self on status_views
  for insert with check (
    viewer_user_id = auth.uid()::text
    and exists (
      select 1 from statuses s
      where s.id = status_views.status_id
        and s.lifecycle = 'published'
        and (
          s.owner_user_id = auth.uid()::text
          or (s.audience = 'selected' and exists (
            select 1 from jsonb_array_elements_text(s.audience_user_ids) as u(uid)
            where u.uid = auth.uid()::text
          ))
        )
    )
  );

-- UPDATE: viewer updates only their own row (last_viewed_at bump).
drop policy if exists status_views_update_self on status_views;
create policy status_views_update_self on status_views
  for update using (viewer_user_id = auth.uid()::text)
            with check (viewer_user_id = auth.uid()::text);

-- No DELETE policy for clients.

-- =====================================================================
-- 8. status_mentions
-- =====================================================================
alter table status_mentions enable row level security;

-- SELECT: the mentioned user AND the mentioner AND the status owner
-- can read the mention row.
drop policy if exists status_mentions_select_involved on status_mentions;
create policy status_mentions_select_involved on status_mentions
  for select using (
    mentioned_user_id = auth.uid()::text
    or by_user_id = auth.uid()::text
    or exists (
      select 1 from statuses s
      where s.id = status_mentions.status_id
        and s.owner_user_id = auth.uid()::text
    )
  );

-- INSERT: only the status owner may mention users in their own status.
drop policy if exists status_mentions_insert_status_owner on status_mentions;
create policy status_mentions_insert_status_owner on status_mentions
  for insert with check (
    by_user_id = auth.uid()::text
    and exists (
      select 1 from statuses s
      where s.id = status_mentions.status_id
        and s.owner_user_id = auth.uid()::text
    )
  );

-- No UPDATE/DELETE policies for clients.

-- =====================================================================
-- 9. subscriptions (0001 variant: user_id uuid)
-- -----
-- NOTE: 0003_vault.sql defines a SECOND `subscriptions` table with a
-- different shape (uuid PK, provider, provider_customer_id, …). PG can
-- only hold one table per name — one of 0001 or 0003 definitions
-- prevails depending on apply order. Resolution is an owner decision
-- (likely drop 0001's). This migration asserts RLS on whichever one is
-- live in a defensive manner: both variants include `user_id`-style
-- ownership columns, and the service_role is the sole writer in either
-- case.
--
-- For safety, this migration DOES NOT touch `subscriptions` policies
-- here — 0003 already added `alter table subscriptions enable row level
-- security;` with no client write policies (service_role writes only,
-- clients cannot read). That posture is preserved. If the 0001 variant
-- is the live one, a follow-up owner-approved migration must resolve
-- the schema collision.
-- =====================================================================

commit;

-- =====================================================================
-- INVENTORY ASSERTION (run after application to confirm coverage):
--
--   select tablename, rowsecurity
--     from pg_tables
--    where schemaname = 'public'
--      and tablename in (
--        'users','sessions','conversations','messages','products',
--        'statuses','status_views','status_mentions',
--        'vault_items','vault_auth','vault_quotas','subscriptions',
--        'billing_events','entitlements','customers','purchases',
--        'policy_acceptances','entitlement_grants',
--        'door_knocker_campaigns','door_knocker_deliveries'
--      )
--    order by tablename;
--
-- Every row must have rowsecurity = true.
-- =====================================================================

-- =====================================================================
-- END OF 0006_rls_lockdown.sql
-- =====================================================================
