-- =====================================================================
-- Rollback for migration 0048 — NOT APPLIED.
-- =====================================================================
-- Rolls back nex_registrations ledger + messages.sent_by_hq column.
--
-- Safety
--   • DROP TABLE is destructive. Operator must confirm there is no
--     reconciliation window where the application is still writing
--     into nex_registrations AND something downstream depends on it.
--   • DROP COLUMN loses the sent_by_hq state on every existing
--     message row. Rolling back after HQ has used send-as will
--     silently strip the audit distinction from those messages.
-- =====================================================================

BEGIN;

-- (2) Drop sent_by_hq if present
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name   = 'messages'
      AND column_name  = 'sent_by_hq'
  ) THEN
    EXECUTE 'ALTER TABLE public.messages DROP COLUMN sent_by_hq';
  END IF;
END$$;

-- (1) Drop nex_registrations ledger
DROP INDEX IF EXISTS public.nex_registrations_action_at_idx;
DROP INDEX IF EXISTS public.nex_registrations_at_desc_idx;
DROP INDEX IF EXISTS public.nex_registrations_nex_id_at_idx;
DROP TABLE IF EXISTS public.nex_registrations;

COMMIT;
