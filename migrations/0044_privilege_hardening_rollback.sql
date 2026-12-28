-- =====================================================================
-- Migration 0044 ROLLBACK — SECURITY DEFINER privilege hardening
-- =====================================================================
-- Status: REVIEW ONLY. NOT APPLIED.
--
-- Restores the Postgres default EXECUTE grant to PUBLIC for every
-- SECURITY DEFINER function listed in 0044. Operationally equivalent
-- to pre-hardening state.
--
-- NON-DESTRUCTIVE but REDUCES SECURITY. Running this rollback
-- re-exposes every listed function to anon and authenticated roles
-- via PostgREST. Apply only when the forward hardening is being
-- rolled back for diagnostic reasons; prefer a per-function partial
-- rollback instead.
-- =====================================================================

begin;

-- REVIEW ONLY — do not apply without owner authorisation naming this file.
do $$
declare
  r record;
begin
  for r in
    select n.nspname, p.proname, pg_get_function_identity_arguments(p.oid) as args
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.proname in (
         'derive_entitlement_for_owner',
         'nex_create_product',
         'nex_soft_delete_product',
         'nex_undo_delete_product',
         'create_hire_enquiry',
         'update_hire_enquiry_status',
         'find_or_create_conversation',
         'insert_message',
         'soft_delete_message',
         'create_quote_request',
         '_wo_emit_event',
         'activate_work_order',
         'create_work_order_update',
         'post_work_order_comment',
         'propose_deadline_amendment',
         'respond_to_amendment',
         'submit_final_work',
         'accept_submission',
         'request_changes',
         'cancel_work_order',
         'mark_overdue_work_orders',
         'record_failure_review',
         'record_tip_intent',
         'commit_work_order_evidence',
         'decline_hire_enquiry',
         'submit_hire_project_review',
         'accept_hire_enquiry'
       )
  loop
    execute format('revoke execute on function %I.%I(%s) from service_role', r.nspname, r.proname, r.args);
    execute format('grant  execute on function %I.%I(%s) to   public',        r.nspname, r.proname, r.args);
  end loop;
end
$$;

commit;

-- END OF 0044_privilege_hardening_rollback.sql
