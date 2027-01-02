-- NEX migration 0022 ROLLBACK — Hire + Work Order RLS.
--
-- STATUS: AUTHORED, NOT APPLIED. Do not run without explicit owner authorisation.
--
-- Authored under Phase 1 authorisation (owner decision D3-A, sealed
-- 2027-01-02).
--
-- Reverses 0022_rls_hire_and_work_orders.sql. 0022 performed three
-- classes of change:
--   (a) `create or replace function current_nex_user_id()` —
--       session-GUC identity resolver used by every policy below.
--   (b) `alter table X enable row level security` + `force row level
--       security` on 14 tables (hire + work-order + contact + quote).
--   (c) `create policy X_read_own` (select-only) on each table.
--   (d) `create function messages_block_opener_kind_direct()` +
--       trigger on `messages` (defence-in-depth opener-kind guard).
--
-- This rollback drops (a), (b-policies), (c-force+enable) and (d) in
-- reverse order. No schema objects (tables, columns, indexes) are
-- touched. No row data is touched.
--
-- SAFETY — NON-DESTRUCTIVE for data; RLS posture is weakened.
--   • After this runs, the 14 tables below accept direct client
--     reads/writes only to the extent the grant layer permits
--     (0044_privilege_hardening revokes anon/authenticated grants;
--     if 0044 has been applied, exposure remains limited).
--   • `current_nex_user_id()` is dropped. If any OTHER migration or
--     RPC not in 0022 references it, it must be recreated first —
--     cross-check: grep `current_nex_user_id` across migrations/
--     before running. At 2027-01-02 it is ONLY used by 0022 policies
--     (+ the trigger added here).
--   • The messages opener-kind trigger is dropped. After rollback,
--     the RPC-only invariant for opener messages becomes purely a
--     server-side convention rather than DB-enforced. If the
--     create_hire_enquiry / activate_work_order RPCs are still live,
--     they continue to produce opener rows correctly; other code
--     paths become capable of producing opener-kind messages.

begin;

-- =====================================================================
-- 1. Messages opener-kind trigger + function
-- =====================================================================
drop trigger  if exists messages_block_opener_kind_direct_trg on messages;
drop function if exists messages_block_opener_kind_direct();

-- =====================================================================
-- 2. RLS policies + force/enable flags (reverse of authoring order)
-- =====================================================================

-- quote_requests
drop policy if exists quote_requests_read_own on quote_requests;
alter table quote_requests no force row level security;
alter table quote_requests disable row level security;

-- user_private_contact
drop policy if exists user_private_contact_read_self on user_private_contact;
alter table user_private_contact no force row level security;
alter table user_private_contact disable row level security;

-- work_order_tips
drop policy if exists work_order_tips_read_own on work_order_tips;
alter table work_order_tips no force row level security;
alter table work_order_tips disable row level security;

-- work_order_outcomes
drop policy if exists work_order_outcomes_read_own on work_order_outcomes;
alter table work_order_outcomes no force row level security;
alter table work_order_outcomes disable row level security;

-- work_order_timeline_events
drop policy if exists work_order_timeline_events_read_own on work_order_timeline_events;
alter table work_order_timeline_events no force row level security;
alter table work_order_timeline_events disable row level security;

-- work_order_deadline_history
drop policy if exists work_order_deadline_history_read_own on work_order_deadline_history;
alter table work_order_deadline_history no force row level security;
alter table work_order_deadline_history disable row level security;

-- work_order_amendments
drop policy if exists work_order_amendments_read_own on work_order_amendments;
alter table work_order_amendments no force row level security;
alter table work_order_amendments disable row level security;

-- work_order_submissions
drop policy if exists work_order_submissions_read_own on work_order_submissions;
alter table work_order_submissions no force row level security;
alter table work_order_submissions disable row level security;

-- work_order_comments
drop policy if exists work_order_comments_read_own on work_order_comments;
alter table work_order_comments no force row level security;
alter table work_order_comments disable row level security;

-- work_order_evidence
drop policy if exists work_order_evidence_read_own on work_order_evidence;
alter table work_order_evidence no force row level security;
alter table work_order_evidence disable row level security;

-- work_order_updates
drop policy if exists work_order_updates_read_own on work_order_updates;
alter table work_order_updates no force row level security;
alter table work_order_updates disable row level security;

-- work_orders
drop policy if exists work_orders_read_own on work_orders;
alter table work_orders no force row level security;
alter table work_orders disable row level security;

-- hire_enquiries
drop policy if exists hire_enquiries_read_own on hire_enquiries;
alter table hire_enquiries no force row level security;
alter table hire_enquiries disable row level security;

-- =====================================================================
-- 3. current_nex_user_id helper
-- =====================================================================
-- WARNING: only drop if no other migration/RPC references it. At time
-- of authoring (2027-01-02) every reference is within 0022 itself plus
-- downstream RLS policies in 0026 (project_reviews_rls) and chat RPCs
-- 0043/0050. If those are live, they will BREAK after this drop. Check
-- first:
--   select proname from pg_proc where proname = 'current_nex_user_id';
-- and then:
--   select routine_name from information_schema.routines
--    where routine_definition ilike '%current_nex_user_id%';
-- Only run the drop when the references are gone.

drop function if exists current_nex_user_id();

commit;

-- =====================================================================
-- Post-rollback assertion (manual):
--   select tablename, rowsecurity, forcerowsecurity from pg_tables
--    where schemaname='public'
--      and tablename in (
--        'hire_enquiries','work_orders','work_order_updates',
--        'work_order_evidence','work_order_comments',
--        'work_order_submissions','work_order_amendments',
--        'work_order_deadline_history','work_order_timeline_events',
--        'work_order_outcomes','work_order_tips',
--        'user_private_contact','quote_requests'
--      )
--    order by tablename;
--   -- rowsecurity and forcerowsecurity expected false on all 13.
-- =====================================================================
