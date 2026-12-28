-- =====================================================================
-- Migration 0041 ROLLBACK — HQ Operations Ledger
-- =====================================================================
-- Status: REVIEW ONLY. NOT APPLIED.
--
-- Reverses migrations/0041_hq_operations_ledger.sql.
--
-- DESTRUCTIVE DATA NOTICE
-- -----------------------
-- Drops the hq_operations table and all operation-ledger rows written
-- between 0041's apply and this rollback. Those rows are the only
-- durable idempotency ledger for HQ send-as; losing them means:
--   • Retries of in-flight operations may be unable to prove
--     idempotence and will be refused (new-operation-id required).
--   • Historical audit events of type send_as_completed_by_hq remain
--     in hq_audit_events, but their operation_id references become
--     dangling pointers.
--   • Reconciliation UI will have no data.
--
-- Export via pg_dump BEFORE applying this rollback.
-- =====================================================================

begin;

-- REVIEW ONLY — do not apply without owner authorisation naming this file.
drop index if exists hq_operations_pending_idx;
drop index if exists hq_operations_actor_idx;
drop index if exists hq_operations_conversation_idx;
drop index if exists hq_operations_account_idx;

-- REVIEW ONLY — do not apply without owner authorisation naming this file.
-- DESTRUCTIVE: drops the ledger table.
drop table if exists hq_operations;

commit;

-- END OF 0041_hq_operations_ledger_rollback.sql
