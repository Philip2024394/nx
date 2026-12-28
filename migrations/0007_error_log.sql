-- =====================================================================
-- Migration 0007 — NEX HQ Error Log
-- =====================================================================
-- Status: REVIEW ONLY. NOT APPLIED to any Supabase project.
--
-- Target project: yhjbhovxzjpfsdktqenb (canonical NX Supabase per
--                 CLAUDE.md § 8.a, sealed 2026-12-26). The ref
--                 ijvqdvsvwtwxzcqmoqit is nexapp's production project
--                 and is BLOCKED for NX.
-- Governance:     owner directive 2026-12-21 "Error Handling and HQ
--                 Logger — server-side error logging to a dedicated
--                 Supabase error table".
--
-- Scope sealed  : one table `error_log`, append-only, service_role
--                 write, owner-scoped SELECT (for the future HQ
--                 console), plus an admin role read via service_role.
--
-- Three-layer separation preserved:
--   • error_log is NOT in the billing layer.
--   • Owner identifier is recorded when known for correlation; errors
--     without an identified owner (e.g. middleware crashes before
--     session resolve) record NULL owner.
--
-- PII posture:
--   • NEVER store full request bodies.
--   • NEVER store headers that may contain secrets (Authorization,
--     Stripe-Signature, Cookie). The application-layer redactor in
--     `src/lib/server/error-logger.ts` enforces this; the DB column
--     is a `jsonb` kept intentionally free so new metadata fields
--     (correlation_id, route, http_status, error_code, redacted_ctx)
--     can be added without migration.
-- =====================================================================

begin;

create table if not exists error_log (
  id              uuid        primary key default gen_random_uuid(),
  correlation_id  text        not null,
  occurred_at     timestamptz not null default now(),
  owner_id        text,                        -- NULL when caller is unauthenticated
  route           text,                        -- '/api/products' etc.
  http_method     text,                        -- 'GET'|'POST'|'PATCH'|'DELETE'
  http_status     int,                         -- the status returned
  error_code      text,                        -- machine-readable, e.g. 'shop_in_grace'
  error_message   text,                        -- short human line (already redacted)
  severity        text not null default 'error'
                  check (severity in ('info','warn','error','fatal')),
  context         jsonb not null default '{}'::jsonb,
                  -- caller must redact PII/secrets before insert
  stack_fingerprint text,
                  -- SHA-256 of normalised stack (no line nums/paths) for
                  -- duplicate grouping without storing the raw stack
  user_agent_fp   text,
                  -- SHA-256 of user-agent (not raw UA)
  ip_fingerprint  text
                  -- SHA-256 of IP + daily rotating salt
);

create index if not exists error_log_occurred_idx
  on error_log (occurred_at desc);

create index if not exists error_log_owner_idx
  on error_log (owner_id, occurred_at desc)
  where owner_id is not null;

create index if not exists error_log_route_idx
  on error_log (route, occurred_at desc);

create index if not exists error_log_fingerprint_idx
  on error_log (stack_fingerprint, occurred_at desc)
  where stack_fingerprint is not null;

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
-- The table is append-only. Writes are service_role only. Reads:
--   • Each owner can see their own error rows (for "Why did this fail?"
--     UI, when NEX HQ console ships).
--   • Rows with NULL owner_id are readable only by service_role
--     (operator-only).
-- ---------------------------------------------------------------------
alter table error_log enable row level security;

drop policy if exists error_log_select_own on error_log;
create policy error_log_select_own on error_log
  for select
  using (owner_id is not null and owner_id = auth.uid()::text);

-- Deliberately no INSERT/UPDATE/DELETE policy — service_role bypasses
-- RLS and is the sole writer; nothing else may append to the log.

commit;

-- =====================================================================
-- RETENTION (operational note; NOT enforced by this migration):
--
--   Default retention: 90 days.
--   Rationale: long enough for a quarterly review, short enough that
--   old PII (even redacted) does not accumulate indefinitely.
--
--   A nightly cron / Edge Function should run:
--     delete from error_log where occurred_at < now() - interval '90 days';
--
--   This migration does NOT install a cron because:
--     (a) scheduler choice is an owner decision (Supabase cron vs
--         external scheduler vs application-layer cleanup);
--     (b) the retention value is a policy question that benefits from
--         explicit owner approval before the first delete runs.
-- =====================================================================

-- =====================================================================
-- END OF 0007_error_log.sql
-- =====================================================================
