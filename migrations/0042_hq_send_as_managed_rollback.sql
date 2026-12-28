-- =====================================================================
-- Migration 0042 ROLLBACK — HQ send-as RPC
-- =====================================================================
-- Status: REVIEW ONLY. NOT APPLIED.
--
-- Reverses migrations/0042_hq_send_as_managed.sql.
--
-- NON-DESTRUCTIVE
-- ----------------
-- Dropping the function does NOT delete any rows in hq_operations,
-- messages, conversations, or hq_audit_events. However, callers of
-- the function (the NX /api/hq/conversations/.../messages route) will
-- fail. Ensure the application layer has been reverted to a code
-- path that does not depend on hq_send_as_managed BEFORE running
-- this rollback.
-- =====================================================================

begin;

-- REVIEW ONLY — do not apply without owner authorisation naming this file.
drop function if exists hq_send_as_managed(
  text, text, text, uuid, text, uuid, text, text, text, text, text, timestamptz
);

commit;

-- END OF 0042_hq_send_as_managed_rollback.sql
