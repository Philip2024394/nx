-- =====================================================================
-- Migration 0049 ROLLBACK — session_version persistence
-- =====================================================================
-- Status: AUTHORED, NOT APPLIED. Owner approval required before apply.
--
-- Target project: yhjbhovxzjpfsdktqenb (canonical NX Supabase, PRODUCTION).
-- Author:   Claude Code, Stage 2 of Launch-1 Friends-Chat sequence.
-- Date:     2026-12-29
--
-- =====================================================================
-- ⚠  DESTRUCTIVE ROLLBACK — READ THIS BEFORE APPLYING  ⚠
-- =====================================================================
--
-- This rollback DROPS `users.session_version` and
-- `sessions.session_version`. Dropping those columns PERMANENTLY
-- DISCARDS every row's session-invalidation state:
--
--   1. Every `users.session_version` counter is lost. After the next
--      forward migration, users will restart at 0 and any revocations
--      that depended on a higher counter are UNDONE in the DB.
--
--   2. Every `sessions.session_version` stamp is lost. The read-gate
--      will treat ALL existing session rows as "stamped 0" after the
--      next forward migration. Sessions that SHOULD have been revoked
--      (because they carried a stamp lower than a bumped user counter)
--      WILL BE RE-ACCEPTED as valid.
--
-- Practical consequence
--   If this rollback runs AFTER a user has used /api/auth/signout-all
--   to revoke all their other sessions (or AFTER a /api/claim bump),
--   those previously-revoked cookies become live again if the user's
--   browser still holds them. Equivalent to re-opening the sign-out
--   window.
--
-- When it is safe to apply this rollback
--   • The forward migration 0049 has NOT yet taken effect in the
--     application layer (i.e. no bump has occurred against real rows
--     that were observing the new columns).
--   • OR the owner has consciously accepted the security regression
--     above as part of a controlled emergency rollback and has
--     separately rotated the HMAC cookie secret so every outstanding
--     session is invalidated by signature-mismatch, which achieves
--     the same practical effect as the lost sessionVersion state.
--
-- Prefer a partial, non-destructive rollback where possible
--   • To disable the feature without losing state, deploy a code
--     revert that stops reading session_version at the read-gate.
--     The columns can remain in the DB; the counters are preserved
--     for a later re-enable.
--
-- =====================================================================

BEGIN;

-- ---------------------------------------------------------------------
-- (2) Drop sessions.session_version
-- ---------------------------------------------------------------------
-- Column-level grants are dropped automatically with the column.

ALTER TABLE public.sessions
  DROP COLUMN IF EXISTS session_version;

-- ---------------------------------------------------------------------
-- (1) Drop users.session_version
-- ---------------------------------------------------------------------

ALTER TABLE public.users
  DROP COLUMN IF EXISTS session_version;

COMMIT;

-- =====================================================================
-- Post-rollback verification (operator responsibility)
-- =====================================================================
--
-- ----- (A) Columns are gone ---------------------------------------
--
--   SELECT  table_name,
--           column_name
--     FROM  information_schema.columns
--    WHERE  table_schema = 'public'
--      AND  table_name   IN ('users', 'sessions')
--      AND  column_name  = 'session_version';
--
--   Expected: zero rows.
--
-- ----- (B) RLS is untouched -------------------------------------
--
--   SELECT  c.relname AS table_name,
--           c.relrowsecurity AS rls_enabled
--     FROM  pg_class c
--     JOIN  pg_namespace n ON n.oid = c.relnamespace
--    WHERE  n.nspname = 'public'
--      AND  c.relname IN ('users', 'sessions');
--
--   Expected: rls_enabled = true for both (this rollback must NOT
--             have disturbed the 0006 policy set).
-- =====================================================================

-- END OF 0049_session_version_rollback.sql
