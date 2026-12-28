-- =====================================================================
-- Migration 0044 — pg_proc verification query
-- =====================================================================
-- STATUS: REVIEW ONLY. DO NOT RUN AGAINST THE PRODUCTION CANONICAL
--         PROJECT (yhjbhovxzjpfsdktqenb) WITHOUT SEPARATE EXPLICIT
--         OWNER AUTHORISATION. Prepared on 2026-12-28 as part of the
--         Workstream B correction pass.
--
-- Purpose
--   Migration 0044 hardens 28 named SECURITY DEFINER functions by
--   revoking EXECUTE from public/anon/authenticated and granting it
--   to service_role. The allowlist is static text inside the migration.
--
--   Before applying 0044 to any database (sandbox OR production), the
--   owner (or an authorised reviewer) must verify two things:
--
--     (A) Every name in the 28-entry allowlist corresponds to at least
--         one SECURITY DEFINER function in public. (Otherwise the DO
--         block raises 'function_not_found'.)
--
--     (B) No SECURITY DEFINER function in public is missing from the
--         allowlist. (Otherwise 0044 leaves it publicly executable.)
--
--   This file supplies three queries to answer those questions.
-- =====================================================================

-- ---------------------------------------------------------------------
-- (A) List every SECURITY DEFINER function currently in public,
--     with its full identity-argument signature. This is the ground
--     truth against which the allowlist must be compared.
-- ---------------------------------------------------------------------
select
  n.nspname                                              as schema,
  p.proname                                              as name,
  pg_catalog.pg_get_function_identity_arguments(p.oid)   as args,
  p.prosecdef                                            as is_security_definer,
  r.rolname                                              as owned_by
from   pg_proc p
join   pg_namespace n on n.oid = p.pronamespace
join   pg_roles     r on r.oid = p.proowner
where  n.nspname = 'public'
  and  p.prosecdef = true
order  by p.proname, args;

-- ---------------------------------------------------------------------
-- (B) The 0044 allowlist expressed as a values() CTE. Cross-reference
--     this against the output of (A) above:
--
--       Any row in (B) that has no match in (A)
--         → function name in allowlist does not exist in DB
--         → 0044 DO block will raise 'function_not_found' at apply
--         → need to update the allowlist or create the function first
--
--       Any row in (A) with prosecdef=true whose proname is not in (B)
--         → unlisted SECURITY DEFINER function
--         → 0044 will NOT revoke its PUBLIC EXECUTE
--         → must be added to the 0044 allowlist OR a follow-up
--           migration before accepting Stage 2.
-- ---------------------------------------------------------------------
with allowlist(proname) as (
  values
    -- Static block (one explicit signature in 0044):
    ('derive_entitlement_for_owner'),
    -- DO block dynamic discovery (27 names):
    ('nex_create_product'),
    ('nex_soft_delete_product'),
    ('nex_undo_delete_product'),
    ('create_hire_enquiry'),
    ('update_hire_enquiry_status'),
    ('find_or_create_conversation'),
    ('insert_message'),
    ('soft_delete_message'),
    ('create_quote_request'),
    ('_wo_emit_event'),
    ('activate_work_order'),
    ('create_work_order_update'),
    ('post_work_order_comment'),
    ('propose_deadline_amendment'),
    ('respond_to_amendment'),
    ('submit_final_work'),
    ('accept_submission'),
    ('request_changes'),
    ('cancel_work_order'),
    ('mark_overdue_work_orders'),
    ('record_failure_review'),
    ('record_tip_intent'),
    ('commit_work_order_evidence'),
    ('decline_hire_enquiry'),
    ('submit_hire_project_review'),
    ('accept_hire_enquiry')
)
select
  al.proname,
  coalesce(
    (select count(*)
       from   pg_proc  p
       join   pg_namespace n on n.oid = p.pronamespace
       where  n.nspname = 'public'
         and  p.prosecdef = true
         and  p.proname = al.proname),
    0
  ) as matching_function_count
from   allowlist al
order  by al.proname;

-- ---------------------------------------------------------------------
-- (C) The gap query — SECURITY DEFINER functions in public that are
--     NOT in the 0044 allowlist. If this returns any row, 0044 is
--     incomplete and needs a follow-up migration or an updated allowlist
--     BEFORE it is applied.
-- ---------------------------------------------------------------------
with allowlist(proname) as (
  values
    ('derive_entitlement_for_owner'),
    ('nex_create_product'),
    ('nex_soft_delete_product'),
    ('nex_undo_delete_product'),
    ('create_hire_enquiry'),
    ('update_hire_enquiry_status'),
    ('find_or_create_conversation'),
    ('insert_message'),
    ('soft_delete_message'),
    ('create_quote_request'),
    ('_wo_emit_event'),
    ('activate_work_order'),
    ('create_work_order_update'),
    ('post_work_order_comment'),
    ('propose_deadline_amendment'),
    ('respond_to_amendment'),
    ('submit_final_work'),
    ('accept_submission'),
    ('request_changes'),
    ('cancel_work_order'),
    ('mark_overdue_work_orders'),
    ('record_failure_review'),
    ('record_tip_intent'),
    ('commit_work_order_evidence'),
    ('decline_hire_enquiry'),
    ('submit_hire_project_review'),
    ('accept_hire_enquiry'),
    -- Note: 0042 and 0043 define their OWN REVOKE/GRANT and are NOT
    -- required to appear in 0044. They're listed here only so the
    -- gap query does not flag them as unlisted.
    ('hq_send_as_managed'),
    ('mark_conversation_read'),
    ('update_conversation_status'),
    ('add_message_reaction'),
    ('remove_message_reaction')
)
select
  p.proname,
  pg_catalog.pg_get_function_identity_arguments(p.oid) as args
from   pg_proc p
join   pg_namespace n on n.oid = p.pronamespace
left join allowlist al on al.proname = p.proname
where  n.nspname = 'public'
  and  p.prosecdef = true
  and  al.proname is null
order  by p.proname;

-- =====================================================================
-- Interpretation
-- =====================================================================
-- Query (A): expected to return exactly the union of 0044's 28 names
--   and 0042/0043's 5 additional SECURITY DEFINER functions AFTER all
--   migrations are applied. Before 0042/0043 are applied, only the
--   0044 allowlist (minus any future-created functions) should appear.
--
-- Query (B): matching_function_count should be 1 for every row unless
--   the function has signature overloads (then > 1). A row with count=0
--   means 0044 cannot be applied as written.
--
-- Query (C): should return zero rows. Any row returned is a
--   SECURITY DEFINER function that 0044 will NOT harden; it must be
--   added to the allowlist or hardened in a follow-up migration before
--   the Stage 2 acceptance tests sign off.
-- =====================================================================

-- END OF 0044-pg_proc-verification-query.sql
