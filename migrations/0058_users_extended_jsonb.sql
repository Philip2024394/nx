-- NEX migration 0058 — users.extended jsonb column.
--
-- Closes the L-3 schema drift flagged in
-- docs/nx-launch-readiness-register.md §B-2: the NexUser application
-- type has grown to ~25 fields (phone, wordmark, tagline, occupation,
-- link_pages_* flags, etc.) while the `users` table from 0001 stores
-- only the 11 core identity + presence columns.
--
-- Decision: add a single `extended jsonb not null default '{}'` column
-- rather than one scalar column per field. Rationale:
--   - Ships the port in a single reversible migration.
--   - Avoids per-field serialisation casts in the adapter.
--   - Keeps core identity columns indexable and typed (slug unique,
--     state check, currency_pref, etc.) while letting profile-shape
--     fields evolve without further migrations.
--
-- If the owner later chooses scalar columns for any field, do so in a
-- subsequent migration: add the column, backfill from `extended ->> '...'`,
-- drop the jsonb key. The extended column stays as the catch-all tail.
--
-- NR-3 (RLS): existing users policies (0006_rls_lockdown.sql) apply to
-- the whole row including this column — no separate policy needed.

begin;

alter table users
  add column if not exists extended jsonb not null default '{}'::jsonb;

-- Sanity-check: the default survives explicit NULL in a patch.
-- `update users set extended = null` would violate the NOT NULL;
-- the adapter must never send a null, only `{}` or a populated object.

commit;
