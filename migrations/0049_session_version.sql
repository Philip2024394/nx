-- =====================================================================
-- Migration 0049 — session_version persistence
-- =====================================================================
-- Status: AUTHORED, NOT APPLIED. Owner approval required before apply.
--
-- Target project: yhjbhovxzjpfsdktqenb (canonical NX Supabase, PRODUCTION
--                 per memory project_nx_supabase_identity_2026_12_28). A
--                 non-production NX project does NOT currently exist;
--                 provisioning that sandbox is a separate prerequisite
--                 before any apply.
-- Author:   Claude Code, Stage 2 of Launch-1 Friends-Chat sequence.
-- Date:     2026-12-29
-- Stage 1 report: docs/launch1/stage-1-session-version-report.md
--
-- Scope
--   Adds the two missing backing columns for the application-tier
--   session-version invalidation feature introduced in Stage F P1.5
--   (2026-12-26). The TypeScript contract is already live:
--
--     • NexUser.sessionVersion?: number      (src/lib/types.ts:188)
--     • Session.sessionVersion?: number      (src/lib/types.ts:839)
--
--   Three read-gates (session.ts:54, :112, :149) compare
--   `(u.sessionVersion ?? 0) !== (sess.sessionVersion ?? 0)` on every
--   authenticated read and revoke on mismatch. Two bump sites
--   (claim/route.ts:240-241 and signout-all/route.ts:68-69) increment
--   the user's version; rotate.ts:142 stamps the user's current version
--   onto every freshly minted session row.
--
--   Without database columns, any Supabase-backed persistence tier
--   silently drops the value on round-trip and the invalidation
--   contract is quietly broken. This migration closes that gap.
--
-- Doctrine
--   • Strictly additive. No DROP, no ALTER COLUMN TYPE, no DELETE.
--   • DEFAULT 0 NOT NULL on both columns — the TypeScript read-gates
--     already use `?? 0` on both sides of the compare, so existing
--     rows materialising as 0 produce a passing compare (0 === 0) and
--     DO NOT force a revocation. All existing sessions remain valid
--     across the cut-over.
--   • Column-level privilege discipline matches the 0044 pattern and
--     the 0006:168–169 follow-up note. Authenticated and anon cannot
--     UPDATE the new columns; service_role can. See the Semantics
--     caveat below.
--   • No index. session_version is always read as part of the
--     by-primary-key row fetch (users by id, sessions by sid). Nothing
--     filters, sorts, or joins on it.
--
-- Semantics caveat — column-level privileges under Supabase defaults
--   Supabase provisions `authenticated` and `anon` with table-level
--   SELECT/INSERT/UPDATE/DELETE on all tables in public via the
--   project's initial role setup. A column-level REVOKE from a role
--   that holds table-level UPDATE has NO effective impact in Postgres
--   until the table-level grant is removed. The REVOKE statements
--   below therefore operate as defence-in-depth AND as a declarative
--   marker for the follow-up refactor flagged in
--   migrations/0006_rls_lockdown.sql:168–169. The PRIMARY enforcement
--   against malicious sessionVersion bumps is the application tier:
--   there are exactly two bump sites, both of which resolve the acting
--   visitor through getOrCreateVisitor* BEFORE computing nextVersion,
--   and both reach Supabase through the service_role client (which
--   bypasses RLS entirely and is not reachable from the browser).
--
-- Safety
--   • `ADD COLUMN IF NOT EXISTS` makes the migration idempotent.
--   • `NOT NULL DEFAULT 0` on a bigint-equivalent (integer) column on
--     Postgres 11+ is a metadata-only operation. No row rewrite, no
--     table lock beyond the brief catalog update. Safe on live tables.
--   • No impact on existing RLS policies (0006_rls_lockdown.sql:63–98)
--     — the policies target row visibility, not column existence.
--   • No RPC references the field. No RPC needs editing.
--
-- Scope explicitly OUT
--   • The Supabase adapter code that projects columns on SELECT/UPDATE
--     MUST be updated to include session_version BEFORE any environment
--     flips to Supabase as the primary backing store. That is a
--     separate workstream (Stage 3). Applying this migration without
--     the adapter update leaves the DB column in place but still has
--     the application drop the value on round-trip.
--   • The future JWT bridge that would let authenticated clients
--     reach these tables directly does NOT exist today. If/when it
--     lands, the full grant-model refactor flagged by 0006:168–169
--     must be completed; the column-level discipline below becomes
--     effective only then.
--
-- Rollback
--   See 0049_session_version_rollback.sql.
--   ⚠ Rollback is DESTRUCTIVE — dropping the columns discards every
--   row's revocation state. See that file's header for details.
-- =====================================================================

BEGIN;

-- ---------------------------------------------------------------------
-- (1) users.session_version
-- ---------------------------------------------------------------------

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS session_version integer NOT NULL DEFAULT 0;

-- COMMENT ON takes a single string literal; || concat is not legal in
-- that position. Collapsed to one literal (fix 2027-01-02).
COMMENT ON COLUMN public.users.session_version IS
  'Session-invalidation generation counter. Owner-sealed 2026-12-29. Incremented by the application on claim (api/claim/route.ts:240-241) and sign-out-all (api/auth/signout-all/route.ts:68-69). Every new session minted via rotateSession (lib/session/rotate.ts:142) is stamped with the user''s CURRENT value. The read-gate (lib/session/session.ts) compares `(u.session_version ?? 0) !== (sess.session_version ?? 0)` and revokes the session on mismatch. Default 0 preserves existing sessions across the migration cut-over.';

-- Column-level privilege discipline. See the "Semantics caveat" in the
-- header for why this is defence-in-depth today and effective only
-- once the Supabase default table-level UPDATE grant is removed as
-- part of the 0006:168–169 follow-up.
REVOKE UPDATE (session_version) ON public.users FROM PUBLIC;
REVOKE UPDATE (session_version) ON public.users FROM anon;
REVOKE UPDATE (session_version) ON public.users FROM authenticated;
GRANT  UPDATE (session_version) ON public.users TO   service_role;

-- ---------------------------------------------------------------------
-- (2) sessions.session_version
-- ---------------------------------------------------------------------

ALTER TABLE public.sessions
  ADD COLUMN IF NOT EXISTS session_version integer NOT NULL DEFAULT 0;

-- COMMENT ON takes a single literal; || concat is not legal there.
-- Collapsed to one literal (fix 2027-01-02).
COMMENT ON COLUMN public.sessions.session_version IS
  'Frozen snapshot of users.session_version at the moment this session was minted. Owner-sealed 2026-12-29. Written by rotateSessionWithStore (lib/session/rotate.ts:91) via the stamp computed at rotate.ts:142. Compared against the current users.session_version on every authenticated read; when the user''s value is higher than this stamp the session row is revoked (lib/session/session.ts:90, :137, :173). Default 0 for rows that pre-date this migration.';

-- Column-level privilege discipline — same rationale as users above.
REVOKE UPDATE (session_version) ON public.sessions FROM PUBLIC;
REVOKE UPDATE (session_version) ON public.sessions FROM anon;
REVOKE UPDATE (session_version) ON public.sessions FROM authenticated;
GRANT  UPDATE (session_version) ON public.sessions TO   service_role;

COMMIT;

-- =====================================================================
-- Post-apply verification (operator responsibility)
-- =====================================================================
-- Run the following queries after apply. Expected results in-line.
-- Any deviation is grounds to invoke the rollback and investigate.
--
-- ----- (A) Columns exist with correct type, nullability, default -----
--
--   SELECT  table_name,
--           column_name,
--           data_type,
--           is_nullable,
--           column_default
--     FROM  information_schema.columns
--    WHERE  table_schema = 'public'
--      AND  table_name   IN ('users', 'sessions')
--      AND  column_name  = 'session_version';
--
--   Expected (two rows):
--     users    | session_version | integer | NO | 0
--     sessions | session_version | integer | NO | 0
--
-- ----- (B) NOT NULL is enforced at the catalog level ------------------
--
--   SELECT  c.relname AS table_name,
--           a.attname AS column_name,
--           a.attnotnull
--     FROM  pg_attribute a
--     JOIN  pg_class     c ON c.oid = a.attrelid
--     JOIN  pg_namespace n ON n.oid = c.relnamespace
--    WHERE  n.nspname = 'public'
--      AND  c.relname IN ('users', 'sessions')
--      AND  a.attname = 'session_version';
--
--   Expected: both rows attnotnull = true.
--
-- ----- (C) Existing rows back-filled to 0 ---------------------------
--
--   SELECT 'users'    AS table_name, count(*) AS total,
--          count(*) FILTER (WHERE session_version = 0) AS zero_rows
--     FROM public.users
--   UNION ALL
--   SELECT 'sessions' AS table_name, count(*) AS total,
--          count(*) FILTER (WHERE session_version = 0) AS zero_rows
--     FROM public.sessions;
--
--   Expected: zero_rows = total for both.
--
-- ----- (D) Column-level UPDATE privileges ---------------------------
--
--   SELECT  grantee,
--           table_schema,
--           table_name,
--           column_name,
--           privilege_type
--     FROM  information_schema.column_privileges
--    WHERE  table_schema = 'public'
--      AND  table_name   IN ('users', 'sessions')
--      AND  column_name  = 'session_version'
--      AND  privilege_type = 'UPDATE'
--    ORDER BY table_name, grantee;
--
--   Expected: service_role has UPDATE on both columns.
--             anon, authenticated, PUBLIC do NOT appear.
--             (NOTE: if the project still holds table-level UPDATE
--              grants to authenticated/anon, those override the
--              column-level revoke. See the Semantics caveat in the
--              header. Verify also with:
--                SELECT grantee, privilege_type
--                  FROM information_schema.table_privileges
--                 WHERE table_schema = 'public'
--                   AND table_name IN ('users', 'sessions');
--              and plan the 0006:168–169 follow-up accordingly.)
--
-- ----- (E) Sanity — RLS still enabled on both tables --------------
--
--   SELECT  c.relname AS table_name,
--           c.relrowsecurity   AS rls_enabled,
--           c.relforcerowsecurity AS rls_forced
--     FROM  pg_class c
--     JOIN  pg_namespace n ON n.oid = c.relnamespace
--    WHERE  n.nspname = 'public'
--      AND  c.relname IN ('users', 'sessions');
--
--   Expected: rls_enabled = true for both (set by 0006).
-- =====================================================================

-- END OF 0049_session_version.sql
