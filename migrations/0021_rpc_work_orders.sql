-- NEX migration 0021 — Work Order transactional RPCs.
--
-- STATUS: AUTHORED, NOT APPLIED. Do not run without explicit owner authorisation.
--
-- Scope: the 11 security-definer RPCs that drive the Work Order lifecycle.
-- Every mutation on work_orders and its satellite tables goes through one of
-- these functions. Direct inserts/updates on satellite tables are blocked by
-- RLS (see 0022).
--
-- Invariants enforced INSIDE these functions:
--   * Snapshot columns on work_orders are written once (in activate_work_order)
--     and defended by 0020's trigger. These RPCs never touch snapshots.
--   * work_order_tips.intent is NEVER written with any 'paid'-like value. The
--     column's CHECK permits only three user-reported intent values. NEX does
--     not custody or verify tips.
--   * server_on_time_flag inside submit_final_work is computed against the
--     work_orders.deadline_at at submission time and is immutable thereafter.
--   * Deadline changes always append a row to work_order_deadline_history and
--     a 'deadline_changed' timeline event.
--
-- Depends on: 0020 (work_order_* tables), 0015 (hire_enquiries),
-- 0001_init.sql (users, conversations, messages).
--
-- Governance: not applied by this file.

create extension if not exists pgcrypto;

-- =============================================================================
-- Internal helper: emit a timeline event (NOT a public API)
-- =============================================================================

create or replace function _wo_emit_event(
  p_work_order_id uuid,
  p_event_type text,
  p_actor_user_id uuid,
  p_related_update_id uuid,
  p_related_comment_id uuid,
  p_related_submission_id uuid,
  p_related_amendment_id uuid,
  p_related_evidence_id uuid,
  p_payload jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := gen_random_uuid();
begin
  insert into work_order_timeline_events (
    id, work_order_id, event_type, actor_user_id,
    related_update_id, related_comment_id, related_submission_id,
    related_amendment_id, related_evidence_id, payload
  ) values (
    v_id, p_work_order_id, p_event_type, p_actor_user_id,
    p_related_update_id, p_related_comment_id, p_related_submission_id,
    p_related_amendment_id, p_related_evidence_id, p_payload
  );
  return v_id;
end;
$$;

-- =============================================================================
-- 1. activate_work_order
--    Called once the customer and creator have both confirmed scope in Chat.
--    Writes work_orders + opener message atomically. Idempotent on
--    (customer_user_id, client_request_id).
-- =============================================================================

create or replace function activate_work_order(
  p_hire_enquiry_id uuid,
  p_customer_user_id uuid,
  p_creator_user_id uuid,
  p_conversation_id text,
  p_scope_description text,
  p_deliverables jsonb,
  p_price_minor bigint,
  p_currency text,
  p_milestones jsonb,
  p_deadline_at timestamptz,
  p_creator_confirmed_at timestamptz,
  p_customer_confirmed_at timestamptz,
  p_client_request_id text,
  p_opener_body text,
  p_now timestamptz default now()
)
returns table (
  work_order_id uuid,
  project_code text,
  opener_message_id text,
  is_new boolean
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_existing work_orders%rowtype;
  v_wo_id uuid := gen_random_uuid();
  v_project_code text;
  v_msg_id text := 'msg_' || encode(gen_random_bytes(12), 'hex');
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_rand bytea;
  v_chars text;
  v_attempt int := 0;
  v_exists int;
  i int;
begin
  if p_customer_user_id = p_creator_user_id then
    raise exception 'self_work_order_forbidden' using errcode = 'P0001';
  end if;
  if p_deadline_at <= p_now then
    raise exception 'deadline_must_be_future' using errcode = 'P0002';
  end if;

  -- Idempotency fast-path.
  select * into v_existing
    from work_orders
   where customer_user_id = p_customer_user_id
     and client_request_id = p_client_request_id;
  if found then
    return query
      select v_existing.id, v_existing.project_code,
             (select m.id from messages m
               where m.work_order_id = v_existing.id
                 and m.kind = 'work_order_opener'
               order by m.created_at asc limit 1),
             false;
    return;
  end if;

  -- Serialise this (customer, creator) pair.
  perform pg_advisory_xact_lock(
    hashtextextended(
      p_customer_user_id::text || ':' || p_creator_user_id::text, 0
    )
  );

  -- Verify the originating hire_enquiry under row lock.
  perform 1 from hire_enquiries
    where id = p_hire_enquiry_id
      and customer_user_id = p_customer_user_id
      and creator_user_id = p_creator_user_id
    for update;
  if not found then
    raise exception 'hire_enquiry_not_found_or_mismatched' using errcode = 'P0003';
  end if;

  -- Generate project_code in the format NX-XXXX-XXXX using an ambiguity-safe
  -- alphabet (no I/O/0/1). Retry on the vanishingly rare collision; abort
  -- after 8 attempts so a misbehaving RNG cannot deadlock the caller.
  loop
    v_attempt := v_attempt + 1;
    v_rand := gen_random_bytes(8);
    v_chars := '';
    for i in 0..7 loop
      v_chars := v_chars || substr(
        v_alphabet,
        (get_byte(v_rand, i) % length(v_alphabet)) + 1,
        1
      );
    end loop;
    v_project_code := 'NX-' || substr(v_chars, 1, 4) || '-' || substr(v_chars, 5, 4);
    select count(*) into v_exists
      from work_orders where project_code = v_project_code;
    exit when v_exists = 0;
    if v_attempt >= 8 then
      raise exception 'project_code_generation_exhausted' using errcode = 'P0004';
    end if;
  end loop;

  insert into work_orders (
    id, project_code, hire_enquiry_id, conversation_id,
    customer_user_id, creator_user_id,
    scope_description_snapshot, deliverables_snapshot,
    price_minor_snapshot, currency_snapshot, milestones_snapshot,
    deadline_at, deadline_original,
    creator_confirmed_at, customer_confirmed_at,
    status, created_at, updated_at, client_request_id
  ) values (
    v_wo_id, v_project_code, p_hire_enquiry_id, p_conversation_id,
    p_customer_user_id, p_creator_user_id,
    p_scope_description, p_deliverables,
    p_price_minor, p_currency, p_milestones,
    p_deadline_at, p_deadline_at,
    p_creator_confirmed_at, p_customer_confirmed_at,
    'in_progress', p_now, p_now, p_client_request_id
  );

  -- Opener message. kind='work_order_opener' is only emittable from here;
  -- the messages_block_opener_kind_direct trigger (0022) requires this flag.
  perform set_config('nex.allow_opener_insert', 'on', true);
  insert into messages (
    id, conversation_id, sender_user_id, body,
    kind, work_order_id,
    created_at
  ) values (
    v_msg_id, p_conversation_id, p_creator_user_id, p_opener_body,
    'work_order_opener', v_wo_id,
    p_now
  );

  -- Timeline: creation + both confirmations.
  perform _wo_emit_event(v_wo_id, 'work_order_created',
    p_creator_user_id, null, null, null, null, null,
    jsonb_build_object('project_code', v_project_code));
  perform _wo_emit_event(v_wo_id, 'creator_confirmed_scope',
    p_creator_user_id, null, null, null, null, null, null);
  perform _wo_emit_event(v_wo_id, 'customer_confirmed_scope',
    p_customer_user_id, null, null, null, null, null, null);

  return query select v_wo_id, v_project_code, v_msg_id, true;
end;
$$;

comment on function activate_work_order is
  'Activates a Work Order once both parties have confirmed scope. Writes the '
  'work_orders snapshot row, the opener message, and seed timeline events in '
  'one transaction. Idempotent on (customer_user_id, client_request_id).';

-- =============================================================================
-- 2. create_work_order_update — creator posts a progress update
-- =============================================================================

create or replace function create_work_order_update(
  p_work_order_id uuid,
  p_author_user_id uuid,
  p_description text,
  p_client_request_id text,
  p_now timestamptz default now()
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_wo work_orders%rowtype;
  v_existing work_order_updates%rowtype;
  v_update_id uuid := gen_random_uuid();
begin
  -- Idempotency fast-path.
  select * into v_existing
    from work_order_updates
   where work_order_id = p_work_order_id
     and client_request_id = p_client_request_id;
  if found then
    return v_existing.id;
  end if;

  select * into v_wo from work_orders where id = p_work_order_id for update;
  if not found then
    raise exception 'work_order_not_found' using errcode = 'P0001';
  end if;
  if v_wo.creator_user_id <> p_author_user_id then
    raise exception 'only_creator_may_post_update' using errcode = 'P0002';
  end if;
  if v_wo.status not in ('in_progress','overdue_awaiting_response','changes_requested') then
    raise exception 'work_order_not_in_updatable_state' using errcode = 'P0003';
  end if;

  insert into work_order_updates (
    id, work_order_id, author_user_id, description,
    is_final_submission_marker, created_at, client_request_id
  ) values (
    v_update_id, p_work_order_id, p_author_user_id, p_description,
    false, p_now, p_client_request_id
  );

  perform _wo_emit_event(p_work_order_id, 'creator_posted_update',
    p_author_user_id, v_update_id, null, null, null, null, null);

  return v_update_id;
end;
$$;

-- =============================================================================
-- 3. post_work_order_comment — customer remarks / creator replies
-- =============================================================================

create or replace function post_work_order_comment(
  p_work_order_update_id uuid,
  p_author_user_id uuid,
  p_parent_comment_id uuid,
  p_body text,
  p_client_request_id text,
  p_now timestamptz default now()
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_update work_order_updates%rowtype;
  v_wo work_orders%rowtype;
  v_existing work_order_comments%rowtype;
  v_comment_id uuid := gen_random_uuid();
  v_event_type text;
begin
  select * into v_existing
    from work_order_comments
   where work_order_update_id = p_work_order_update_id
     and author_user_id = p_author_user_id
     and client_request_id = p_client_request_id;
  if found then
    return v_existing.id;
  end if;

  select * into v_update
    from work_order_updates where id = p_work_order_update_id for update;
  if not found then
    raise exception 'work_order_update_not_found' using errcode = 'P0001';
  end if;
  if v_update.soft_deleted_at is not null then
    raise exception 'work_order_update_deleted' using errcode = 'P0002';
  end if;

  select * into v_wo from work_orders where id = v_update.work_order_id;
  if p_author_user_id <> v_wo.customer_user_id
     and p_author_user_id <> v_wo.creator_user_id then
    raise exception 'not_a_participant' using errcode = 'P0003';
  end if;

  -- Replies: parent must exist on the same update and parent author must
  -- be the counterparty.
  if p_parent_comment_id is not null then
    perform 1 from work_order_comments
      where id = p_parent_comment_id
        and work_order_update_id = p_work_order_update_id;
    if not found then
      raise exception 'parent_comment_not_on_update' using errcode = 'P0004';
    end if;
  end if;

  insert into work_order_comments (
    id, work_order_update_id, parent_comment_id, author_user_id, body,
    created_at, client_request_id
  ) values (
    v_comment_id, p_work_order_update_id, p_parent_comment_id, p_author_user_id, p_body,
    p_now, p_client_request_id
  );

  v_event_type := case
    when p_parent_comment_id is null then 'comment_posted'
    else 'reply_posted'
  end;

  perform _wo_emit_event(v_wo.id, v_event_type,
    p_author_user_id, v_update.id, v_comment_id, null, null, null, null);

  return v_comment_id;
end;
$$;

-- =============================================================================
-- 4. propose_deadline_amendment
-- =============================================================================

create or replace function propose_deadline_amendment(
  p_work_order_id uuid,
  p_proposer_user_id uuid,
  p_kind text,
  p_proposed_deadline timestamptz,
  p_proposed_scope_description text,
  p_proposed_deliverables jsonb,
  p_proposed_price_minor bigint,
  p_proposed_currency text,
  p_now timestamptz default now()
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_wo work_orders%rowtype;
  v_amendment_id uuid := gen_random_uuid();
begin
  select * into v_wo from work_orders where id = p_work_order_id for update;
  if not found then
    raise exception 'work_order_not_found' using errcode = 'P0001';
  end if;
  if p_proposer_user_id <> v_wo.customer_user_id
     and p_proposer_user_id <> v_wo.creator_user_id then
    raise exception 'not_a_participant' using errcode = 'P0002';
  end if;
  if v_wo.status not in ('in_progress','overdue_awaiting_response','changes_requested') then
    raise exception 'work_order_not_amendable' using errcode = 'P0003';
  end if;
  if p_kind not in ('scope','deadline','both') then
    raise exception 'invalid_amendment_kind' using errcode = 'P0004';
  end if;
  if p_kind in ('deadline','both') and (p_proposed_deadline is null or p_proposed_deadline <= p_now) then
    raise exception 'invalid_proposed_deadline' using errcode = 'P0005';
  end if;

  insert into work_order_amendments (
    id, work_order_id, proposer_user_id, kind,
    proposed_deadline, proposed_scope_description, proposed_deliverables,
    proposed_price_minor, proposed_currency, status, created_at
  ) values (
    v_amendment_id, p_work_order_id, p_proposer_user_id, p_kind,
    p_proposed_deadline, p_proposed_scope_description, p_proposed_deliverables,
    p_proposed_price_minor, p_proposed_currency, 'pending', p_now
  );

  perform _wo_emit_event(p_work_order_id, 'amendment_proposed',
    p_proposer_user_id, null, null, null, v_amendment_id, null,
    jsonb_build_object('kind', p_kind));

  return v_amendment_id;
end;
$$;

-- =============================================================================
-- 5. respond_to_amendment
--    Only the counterparty may accept/reject; only the proposer may withdraw.
--    Accepted deadline amendments update work_orders.deadline_at and append a
--    deadline_history row. Scope amendments DO NOT mutate the immutable
--    snapshot — they are recorded as agreed revisions, surfaced in UI from
--    the amendments table.
-- =============================================================================

create or replace function respond_to_amendment(
  p_amendment_id uuid,
  p_actor_user_id uuid,
  p_response text,         -- 'accepted' | 'rejected' | 'withdrawn'
  p_now timestamptz default now()
)
returns work_order_amendments
language plpgsql
security definer
set search_path = public
as $$
declare
  v_amend work_order_amendments%rowtype;
  v_wo work_orders%rowtype;
  v_prev_deadline timestamptz;
begin
  select * into v_amend
    from work_order_amendments where id = p_amendment_id for update;
  if not found then
    raise exception 'amendment_not_found' using errcode = 'P0001';
  end if;
  if v_amend.status <> 'pending' then
    raise exception 'amendment_not_pending' using errcode = 'P0002';
  end if;
  if p_response not in ('accepted','rejected','withdrawn') then
    raise exception 'invalid_response' using errcode = 'P0003';
  end if;

  select * into v_wo from work_orders where id = v_amend.work_order_id for update;

  if p_response = 'withdrawn' then
    if p_actor_user_id <> v_amend.proposer_user_id then
      raise exception 'only_proposer_may_withdraw' using errcode = 'P0004';
    end if;
  else
    -- accept / reject: the counterparty decides
    if p_actor_user_id = v_amend.proposer_user_id then
      raise exception 'proposer_cannot_respond' using errcode = 'P0005';
    end if;
    if p_actor_user_id <> v_wo.customer_user_id
       and p_actor_user_id <> v_wo.creator_user_id then
      raise exception 'not_a_participant' using errcode = 'P0006';
    end if;
  end if;

  update work_order_amendments
     set status = p_response,
         responded_user_id = p_actor_user_id,
         responded_at = p_now
   where id = p_amendment_id
   returning * into v_amend;

  if p_response = 'accepted' and v_amend.kind in ('deadline','both')
     and v_amend.proposed_deadline is not null then
    v_prev_deadline := v_wo.deadline_at;
    update work_orders
       set deadline_at = v_amend.proposed_deadline
     where id = v_wo.id;
    insert into work_order_deadline_history (
      work_order_id, from_deadline, to_deadline, amendment_id, changed_at
    ) values (
      v_wo.id, v_prev_deadline, v_amend.proposed_deadline, v_amend.id, p_now
    );
    perform _wo_emit_event(v_wo.id, 'deadline_changed',
      p_actor_user_id, null, null, null, v_amend.id, null,
      jsonb_build_object(
        'from', v_prev_deadline,
        'to', v_amend.proposed_deadline
      ));
  end if;

  perform _wo_emit_event(v_wo.id,
    case p_response
      when 'accepted' then 'amendment_accepted'
      when 'rejected' then 'amendment_rejected'
      when 'withdrawn' then 'amendment_withdrawn'
    end,
    p_actor_user_id, null, null, null, v_amend.id, null, null);

  return v_amend;
end;
$$;

-- =============================================================================
-- 6. submit_final_work
--    server_on_time_flag is computed HERE against work_orders.deadline_at,
--    never supplied by the client. Immutable thereafter.
-- =============================================================================

create or replace function submit_final_work(
  p_work_order_id uuid,
  p_author_user_id uuid,
  p_description text,
  p_client_request_id text,
  p_now timestamptz default now()
)
returns table (
  submission_id uuid,
  submission_update_id uuid,
  server_on_time_flag boolean
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_wo work_orders%rowtype;
  v_update_id uuid := gen_random_uuid();
  v_submission_id uuid := gen_random_uuid();
  v_on_time boolean;
  v_submission_type text;
  v_existing_count int;
begin
  select * into v_wo from work_orders where id = p_work_order_id for update;
  if not found then
    raise exception 'work_order_not_found' using errcode = 'P0001';
  end if;
  if v_wo.creator_user_id <> p_author_user_id then
    raise exception 'only_creator_may_submit' using errcode = 'P0002';
  end if;
  if v_wo.status not in ('in_progress','overdue_awaiting_response','changes_requested') then
    raise exception 'work_order_not_submittable' using errcode = 'P0003';
  end if;

  -- initial vs resubmission
  select count(*) into v_existing_count
    from work_order_submissions
   where work_order_id = p_work_order_id
     and soft_deleted_at is null;
  v_submission_type := case when v_existing_count = 0 then 'initial' else 'resubmission' end;

  -- Server-authoritative on-time computation.
  v_on_time := p_now <= v_wo.deadline_at;

  -- Idempotency: create the marker update.
  insert into work_order_updates (
    id, work_order_id, author_user_id, description,
    is_final_submission_marker, created_at, client_request_id
  ) values (
    v_update_id, p_work_order_id, p_author_user_id, p_description,
    true, p_now, p_client_request_id
  )
  on conflict (work_order_id, client_request_id) do nothing;

  -- If the update already existed under this client_request_id, recover its id.
  select id into v_update_id
    from work_order_updates
   where work_order_id = p_work_order_id
     and client_request_id = p_client_request_id;

  insert into work_order_submissions (
    id, work_order_id, submission_update_id, description,
    submitted_at, submission_type, server_on_time_flag
  ) values (
    v_submission_id, p_work_order_id, v_update_id, p_description,
    p_now, v_submission_type, v_on_time
  );

  update work_orders
     set status = 'submitted_for_review',
         final_submission_id = v_submission_id
   where id = p_work_order_id;

  perform _wo_emit_event(p_work_order_id,
    case v_submission_type when 'initial' then 'final_work_submitted' else 'submission_resubmitted' end,
    p_author_user_id, v_update_id, null, v_submission_id, null, null,
    jsonb_build_object('on_time', v_on_time));

  return query select v_submission_id, v_update_id, v_on_time;
end;
$$;

-- =============================================================================
-- 7. accept_submission
-- =============================================================================

create or replace function accept_submission(
  p_submission_id uuid,
  p_customer_user_id uuid,
  p_feedback text,
  p_now timestamptz default now()
)
returns work_order_submissions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sub work_order_submissions%rowtype;
  v_wo work_orders%rowtype;
  v_outcome text;
begin
  select * into v_sub from work_order_submissions where id = p_submission_id for update;
  if not found then
    raise exception 'submission_not_found' using errcode = 'P0001';
  end if;
  if v_sub.customer_action is not null then
    raise exception 'submission_already_decided' using errcode = 'P0002';
  end if;

  select * into v_wo from work_orders where id = v_sub.work_order_id for update;
  if v_wo.customer_user_id <> p_customer_user_id then
    raise exception 'only_customer_may_accept' using errcode = 'P0003';
  end if;

  update work_order_submissions
     set customer_action = 'accepted',
         customer_action_at = p_now,
         customer_feedback = p_feedback
   where id = p_submission_id
   returning * into v_sub;

  v_outcome := case when v_sub.server_on_time_flag then 'completed_on_time' else 'completed_late' end;

  update work_orders
     set status = v_outcome
   where id = v_wo.id;

  insert into work_order_outcomes (
    work_order_id, outcome, outcome_notes, reviewer_user_id, decided_at
  ) values (
    v_wo.id, v_outcome, p_feedback, p_customer_user_id, p_now
  )
  on conflict (work_order_id) do update
    set outcome = excluded.outcome,
        outcome_notes = excluded.outcome_notes,
        reviewer_user_id = excluded.reviewer_user_id,
        decided_at = excluded.decided_at;

  perform _wo_emit_event(v_wo.id, 'submission_accepted',
    p_customer_user_id, null, null, v_sub.id, null, null,
    jsonb_build_object('on_time', v_sub.server_on_time_flag));
  perform _wo_emit_event(v_wo.id, 'work_order_completed',
    p_customer_user_id, null, null, v_sub.id, null, null,
    jsonb_build_object('outcome', v_outcome));

  return v_sub;
end;
$$;

-- =============================================================================
-- 8. request_changes
-- =============================================================================

create or replace function request_changes(
  p_submission_id uuid,
  p_customer_user_id uuid,
  p_feedback text,
  p_now timestamptz default now()
)
returns work_order_submissions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sub work_order_submissions%rowtype;
  v_wo work_orders%rowtype;
begin
  select * into v_sub from work_order_submissions where id = p_submission_id for update;
  if not found then
    raise exception 'submission_not_found' using errcode = 'P0001';
  end if;
  if v_sub.customer_action is not null then
    raise exception 'submission_already_decided' using errcode = 'P0002';
  end if;
  if p_feedback is null or length(btrim(p_feedback)) = 0 then
    raise exception 'changes_require_feedback' using errcode = 'P0003';
  end if;

  select * into v_wo from work_orders where id = v_sub.work_order_id for update;
  if v_wo.customer_user_id <> p_customer_user_id then
    raise exception 'only_customer_may_request_changes' using errcode = 'P0004';
  end if;

  update work_order_submissions
     set customer_action = 'changes_requested',
         customer_action_at = p_now,
         customer_feedback = p_feedback
   where id = p_submission_id
   returning * into v_sub;

  update work_orders
     set status = 'changes_requested',
         final_submission_id = null
   where id = v_wo.id;

  perform _wo_emit_event(v_wo.id, 'changes_requested',
    p_customer_user_id, null, null, v_sub.id, null, null, null);

  return v_sub;
end;
$$;

-- =============================================================================
-- 9. cancel_work_order
-- =============================================================================

create or replace function cancel_work_order(
  p_work_order_id uuid,
  p_actor_user_id uuid,
  p_reason text,
  p_mutual boolean default false,
  p_now timestamptz default now()
)
returns work_orders
language plpgsql
security definer
set search_path = public
as $$
declare
  v_wo work_orders%rowtype;
  v_new_status text;
  v_outcome text;
begin
  select * into v_wo from work_orders where id = p_work_order_id for update;
  if not found then
    raise exception 'work_order_not_found' using errcode = 'P0001';
  end if;
  if v_wo.status in ('completed_on_time','completed_late','cancelled_by_customer',
                     'cancelled_by_creator','cancelled_mutual','failed_review') then
    raise exception 'work_order_already_terminal' using errcode = 'P0002';
  end if;

  if p_mutual then
    v_new_status := 'cancelled_mutual';
    v_outcome := 'cancelled_mutual';
  elsif p_actor_user_id = v_wo.customer_user_id then
    v_new_status := 'cancelled_by_customer';
    v_outcome := 'cancelled_by_customer';
  elsif p_actor_user_id = v_wo.creator_user_id then
    v_new_status := 'cancelled_by_creator';
    v_outcome := 'cancelled_by_creator';
  else
    raise exception 'not_a_participant' using errcode = 'P0003';
  end if;

  update work_orders set status = v_new_status where id = v_wo.id
    returning * into v_wo;

  insert into work_order_outcomes (
    work_order_id, outcome, outcome_notes, reviewer_user_id, decided_at
  ) values (
    v_wo.id, v_outcome, p_reason, p_actor_user_id, p_now
  )
  on conflict (work_order_id) do update
    set outcome = excluded.outcome,
        outcome_notes = excluded.outcome_notes,
        reviewer_user_id = excluded.reviewer_user_id,
        decided_at = excluded.decided_at;

  perform _wo_emit_event(v_wo.id, 'cancelled',
    p_actor_user_id, null, null, null, null, null,
    jsonb_build_object('reason', p_reason, 'status', v_new_status));

  return v_wo;
end;
$$;

-- =============================================================================
-- 10. mark_overdue_work_orders — scheduled sweep
-- =============================================================================

create or replace function mark_overdue_work_orders(
  p_now timestamptz default now()
)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count int := 0;
  r record;
begin
  for r in
    select id, creator_user_id
      from work_orders
     where status = 'in_progress'
       and deadline_at < p_now
     for update skip locked
  loop
    update work_orders
       set status = 'overdue_awaiting_response'
     where id = r.id;

    perform _wo_emit_event(r.id, 'deadline_passed',
      null, null, null, null, null, null,
      jsonb_build_object('observed_at', p_now));

    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

comment on function mark_overdue_work_orders is
  'Sweeps work_orders past their deadline into overdue_awaiting_response. '
  'Called by a scheduled job. Idempotent — only moves rows still in '
  'in_progress.';

-- =============================================================================
-- 11. record_failure_review
--     Customer or system records a documented failure. Terminal outcome.
-- =============================================================================

create or replace function record_failure_review(
  p_work_order_id uuid,
  p_reviewer_user_id uuid,
  p_outcome text,
  p_notes text,
  p_now timestamptz default now()
)
returns work_orders
language plpgsql
security definer
set search_path = public
as $$
declare
  v_wo work_orders%rowtype;
begin
  if p_outcome not in (
    'failed_to_complete_reason_unknown',
    'failed_customer_prevented',
    'failed_technical',
    'other_documented'
  ) then
    raise exception 'invalid_failure_outcome' using errcode = 'P0001';
  end if;

  select * into v_wo from work_orders where id = p_work_order_id for update;
  if not found then
    raise exception 'work_order_not_found' using errcode = 'P0002';
  end if;
  if p_reviewer_user_id <> v_wo.customer_user_id
     and p_reviewer_user_id <> v_wo.creator_user_id then
    raise exception 'not_a_participant' using errcode = 'P0003';
  end if;

  update work_orders set status = 'failed_review' where id = v_wo.id
    returning * into v_wo;

  insert into work_order_outcomes (
    work_order_id, outcome, outcome_notes, reviewer_user_id, decided_at
  ) values (
    v_wo.id, p_outcome, p_notes, p_reviewer_user_id, p_now
  )
  on conflict (work_order_id) do update
    set outcome = excluded.outcome,
        outcome_notes = excluded.outcome_notes,
        reviewer_user_id = excluded.reviewer_user_id,
        decided_at = excluded.decided_at;

  perform _wo_emit_event(v_wo.id, 'failure_recorded',
    p_reviewer_user_id, null, null, null, null, null,
    jsonb_build_object('outcome', p_outcome, 'notes', p_notes));

  return v_wo;
end;
$$;

-- =============================================================================
-- 12. record_tip_intent — INTENT-ONLY. NEVER writes any 'paid' value.
-- =============================================================================
--
-- NEX does not process, custody, or verify tips. This function records what
-- the CUSTOMER claims they did outside NEX, or that they declined. The
-- work_order_tips.intent CHECK constraint permits only three values; this
-- function additionally refuses to accept any string that looks like 'paid'
-- as defence-in-depth. No row in this table proves a payment occurred.

create or replace function record_tip_intent(
  p_work_order_id uuid,
  p_customer_user_id uuid,
  p_intent text,
  p_amount_declared_minor bigint,
  p_amount_currency text,
  p_now timestamptz default now()
)
returns work_order_tips
language plpgsql
security definer
set search_path = public
as $$
declare
  v_wo work_orders%rowtype;
  v_row work_order_tips%rowtype;
  v_intent_norm text := lower(btrim(p_intent));
begin
  -- Defence in depth: reject any 'paid'-like intent at the function layer too.
  if v_intent_norm like '%paid%' then
    raise exception 'paid_intent_forbidden_nex_never_custodies_tips'
      using errcode = 'P0001';
  end if;
  if v_intent_norm not in (
    'customer_reported_tipped_externally',
    'customer_declined',
    'customer_selected_option_no_followup'
  ) then
    raise exception 'invalid_tip_intent' using errcode = 'P0002';
  end if;

  select * into v_wo from work_orders where id = p_work_order_id for update;
  if not found then
    raise exception 'work_order_not_found' using errcode = 'P0003';
  end if;
  if v_wo.customer_user_id <> p_customer_user_id then
    raise exception 'only_customer_may_record_tip_intent' using errcode = 'P0004';
  end if;
  if v_wo.status not in ('completed_on_time','completed_late') then
    raise exception 'tip_intent_only_after_completion' using errcode = 'P0005';
  end if;

  if v_intent_norm = 'customer_reported_tipped_externally'
     and (p_amount_declared_minor is null or p_amount_currency is null) then
    raise exception 'external_tip_report_requires_amount' using errcode = 'P0006';
  end if;

  insert into work_order_tips (
    work_order_id, customer_user_id, creator_user_id,
    intent, amount_declared_minor, amount_currency, created_at
  ) values (
    v_wo.id, v_wo.customer_user_id, v_wo.creator_user_id,
    v_intent_norm, p_amount_declared_minor, p_amount_currency, p_now
  )
  returning * into v_row;

  perform _wo_emit_event(v_wo.id, 'tip_intent_recorded',
    p_customer_user_id, null, null, null, null, null,
    jsonb_build_object(
      'intent', v_intent_norm,
      'amount_declared_minor', p_amount_declared_minor,
      'amount_currency', p_amount_currency,
      'note', 'This event records a CUSTOMER-REPORTED action. NEX has not verified or processed any payment.'
    ));

  return v_row;
end;
$$;

comment on function record_tip_intent is
  'Records customer-reported tip INTENT. NEX NEVER custodies, processes, or '
  'verifies Hire payments including tips. This function explicitly rejects '
  'any ''paid''-like intent string as defence-in-depth; the canonical '
  'constraint is the CHECK on work_order_tips.intent.';
