-- =====================================================================
-- Migration 0044 — SECURITY DEFINER function privilege hardening
-- =====================================================================
-- Status: REVIEW ONLY. NOT APPLIED.
--
-- Target project: yhjbhovxzjpfsdktqenb (canonical NX Supabase).
--
-- Scope
--   The audit of migrations 0001–0040 discovered ZERO GRANT EXECUTE /
--   REVOKE EXECUTE statements across all existing SECURITY DEFINER
--   functions (see Workstream-B assessment 2026-12-28). The Postgres
--   default is to grant EXECUTE on functions to PUBLIC, which under a
--   Supabase project means anon and authenticated roles can invoke
--   every SECURITY DEFINER RPC through PostgREST.
--
--   Combined with the pattern of accepting p_actor_user_id /
--   p_sender_user_id as parameters WITHOUT verifying the caller
--   identity, this permits spoofing through direct PostgREST calls.
--
--   This migration retroactively applies the explicit grant/revoke
--   pattern that migrations 0042 and 0043 introduce for new functions.
--
-- Doctrine
--   • Every SECURITY DEFINER function is a server-side implementation
--     detail. No evidence in the repository suggests any of them is
--     intentionally client-callable.
--   • REVOKE EXECUTE … FROM PUBLIC, anon, authenticated;
--   • GRANT  EXECUTE … TO service_role;
--
-- Safety
--   Owner must confirm BEFORE applying that no intended client access
--   path exists for any function below. Any function that IS meant to
--   be client-callable must be removed from this migration before
--   apply.
--
-- Not applied by this file.
-- =====================================================================

begin;

-- =====================================================================
-- 0003 — vault entitlement derivation
-- =====================================================================

-- REVIEW ONLY — do not apply without owner authorisation naming this file.
revoke execute on function derive_entitlement_for_owner(text) from public;
revoke execute on function derive_entitlement_for_owner(text) from anon;
revoke execute on function derive_entitlement_for_owner(text) from authenticated;
grant  execute on function derive_entitlement_for_owner(text) to   service_role;

-- =====================================================================
-- 0011 — products create/soft-delete/undo
-- =====================================================================
-- These functions take many parameters; use regtype-less REVOKE ALL to
-- avoid signature drift. Owner reviews the signatures before applying.
-- =====================================================================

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
    execute format('revoke execute on function %I.%I(%s) from public',        r.nspname, r.proname, r.args);
    execute format('revoke execute on function %I.%I(%s) from anon',          r.nspname, r.proname, r.args);
    execute format('revoke execute on function %I.%I(%s) from authenticated', r.nspname, r.proname, r.args);
    execute format('grant  execute on function %I.%I(%s) to   service_role',  r.nspname, r.proname, r.args);
  end loop;
end
$$;

commit;

-- =====================================================================
-- Post-apply verification (operator responsibility)
--
--   SELECT  n.nspname, p.proname,
--           has_function_privilege('anon',           p.oid, 'EXECUTE')          AS anon_exec,
--           has_function_privilege('authenticated',  p.oid, 'EXECUTE')          AS auth_exec,
--           has_function_privilege('service_role',   p.oid, 'EXECUTE')          AS sr_exec
--     FROM  pg_proc p
--     JOIN  pg_namespace n ON n.oid = p.pronamespace
--    WHERE  n.nspname = 'public'
--      AND  p.prosecdef = true;
--
--   Expected:
--     anon_exec = false    for every row
--     auth_exec = false    for every row
--     sr_exec   = true     for every row
-- =====================================================================

-- END OF 0044_privilege_hardening.sql
