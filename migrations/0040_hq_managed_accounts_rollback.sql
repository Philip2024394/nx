-- =====================================================================
-- Migration 0040 ROLLBACK — HQ Managed Accounts (REVIEW ONLY)
-- =====================================================================
-- Status: REVIEW ONLY. NOT APPLIED to any Supabase project.
-- Prepared under owner-sealed G authorisation (2026-12-28).
--
-- Reverses `migrations/0040_hq_managed_accounts.sql`. Intended for
-- post-incident rollback after a scheduled apply + verification window
-- that the owner has terminated. It MUST NOT be applied as part of a
-- normal workflow — see the destructive-data notice below.
--
-- ---------------------------------------------------------------------
-- DESTRUCTIVE DATA NOTICE
-- ---------------------------------------------------------------------
-- 0040 adds six columns to `users` (managed_by_hq, account_owner,
-- hq_managed_at, hq_last_actor_nex_id, hq_suspended_at,
-- hq_suspension_reason) and two columns to `products` (soft_deleted_at,
-- purged_at). Applying this rollback DROPS those columns. Any data
-- written to them between 0040's apply and this rollback's apply will be
-- PERMANENTLY DELETED. In particular:
--
--   • HQ ownership metadata for the 20 managed accounts is lost. The
--     application layer (src/lib/hq/accounts/*) will no longer be able
--     to distinguish HQ-managed from user-authored accounts after
--     restart, and will re-seed on next allowed boot if the D-1 gate
--     resolves to ALLOW (see src/lib/hq/accounts/seed-gate.ts).
--   • Product soft-delete history is lost. Products previously
--     soft-deleted will either (a) revert to visible if the application
--     treats a missing soft_deleted_at as "not deleted", or (b) remain
--     in whatever state the app layer coerces them to. Verify the
--     app-layer behaviour BEFORE applying this rollback.
--   • `hq_suspended_at` / `hq_suspension_reason` evidence is lost. If
--     the suspensions themselves are needed for compliance evidence,
--     export the rows to a static archive BEFORE running this file.
--
-- There is no safe `IF EXISTS DROP COLUMN ... USING` migration that
-- preserves these values; Postgres does not support column-drop-with-
-- rename-to-archive in a single statement. Export via pg_dump first.
-- =====================================================================

begin;

-- REVIEW ONLY — do not apply without owner authorisation naming this file.
-- Reverse the partial index on managed_by_hq.
DROP INDEX IF EXISTS idx_users_managed_by_hq;

-- REVIEW ONLY — do not apply without owner authorisation naming this file.
-- Reverse the partial index on products(soft_deleted_at IS NULL).
DROP INDEX IF EXISTS idx_products_active;

-- REVIEW ONLY — do not apply without owner authorisation naming this file.
-- DESTRUCTIVE: drops the six HQ ownership columns from users.
ALTER TABLE users
  DROP COLUMN IF EXISTS managed_by_hq,
  DROP COLUMN IF EXISTS account_owner,
  DROP COLUMN IF EXISTS hq_managed_at,
  DROP COLUMN IF EXISTS hq_last_actor_nex_id,
  DROP COLUMN IF EXISTS hq_suspended_at,
  DROP COLUMN IF EXISTS hq_suspension_reason;

-- REVIEW ONLY — do not apply without owner authorisation naming this file.
-- DESTRUCTIVE: drops the two product lifecycle columns.
ALTER TABLE products
  DROP COLUMN IF EXISTS soft_deleted_at,
  DROP COLUMN IF EXISTS purged_at;

commit;

-- =====================================================================
-- Post-rollback application-layer checks (operator responsibility):
--
--   1. Restart the Next runtime so `src/lib/data/store.ts` reloads
--      without the HQ ownership shape. The JSON authoritative store
--      (data/store.json) retains its own copies of these fields on the
--      20 managed accounts — this rollback affects ONLY the Supabase
--      mirror.
--   2. Confirm the HQ nav + /hq/accounts list continues to render. The
--      list reads from the JSON store, which is unaffected.
--   3. If `applyHqSeedOnBoot` runs on next boot (gate = ALLOW), it will
--      re-stamp managedByHq / accountOwner in-process; the Supabase
--      mirror will remain unmapped until 0040 is re-applied.
-- =====================================================================

-- END OF 0040_hq_managed_accounts_rollback.sql
