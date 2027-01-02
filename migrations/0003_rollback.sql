-- NEX migration 0003 ROLLBACK — Vault + three-layer billing.
--
-- STATUS: AUTHORED, NOT APPLIED. Do not run without explicit owner authorisation.
--
-- Authored under Phase 1 authorisation (owner decision D3-A, sealed
-- 2027-01-02). 0003 is the HIGHEST-RISK migration in the foundational
-- set because it performs `drop table if exists subscriptions cascade`
-- against the 0001 legacy shape before recreating it in the
-- three-layer-billing shape. This rollback reverses the 0003 shape but
-- does NOT restore the 0001 legacy shape — if you need the 0001 shape
-- back, run this file then re-apply 0001's `subscriptions` DDL
-- separately.
--
-- Reverses 0003_vault.sql in dependency order:
--   1. Trigger + helper function (subscriptions_derive_entitlement,
--      trg_subscriptions_derive, derive_entitlement_for_owner).
--   2. Storage policy on storage.objects + bucket row.
--   3. RLS policies.
--   4. Tables (entitlements, billing_events, subscriptions,
--      vault_quotas, vault_auth, vault_items).
--
-- SAFETY — this rollback is DESTRUCTIVE.
--   • Drops every row of vault media metadata, vault auth (PIN hashes),
--     vault quotas, subscription state, billing audit events and
--     entitlement state.
--   • The actual storage-bucket OBJECTS (photo/video bytes) are NOT
--     touched by DROP statements on storage.objects — but the bucket
--     ROW is removed, which Supabase policy treats as making remaining
--     objects inaccessible. Evacuate objects to a side-bucket first on
--     any non-sandbox environment.
--   • `storage.buckets` DELETE uses `where id='vault-media'` — does not
--     touch other buckets.
--   • pgcrypto extension is NOT dropped (may be in use by other
--     migrations, e.g. 0040+ HQ ID generators).

begin;

-- 1. Trigger + functions ---------------------------------------------
drop trigger if exists subscriptions_derive_entitlement on subscriptions;
drop function if exists trg_subscriptions_derive();
drop function if exists derive_entitlement_for_owner(text);

-- 2. Storage policy + bucket row -------------------------------------
drop policy if exists vault_media_owner_read on storage.objects;
delete from storage.buckets where id = 'vault-media';

-- 3. RLS policies ----------------------------------------------------
drop policy if exists entitlements_select_own   on entitlements;
drop policy if exists vault_quotas_select_own   on vault_quotas;
drop policy if exists vault_auth_update_own     on vault_auth;
drop policy if exists vault_auth_insert_own     on vault_auth;
drop policy if exists vault_auth_select_own     on vault_auth;
drop policy if exists vault_items_delete_own    on vault_items;
drop policy if exists vault_items_update_own    on vault_items;
drop policy if exists vault_items_insert_own    on vault_items;
drop policy if exists vault_items_select_own    on vault_items;

-- RLS itself is left enabled when the tables are dropped (no-op); the
-- `alter table … disable row level security` calls would fail if issued
-- between DROP statements on dependent rows. Simpler: just drop the
-- tables. RLS state lives with the table.

-- 4. Tables ----------------------------------------------------------
-- Drop in reverse-dependency order. subscriptions has a trigger that we
-- already removed above, so the drop is now clean.
drop table if exists entitlements   cascade;
drop table if exists billing_events cascade;
drop table if exists subscriptions  cascade;
drop table if exists vault_quotas   cascade;
drop table if exists vault_auth     cascade;
drop table if exists vault_items    cascade;

commit;

-- =====================================================================
-- RESTORING THE 0001 LEGACY SUBSCRIPTIONS SHAPE (optional, manual):
-- If the deployment needs the 0001 shape back for any reason, run after
-- this rollback:
--   create table if not exists subscriptions (
--     user_id uuid primary key references users(id) on delete cascade,
--     plan_id text not null check (plan_id in ('free','uk_monthly','asia_monthly')),
--     market text check (market in ('UK','ASIA')),
--     status text not null check (status in ('active','none','expired','cancelled')),
--     renewed_at timestamptz,
--     expires_at timestamptz,
--     billing_active boolean not null default false
--   );
-- =====================================================================
