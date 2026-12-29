-- =====================================================================
-- Migration 0009 — Account preferences (Shop OFF, Status OFF, Enquiries, Visibility)
-- =====================================================================
-- Status: REVIEW ONLY. NOT APPLIED to any Supabase project.
--
-- Target project: yhjbhovxzjpfsdktqenb (canonical NX Supabase per
--                 CLAUDE.md § 8.a, sealed 2026-12-26). The ref
--                 ijvqdvsvwtwxzcqmoqit is nexapp's production project
--                 and is BLOCKED for NX.
--
-- Scope (owner sealed 2026-12-22, naming reconciled 2026-12-28):
--   Adds four owner-controlled preference fields to users to back
--   the Account Settings control centre (D:\nx). The canonical table
--   name is `users` per migration 0001; earlier revisions of this file
--   referenced `users` which does not exist in the canonical set.
--     - shop_enabled        : when false, public shop is "unavailable",
--                             listings are not discoverable, new enquiries
--                             are rejected. Existing conversations,
--                             listings, and messages are preserved.
--     - status_enabled      : when false, new status publishing is blocked
--                             and existing unexpired statuses are hidden
--                             from other users. Records are preserved.
--                             Owner still sees their own hidden statuses.
--     - accepts_enquiries   : when false, new enquiries are rejected even
--                             while the shop remains visible. Existing
--                             conversations are preserved.
--     - profile_visibility  : public  — anyone can view the profile page.
--                             contacts — only accepted contacts can view.
--                             hidden  — profile page returns 404.
--
-- Safe defaults preserving current behaviour:
--   shop_enabled        = true
--   status_enabled      = true
--   accepts_enquiries   = true
--   profile_visibility  = 'public'
--
-- Explicitly out of scope:
--   - localePref is NOT included (no runtime effect yet).
--   - Chat preferences remain device-local (no chat_prefs table).
--   - Account deactivation deferred (no deactivated_at here).
--
-- Three-layer billing doctrine preserved:
--   These fields are PROFILE PREFERENCES. They do NOT affect plan intent,
--   billing state, or entitlement. Turning Shop OFF does not cancel or
--   refund any subscription; turning it ON does not grant entitlement.
--
-- Forward-only: this migration ADDS. It does not drop or rename.
-- =====================================================================

begin;

-- =====================================================================
-- Part A — Preference columns on users
-- =====================================================================

alter table users
  add column if not exists shop_enabled        boolean not null default true;

alter table users
  add column if not exists status_enabled      boolean not null default true;

alter table users
  add column if not exists accepts_enquiries   boolean not null default true;

alter table users
  add column if not exists profile_visibility  text    not null default 'public';

-- Guard allowed values for profile_visibility.
alter table users
  drop constraint if exists users_profile_visibility_check;

alter table users
  add  constraint users_profile_visibility_check
  check (profile_visibility in ('public','contacts','hidden'));

-- =====================================================================
-- Part B — Indexes to support enforcement reads
-- =====================================================================
-- Directory and discovery surfaces filter on these fields. Partial
-- indexes keep them cheap for the common case (defaults).
-- =====================================================================

create index if not exists users_shop_disabled_idx
  on users (id)
  where shop_enabled = false;

create index if not exists users_status_disabled_idx
  on users (id)
  where status_enabled = false;

create index if not exists users_profile_visibility_idx
  on users (profile_visibility)
  where profile_visibility <> 'public';

-- =====================================================================
-- Part C — RLS (unchanged doctrine)
-- =====================================================================
-- users is already governed by its existing RLS posture. This
-- migration adds columns only; it does not alter or add policies.
-- Server routes use service_role and perform the server-side
-- authorisation check (visitor identity via nex_sid) before reading or
-- writing these fields. These fields are NEVER accepted from a
-- client-supplied userId — only from the authenticated visitor's own
-- record, via PATCH /api/profile.
-- =====================================================================

commit;

-- =====================================================================
-- OPERATIONAL NOTES (not enforced here)
--
-- Backfill:
--   Existing rows receive the safe defaults automatically. No data
--   migration is required. Current behaviour is preserved exactly:
--     - all existing shops remain enabled
--     - all existing statuses remain visible
--     - all existing profiles remain public
--     - all users continue to accept enquiries
--
-- Enforcement surfaces (code, not SQL):
--   - /[slug]                       : profile_visibility + shop_enabled
--   - /offers                       : shop_enabled + profile_visibility
--   - POST /api/messages            : shop_enabled + accepts_enquiries +
--                                     profile_visibility (first message
--                                     only; existing conversations flow)
--   - POST /api/statuses            : status_enabled (reject new)
--   - GET  /api/statuses            : status_enabled (hide from others)
--   - PATCH /api/profile            : the only mutator; visitor must own
--                                     the record.
--
-- Rollback:
--   Not required. These columns have safe defaults and are additive.
--   If a rollback were ever authorised, it would be a new forward-only
--   migration that stops reading them (never a column drop).
-- =====================================================================

-- END OF 0009_account_preferences.sql
