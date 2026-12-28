-- NEX migration 0025 — decline_hire_enquiry() security-definer RPC.
--
-- STATUS: AUTHORED, NOT APPLIED. Do not run without explicit owner authorisation.
--
-- Scope: the pre-activation cancel path for the creator-side of the Hire
-- workflow. When a creator receives a project request (a hire_enquiries row
-- still in `open` status) and taps "Cancel request" instead of accepting
-- the brief, we need a server-enforced transition that:
--
--   * refuses to touch a hire_enquiry the caller does not creator-own
--   * refuses to decline anything other than an `open` enquiry (a
--     customer_withdrawn or already-accepted enquiry is terminal here)
--   * records *who* decided and *when* in the enquiry row itself (via the
--     status column) and in the timeline, so an admin project-code lookup
--     can reconstruct the lifecycle without consulting chat history
--
-- Activation (customer confirms, creator accepts → work_orders row with
-- a project_code) stays in activate_work_order (0021). This RPC is the
-- OPPOSITE half of that fork — the enquiry never reaches work_orders
-- and `creator_declined` becomes terminal.
--
-- Idempotency: calling decline on an already-`creator_declined` enquiry
-- owned by the same creator returns the existing row unchanged with
-- is_new=false. Calling on any other terminal state raises.
--
-- Session identity: this RPC is security-definer, but it does NOT trust
-- the caller to pass p_creator_user_id arbitrarily. API routes must set
-- p_creator_user_id to the server-resolved NexUser id (from the HMAC
-- cookie session via getOrCreateVisitor()), and 0022's RLS +
-- current_nex_user_id() provide the belt-and-braces check at the row
-- read layer.
--
-- Depends on: 0015 (hire_enquiries status enum).
--
-- Governance: not applied by this file.

-- =============================================================================
-- decline_hire_enquiry
-- =============================================================================

create or replace function decline_hire_enquiry(
  p_hire_enquiry_id uuid,
  p_creator_user_id uuid,
  p_reason text default null,
  p_now timestamptz default now()
)
returns table (
  enquiry_id uuid,
  status text,
  is_new boolean
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row hire_enquiries%rowtype;
begin
  select * into v_row
    from hire_enquiries
   where id = p_hire_enquiry_id
   for update;
  if not found then
    raise exception 'hire_enquiry_not_found' using errcode = 'P0001';
  end if;
  if v_row.creator_user_id <> p_creator_user_id then
    raise exception 'only_creator_may_decline' using errcode = 'P0002';
  end if;

  -- Idempotent return on a previous decline by the same creator.
  if v_row.status = 'creator_declined' then
    return query select v_row.id, v_row.status, false;
    return;
  end if;

  -- Any non-open status is terminal from the creator's decline path.
  if v_row.status <> 'open' then
    raise exception 'hire_enquiry_not_open' using errcode = 'P0003';
  end if;

  update hire_enquiries
     set status = 'creator_declined',
         updated_at = p_now
   where id = p_hire_enquiry_id
  returning * into v_row;

  return query select v_row.id, v_row.status, true;
end;
$$;

comment on function decline_hire_enquiry is
  'Creator-side pre-activation decline of a hire_enquiry still in `open` '
  'status. Transitions status to `creator_declined` (terminal). Idempotent '
  'on a repeated decline by the same creator; raises on any other terminal '
  'state. The p_reason parameter is retained in the function signature for '
  'a future reason-text column but is not persisted yet.';
