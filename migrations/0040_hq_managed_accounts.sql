-- REVIEW ONLY — do not apply without owner authorisation naming this file.
-- Migration 0040 — HQ Managed Accounts (owner-sealed 2026-12-28)
--
-- Promotes the HQ Managed Accounts fields into the users table, adds a
-- soft-suspend trail, and the soft-delete / purge columns on products
-- (the Link Page + Shop paths rely on these when the Supabase gate is
-- cleared; today the authoritative store is data/store.json). Every
-- statement below is prefixed with the REVIEW ONLY marker per
-- src/lib/data/store.ts ARCHITECTURAL NOTE.

-- REVIEW ONLY — do not apply without owner authorisation naming this file.
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS managed_by_hq boolean NOT NULL DEFAULT false;

-- REVIEW ONLY — do not apply without owner authorisation naming this file.
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS account_owner text NOT NULL DEFAULT 'user'
    CHECK (account_owner IN ('user', 'hq'));

-- REVIEW ONLY — do not apply without owner authorisation naming this file.
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS hq_managed_at timestamptz NULL;

-- REVIEW ONLY — do not apply without owner authorisation naming this file.
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS hq_last_actor_nex_id text NULL;

-- REVIEW ONLY — do not apply without owner authorisation naming this file.
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS hq_suspended_at timestamptz NULL;

-- REVIEW ONLY — do not apply without owner authorisation naming this file.
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS hq_suspension_reason text NULL;

-- REVIEW ONLY — do not apply without owner authorisation naming this file.
-- Index used by the HQ Accounts list view and target enforcement.
CREATE INDEX IF NOT EXISTS idx_users_managed_by_hq
  ON users (managed_by_hq)
  WHERE managed_by_hq IS TRUE;

-- REVIEW ONLY — do not apply without owner authorisation naming this file.
ALTER TABLE products
  ADD COLUMN IF NOT EXISTS soft_deleted_at timestamptz NULL;

-- REVIEW ONLY — do not apply without owner authorisation naming this file.
ALTER TABLE products
  ADD COLUMN IF NOT EXISTS purged_at timestamptz NULL;

-- REVIEW ONLY — do not apply without owner authorisation naming this file.
CREATE INDEX IF NOT EXISTS idx_products_active
  ON products (shop_user_id)
  WHERE soft_deleted_at IS NULL;

-- REVIEW ONLY — do not apply without owner authorisation naming this file.
-- The HQ Managed Accounts suite writes audit events through the existing
-- hq_audit_events table — no schema change required beyond extending the
-- action enum. That extension is handled in-application via
-- src/lib/hq/audit/events.ts; the DB-side AUDIT_ACTIONS CHECK (if any)
-- MUST be re-synced from AUDIT_ACTIONS before this migration is applied.
