-- NEX migration 0006 ROLLBACK — RLS lockdown.
--
-- STATUS: AUTHORED, NOT APPLIED. Do not run without explicit owner authorisation.
--
-- Authored under Phase 1 authorisation (owner decision D3-A, sealed
-- 2027-01-02).
--
-- Reverses 0006_rls_lockdown.sql. 0006 performed two classes of change:
--   (a) `alter table X enable row level security` on 8 tables.
--   (b) `create policy …` for owner-scoped SELECT/INSERT/UPDATE/DELETE
--       across those tables.
--
-- This rollback drops every policy 0006 created AND disables RLS on
-- every table 0006 enabled it on. No schema objects (tables, columns,
-- indexes) are touched. No row data is touched.
--
-- SAFETY — this rollback is NON-DESTRUCTIVE for data but CHANGES THE
-- SECURITY POSTURE.
--   • After this runs, the eight tables below are no-RLS. On Supabase,
--     that combined with default grants could expose rows to any role
--     that HAS grants. Because 0044_privilege_hardening.sql revokes
--     anon/authenticated grants, exposure depends on whether 0044 has
--     been applied. On a live DB without 0044, anon/authenticated could
--     gain broad access after this rollback. Do NOT run this in a state
--     where 0044 has NOT been applied unless the deployment is already
--     isolated from client connections.
--   • No policy drops reference `storage.objects` — 0006 did not add
--     any storage.objects policies (those live in 0003 and 0023).
--   • Migrations 0022, 0044, 0047, 0053, 0055 also enable RLS on
--     additional tables — they are NOT affected by this rollback.

begin;

-- =====================================================================
-- 1. users
-- =====================================================================
drop policy if exists users_update_own on users;
drop policy if exists users_select_own on users;
alter table users disable row level security;

-- =====================================================================
-- 2. sessions
-- =====================================================================
drop policy if exists sessions_select_own on sessions;
alter table sessions disable row level security;

-- =====================================================================
-- 3. conversations
-- =====================================================================
drop policy if exists conversations_update_participant on conversations;
drop policy if exists conversations_insert_participant on conversations;
drop policy if exists conversations_select_participant on conversations;
alter table conversations disable row level security;

-- =====================================================================
-- 4. messages
-- =====================================================================
drop policy if exists messages_update_participant on messages;
drop policy if exists messages_insert_participant on messages;
drop policy if exists messages_select_participant on messages;
alter table messages disable row level security;

-- =====================================================================
-- 5. products
-- =====================================================================
drop policy if exists products_delete_own   on products;
drop policy if exists products_update_own   on products;
drop policy if exists products_insert_own   on products;
drop policy if exists products_select_own   on products;
drop policy if exists products_select_public on products;
alter table products disable row level security;

-- =====================================================================
-- 6. statuses
-- =====================================================================
drop policy if exists statuses_delete_own      on statuses;
drop policy if exists statuses_update_own      on statuses;
drop policy if exists statuses_insert_own      on statuses;
drop policy if exists statuses_select_selected on statuses;
drop policy if exists statuses_select_own      on statuses;
alter table statuses disable row level security;

-- =====================================================================
-- 7. status_views
-- =====================================================================
drop policy if exists status_views_update_self        on status_views;
drop policy if exists status_views_insert_self        on status_views;
drop policy if exists status_views_select_self        on status_views;
drop policy if exists status_views_select_status_owner on status_views;
alter table status_views disable row level security;

-- =====================================================================
-- 8. status_mentions
-- =====================================================================
drop policy if exists status_mentions_insert_status_owner on status_mentions;
drop policy if exists status_mentions_select_involved     on status_mentions;
alter table status_mentions disable row level security;

commit;

-- =====================================================================
-- Post-rollback assertion (manual):
--   select tablename, rowsecurity from pg_tables
--    where schemaname='public'
--      and tablename in ('users','sessions','conversations','messages',
--                        'products','statuses','status_views','status_mentions')
--    order by tablename;
--   -- rowsecurity expected false on all 8, unless another migration
--   -- (e.g. 0044 privilege_hardening or a later RLS add) is active.
-- =====================================================================
