-- NEX migration 0029 — accept_hire_enquiry() security-definer RPC.
--
-- STATUS: AUTHORED, NOT APPLIED. Do not run without explicit owner authorisation.
--
-- Scope: the single server entry point that the creator's "Accept &
-- Start Project" button maps to. This function is deliberately strict:
--
--   1. Resolves the enquiry under FOR UPDATE.
--   2. Rejects any caller that is not the enquiry's creator.
--   3. Fast-path idempotency — if a work_order already exists for this
--      (customer_user_id, client_request_id, hire_enquiry_id) triple,
--      return it unchanged (same contract as activate_work_order).
--   4. Otherwise the enquiry must still be 'open'.
--   5. The customer-agreed scope snapshot (0028 columns) must be
--      complete: scope description, price, currency, deadline all
--      non-null, price non-negative, deadline in the future at p_now.
--   6. Calls activate_work_order() using the enquiry's own snapshot
--      values — no caller-supplied scope / price / deadline is trusted.
--   7. Transitions enquiry.status to 'agreed_in_chat'.
--   8. Returns the authoritative work_order_id, project_code and
--      server-timestamp.
--
-- Atomicity: the whole body runs in one transaction. activate_work_order
-- is itself security-definer and holds its own locks; the per-pair
-- advisory lock in activate_work_order prevents concurrent accepts from
-- minting two work_orders for the same (customer, creator) pair.
--
-- Error codes (P0001..P0005) are stable public API — the Next.js accept
-- route maps them 1:1 to response error strings.
--
-- Depends on: 0015 (hire_enquiries), 0021 (activate_work_order),
-- 0028 (hire_enquiries.customer_* columns).
--
-- Governance: not applied by this file.

create or replace function accept_hire_enquiry(
  p_hire_enquiry_id uuid,
  p_creator_user_id uuid,
  p_client_request_id text,
  p_now timestamptz default now()
)
returns table (
  work_order_id uuid,
  project_code text,
  accepted_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_enq hire_enquiries%rowtype;
  v_existing_wo work_orders%rowtype;
  v_activation record;
  v_opener_body text;
begin
  if p_client_request_id is null or length(btrim(p_client_request_id)) = 0 then
    raise exception 'missing_client_request_id' using errcode = 'P0001';
  end if;

  select * into v_enq
    from hire_enquiries
   where id = p_hire_enquiry_id
   for update;
  if not found then
    raise exception 'hire_enquiry_not_found' using errcode = 'P0001';
  end if;
  if v_enq.creator_user_id <> p_creator_user_id then
    raise exception 'only_creator_may_accept' using errcode = 'P0002';
  end if;

  -- Idempotency fast-path: same (customer_user_id, client_request_id,
  -- hire_enquiry_id) already produced a work_order — return it.
  select * into v_existing_wo
    from work_orders
   where customer_user_id = v_enq.customer_user_id
     and client_request_id = p_client_request_id
     and hire_enquiry_id = v_enq.id;
  if found then
    return query select v_existing_wo.id, v_existing_wo.project_code, v_existing_wo.created_at;
    return;
  end if;

  if v_enq.status <> 'open' then
    raise exception 'enquiry_not_open' using errcode = 'P0003';
  end if;

  -- The enquiry MUST carry a complete customer-agreed scope snapshot.
  -- Otherwise accept is refused — the scope-confirmation step is a
  -- precondition, never a value the browser can supply at accept time.
  if v_enq.customer_scope_description is null
     or length(btrim(v_enq.customer_scope_description)) = 0
     or v_enq.customer_price_minor is null
     or v_enq.customer_price_minor < 0
     or v_enq.customer_currency is null
     or char_length(v_enq.customer_currency) <> 3
     or v_enq.customer_deadline_at is null
  then
    raise exception 'missing_scope_snapshot' using errcode = 'P0004';
  end if;
  if v_enq.customer_deadline_at <= p_now then
    raise exception 'deadline_must_be_future' using errcode = 'P0005';
  end if;

  -- Server-authored opener body for the work_order_opener message.
  v_opener_body :=
    'Work Order started by ' || v_enq.service_title_snapshot
    || '. Agreed scope snapshot preserved from the Hire enquiry.';

  select work_order_id, project_code, is_new
    into v_activation
  from activate_work_order(
    v_enq.id,                              -- p_hire_enquiry_id
    v_enq.customer_user_id,                -- p_customer_user_id
    v_enq.creator_user_id,                 -- p_creator_user_id
    v_enq.conversation_id,                 -- p_conversation_id
    v_enq.customer_scope_description,      -- p_scope_description
    v_enq.customer_deliverables,           -- p_deliverables
    v_enq.customer_price_minor,            -- p_price_minor
    v_enq.customer_currency,               -- p_currency
    v_enq.customer_milestones,             -- p_milestones
    v_enq.customer_deadline_at,            -- p_deadline_at
    p_now,                                 -- p_creator_confirmed_at
    v_enq.created_at,                      -- p_customer_confirmed_at
    p_client_request_id,                   -- p_client_request_id
    v_opener_body,                         -- p_opener_body
    p_now                                  -- p_now
  );

  -- Transition the enquiry status. Trigger blocks snapshot column
  -- changes but permits status updates.
  update hire_enquiries
     set status = 'agreed_in_chat',
         updated_at = p_now
   where id = v_enq.id
     and status = 'open';

  return query select v_activation.work_order_id, v_activation.project_code, p_now;
end;
$$;

comment on function accept_hire_enquiry is
  'Creator-only RPC that activates a Work Order from a Hire enquiry. '
  'Validates ownership, open status and the completeness of the customer-'
  'agreed scope snapshot before calling activate_work_order. Never trusts '
  'caller-supplied scope/price/deadline values. Idempotent on '
  '(customer_user_id, client_request_id, hire_enquiry_id).';
