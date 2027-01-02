-- NEX migration 0001 ROLLBACK — initial schema.
--
-- STATUS: AUTHORED, NOT APPLIED. Do not run without explicit owner authorisation.
--
-- Authored under Phase 1 authorisation (owner decision D3-A, sealed
-- 2027-01-02): the foundational migrations 0001, 0003, 0006 and 0022
-- must each ship with a paired rollback file before production apply.
--
-- Reverses 0001_init.sql in dependency order:
--   1. Index on messages (owned by messages; dropped implicitly by
--      DROP TABLE messages, but listed here for clarity).
--   2. Index on products (same).
--   3. messages  (FK → conversations, users)
--   4. conversations (FK → users)
--   5. sessions (FK → users)
--   6. products (FK → users)
--   7. subscriptions (FK → users) — **0003's replacement shape, if
--      0003 was applied after 0001, is what exists; 0003_rollback.sql
--      is the correct rollback for that shape. This file drops whichever
--      `subscriptions` table currently exists.**
--   8. users
--
-- SAFETY — this rollback is DESTRUCTIVE.
--   • Drops every row of user, session, conversation, message, product
--     and subscription data. There is no preservation step here.
--   • Do NOT run on production without a verified PITR snapshot or a
--     separately-authored copy-to-`legacy.*` reconciliation pass per the
--     legacy-table-reconciliation-plan (docs/production-readiness/).
--   • `DROP TABLE … CASCADE` is used to break the self-reference loop
--     (sessions → users, conversations → users, messages → conversations,
--     products → users, subscriptions → users). CASCADE is scoped by the
--     explicit table list below; it will NOT drop unrelated future tables
--     created in 0002+ — but if later migrations (0002_status, 0003_vault,
--     etc.) have been applied on top, this rollback alone is INSUFFICIENT
--     and leaves orphan FKs. Run those rollbacks first.
--
-- Prerequisite rollback order if later migrations are applied:
--   0060 → 0059 → … → 0002 → **this file** → 0001.
-- This file is safe to run standalone ONLY on a sandbox with nothing
-- above 0001 applied.

begin;

drop index if exists idx_products_shop;
drop index if exists idx_messages_convo_created;

drop table if exists messages cascade;
drop table if exists conversations cascade;
drop table if exists sessions cascade;
drop table if exists products cascade;
drop table if exists subscriptions cascade;
drop table if exists users cascade;

commit;

-- =====================================================================
-- Post-rollback assertion (manual):
--   select count(*) from pg_tables
--    where schemaname='public'
--      and tablename in ('users','sessions','conversations','messages',
--                        'products','subscriptions');
--   -- expect: 0
-- =====================================================================
