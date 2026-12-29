-- =====================================================================
-- Migration 0045 — service_role GRANT backfill for 0003/0004/0005 tables
-- =====================================================================
-- Status: REVIEW ONLY. NOT APPLIED. Target: yhjbhovxzjpfsdktqenb.
--
-- Context (2026-12-28 physical-DB verification):
--   Migrations 0003 (vault), 0004 (universal_billing) and 0005
--   (door_knocker) were applied to the canonical NX Supabase project at
--   some point in history. Every created table enabled RLS and defined
--   owner-scoped policies, but none of them issued explicit
--   `GRANT ... TO service_role`. The Supabase new-style secret-key role
--   (sb_secret_*) does not inherit a blanket bypass on custom DDL that
--   omits explicit grants: PostgREST calls against these tables return
--   `42501 permission denied for table X` even under service_role.
--
--   Affected tables (physically present, service_role denied):
--     subscriptions, vault_items, vault_auth, vault_quotas,
--     billing_events, entitlements,
--     customers, purchases, policy_acceptances, entitlement_grants,
--     door_knocker_campaigns, door_knocker_deliveries
--
--   Consequence today: the running `admin()` client in
--   `src/lib/server/supabase-admin.ts` cannot read or write any of them.
--   Vault PIN setup, billing event ingestion, Stripe webhook row
--   insertion, and door-knocker campaign reads all fail silently (or
--   return route-level errors that the app currently swallows). This
--   migration restores access without touching RLS policies.
--
-- Scope (owner-sealed 2026-12-28):
--   Grant a privilege set to the `service_role` Postgres role that
--   matches Supabase's default posture for tables created via the
--   dashboard. Grant USAGE on the schema and DML privileges on the
--   twelve tables above. No RLS policies are added, altered, or dropped
--   here. The server-layer entitlement check remains authoritative;
--   this migration only makes it possible for the server to run that
--   check against the real tables.
--
-- Two-tier persistence doctrine (owner-sealed 2026-12-28):
--   NX uses a two-tier persistence model. Paid-user data lives in
--   Supabase; free-user private chat data lives on the user's device.
--   The twelve tables below are paid/public-shared, so they are in the
--   Supabase tier. Private free-tier chat and media do NOT depend on
--   this migration.
--
-- Forward-only: this migration GRANTS. It does not drop or revoke.
-- =====================================================================

begin;

grant usage on schema public to service_role;

grant select, insert, update, delete on table public.subscriptions         to service_role;
grant select, insert, update, delete on table public.vault_items           to service_role;
grant select, insert, update, delete on table public.vault_auth            to service_role;
grant select, insert, update, delete on table public.vault_quotas          to service_role;
grant select, insert, update, delete on table public.billing_events        to service_role;
grant select, insert, update, delete on table public.entitlements          to service_role;
grant select, insert, update, delete on table public.customers             to service_role;
grant select, insert, update, delete on table public.purchases             to service_role;
grant select, insert, update, delete on table public.policy_acceptances    to service_role;
grant select, insert, update, delete on table public.entitlement_grants    to service_role;
grant select, insert, update, delete on table public.door_knocker_campaigns  to service_role;
grant select, insert, update, delete on table public.door_knocker_deliveries to service_role;

-- Sequences used by the created tables (for rows with surrogate ids).
-- Scoped to the public schema. Idempotent.
grant usage, select on all sequences in schema public to service_role;

-- Default privileges for NEW tables and sequences created in public going
-- forward — so later migrations do not need to repeat the grants manually.
-- Applies to objects created by the postgres role (the normal DDL owner).
alter default privileges in schema public
  grant select, insert, update, delete on tables to service_role;
alter default privileges in schema public
  grant usage, select                   on sequences to service_role;

commit;

-- =====================================================================
-- VERIFICATION (run after apply)
--
-- With service_role key:
--   GET /rest/v1/subscriptions?select=*&limit=0         -> []    (was 42501)
--   GET /rest/v1/vault_items?select=*&limit=0           -> []    (was 42501)
--   GET /rest/v1/door_knocker_campaigns?select=*&limit=0 -> []   (was 42501)
--
-- RLS posture on these tables is UNCHANGED. Anon callers still see
-- whatever their owner-scoped policy permits (nothing for anonymous
-- requests on any of the 12 tables).
--
-- No rollback required: this migration restores the default Supabase
-- grant posture for custom DDL. A revoke would break every paid user
-- feature and HQ reconciliation of the existing rows.
-- =====================================================================

-- END OF 0045_grant_fix.sql
