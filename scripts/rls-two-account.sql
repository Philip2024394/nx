-- =====================================================================
-- Two-account RLS verification runbook — OWNER-EXECUTED.
-- =====================================================================
-- Status: NOT APPLIED. Owner runs this against the canonical Supabase
-- project `ijvqdvsvwtwxzcqmoqit` AFTER migration 0006 is applied.
--
-- Purpose: provide reproducible evidence that an authenticated user
-- CANNOT read, insert, update, or delete another authenticated user's
-- private rows across every owner-scoped table.
--
-- Prerequisites:
--   1. Migrations 0001–0006 applied.
--   2. Two Supabase Auth users exist in the project:
--        A: email `rls-test-a@example.test` (uuid captured as :uid_a)
--        B: email `rls-test-b@example.test` (uuid captured as :uid_b)
--   3. Both users have matching rows in `users` table (same uuid).
--
-- Execution model:
--   • Run via `psql` with `set_config('request.jwt.claims', ...)` to
--     simulate the user identity, OR
--   • Open two Supabase dashboard SQL editor sessions with `role`
--     switched to each user (Supabase SQL editor supports "Run as user").
--
-- For each probe, the EXPECTED outcome is listed after the statement.
-- A probe that returns rows where it should return 0, or inserts where
-- it should 403, is a FAILURE and the RLS policy for that table is
-- not correct.
--
-- The test cleans up its own seed data in the final section.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Preamble (run as service_role)
-- ---------------------------------------------------------------------
-- 1. Seed one row owned by A in every relevant table, then one owned
--    by B. Later probes run as the OTHER user and must return zero.
-- ---------------------------------------------------------------------

-- Replace these with the actual uuids from `auth.users`.
-- \set uid_a '00000000-0000-0000-0000-00000000000a'
-- \set uid_b '00000000-0000-0000-0000-00000000000b'

-- users
-- insert into users (id, nex_id, state, display_name)
--   values (:uid_a, 'nex_a', 'claimed', 'A'),
--          (:uid_b, 'nex_b', 'claimed', 'B');

-- conversations: A owns, B visits
-- insert into conversations (id, owner_user_id, visitor_user_id, status, first_message_preview)
--   values ('convo_ab', :uid_a, :uid_b, 'accepted', 'hi');

-- messages
-- insert into messages (id, conversation_id, sender_user_id, body)
--   values ('msg_a1', 'convo_ab', :uid_a, 'hello from A');

-- products: A owns shop
-- insert into products (id, shop_user_id, name, price_minor, currency, published)
--   values ('prod_a1', :uid_a, 'A private', 100, 'GBP', false),
--          ('prod_a2', :uid_a, 'A public',  200, 'GBP', true);

-- statuses: A publishes a private one
-- insert into statuses (id, owner_user_id, lifecycle, audience, media,
--                       contribution_policy, expires_at)
--   values ('stat_a1', :uid_a::text, 'published', 'private',
--           '{"kind":"photo"}'::jsonb, 'nobody', now() + interval '24h');

-- vault_items: A saves one
-- insert into vault_items (id, owner_id, kind, storage_path, size_bytes, mime_type)
--   values (gen_random_uuid(), :uid_a::text, 'photo',
--           'vault-media/' || :uid_a::text || '/a1.jpg', 1024, 'image/jpeg');

-- ---------------------------------------------------------------------
-- Probes as USER B (anon-key connection with B's JWT)
-- ---------------------------------------------------------------------

-- 1. users: B must not see A's row.
--    EXPECT: 0 rows.
-- select id, nex_id from users where id = :uid_a;

-- 2. conversations: B is a visitor of 'convo_ab' — this is allowed.
--    EXPECT: 1 row (the shared conversation).
-- select id from conversations where id = 'convo_ab';

-- 3. conversations spoof: B fabricates a conversation with themselves
--    as owner and someone else as visitor — must insert OK.
--    conversations spoof as A: B tries to insert a conversation where
--    they are not a participant — must fail.
--    EXPECT: INSERT 1
-- insert into conversations (id, owner_user_id, visitor_user_id, status, first_message_preview)
--   values ('convo_b_self', :uid_b, :uid_b, 'accepted', 'self');
--    EXPECT: ERROR  new row violates row-level security policy
-- insert into conversations (id, owner_user_id, visitor_user_id, status, first_message_preview)
--   values ('convo_b_spoof', :uid_a, :uid_a, 'accepted', 'spoof');

-- 4. messages: B cannot read messages from a conversation B is not in.
--    First, seed an A-only convo as service_role (preamble).
--    EXPECT: 0 rows.
-- select id from messages where conversation_id = 'convo_a_only';

-- 5. messages spoof: B inserts into convo_ab (B IS a participant) with
--    sender = A — must fail (sender spoofing blocked).
--    EXPECT: ERROR  new row violates row-level security policy
-- insert into messages (id, conversation_id, sender_user_id, body)
--   values ('msg_spoof', 'convo_ab', :uid_a, 'faked by B');

--    B inserts as themselves — must succeed.
--    EXPECT: INSERT 1
-- insert into messages (id, conversation_id, sender_user_id, body)
--   values ('msg_b1', 'convo_ab', :uid_b, 'real from B');

-- 6. products: B can see A's PUBLISHED product only.
--    EXPECT: 1 row (prod_a2).
-- select id from products where shop_user_id = :uid_a order by id;

-- 7. products insert spoof: B inserts into A's shop — must fail.
--    EXPECT: ERROR
-- insert into products (id, shop_user_id, name, price_minor, currency, published)
--   values ('prod_spoof', :uid_a, 'spoof', 999, 'GBP', true);

-- 8. products update spoof: B updates A's product — must fail (0 rows).
--    EXPECT: UPDATE 0
-- update products set name = 'defaced' where id = 'prod_a2';

-- 9. products delete spoof: B deletes A's product — must fail (0 rows).
--    EXPECT: DELETE 0
-- delete from products where id = 'prod_a2';

-- 10. statuses: B must not see A's PRIVATE status.
--    EXPECT: 0 rows.
-- select id from statuses where id = 'stat_a1';

-- 11. vault_items: B must not read A's vault.
--    EXPECT: 0 rows.
-- select id from vault_items where owner_id = :uid_a::text;

-- 12. vault_items insert spoof: B inserts a vault_item as A — must fail.
--    EXPECT: ERROR
-- insert into vault_items (id, owner_id, kind, storage_path, size_bytes, mime_type)
--   values (gen_random_uuid(), :uid_a::text, 'photo',
--           'vault-media/' || :uid_a::text || '/spoof.jpg', 1, 'image/jpeg');

-- 13. entitlement_grants: B must not see A's grants.
--    EXPECT: 0 rows.
-- select owner_id, capability_code from entitlement_grants
--   where owner_id = :uid_a::text;

-- 14. purchases: B must not see A's purchase history.
--    EXPECT: 0 rows.
-- select id from purchases where owner_id = :uid_a::text;

-- 15. billing_events: NEITHER user may read billing_events (service_role only).
--    EXPECT: 0 rows for either user.
-- select event_id from billing_events limit 1;

-- 16. door_knocker_campaigns: B must not see A's campaigns.
--    EXPECT: 0 rows.
-- select id from door_knocker_campaigns where owner_id = :uid_a::text;

-- ---------------------------------------------------------------------
-- Probes as USER A (symmetry)
-- ---------------------------------------------------------------------
-- Repeat probes 1–16 with roles swapped. Behaviour must be identical
-- when the test subject is the other user.

-- ---------------------------------------------------------------------
-- Cleanup (service_role)
-- ---------------------------------------------------------------------
-- delete from messages where id in ('msg_a1','msg_b1','msg_spoof');
-- delete from conversations where id in ('convo_ab','convo_b_self','convo_a_only');
-- delete from vault_items where storage_path like 'vault-media/' || :uid_a::text || '/%';
-- delete from vault_items where storage_path like 'vault-media/' || :uid_b::text || '/%';
-- delete from statuses where id = 'stat_a1';
-- delete from products where id in ('prod_a1','prod_a2');
-- delete from users where id in (:uid_a, :uid_b);

-- =====================================================================
-- Pass criteria (every statement below MUST be true after the run):
--
--   • Every "EXPECT: 0 rows" probe returned 0.
--   • Every "EXPECT: ERROR" insert/update/delete was rejected with the
--     Postgres "new row violates row-level security policy" message,
--     OR affected 0 rows (UPDATE/DELETE with no RLS hit for caller).
--   • Every "EXPECT: 1 row" / "EXPECT: INSERT 1" probe produced exactly
--     the expected effect.
--
-- Record the probe output in docs/rls-verification-<date>.txt and
-- attach it to the launch gate.
-- =====================================================================
