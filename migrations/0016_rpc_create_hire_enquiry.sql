-- NEX migration 0016 — create_hire_enquiry() security-definer RPC.
--
-- STATUS: AUTHORED, NOT APPLIED. Do not run without explicit owner authorisation.
--
-- Scope: single-transaction RPC that:
--   0. Idempotency fast-path — returns the existing enquiry for the
--      (customer_user_id, client_request_id) pair without side effects.
--   1. Serialises conversation find-or-create between the same (customer,
--      creator) pair with a per-pair advisory transaction lock.
--   2. Loads the target product + variant under row lock, rejecting if
--      soft-deleted mid-flight. Prevents the snapshot capture racing a
--      concurrent soft-delete.
--   3. Upserts conversations (unique on owner_user_id, visitor_user_id).
--   4. Inserts hire_enquiries with server-authoritative snapshots.
--   5. Inserts the opener message with kind='hire_enquiry_opener' and the
--      hire_enquiry_id FK.
--   6. Returns (enquiry_id, conversation_id, opener_message_id, is_new).
--
-- Honestly atomic: all four writes commit together or not at all. If the
-- client retries with the same client_request_id after a network drop, the
-- fast path returns the existing row with is_new=false.
--
-- Depends on: 0015 (hire_enquiries), 0001_init.sql (users, conversations,
-- messages), 0014 (messages.kind column).
--
-- Governance: not applied by this file. Executes nothing on its own.

-- =============================================================================
-- create_hire_enquiry
-- =============================================================================

create or replace function create_hire_enquiry(
  p_customer_user_id uuid,
  p_creator_user_id uuid,
  p_product_id text,
  p_variant_id text,
  p_client_request_id text,
  p_first_message_body text,
  p_now timestamptz default now()
)
returns table (
  enquiry_id uuid,
  conversation_id text,
  opener_message_id text,
  is_new boolean
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_existing hire_enquiries%rowtype;
  v_conversation_id text;
  v_product_title text;
  v_product_description text;
  v_product_currency text;
  v_product_price_minor bigint;
  v_product_kind text;
  v_product_soft_deleted timestamptz;
  v_variant_label text;
  v_variant_description text;
  v_variant_turnaround text;
  v_variant_price_minor bigint;
  v_variant_deleted_at timestamptz;
  v_enquiry_id uuid := gen_random_uuid();
  v_opener_message_id text := 'msg_' || encode(gen_random_bytes(12), 'hex');
  v_conversation_candidate text := 'cnv_' || encode(gen_random_bytes(12), 'hex');
begin
  -- Guard: a creator cannot hire themselves.
  if p_customer_user_id = p_creator_user_id then
    raise exception 'self_enquiry_forbidden' using errcode = 'P0001';
  end if;

  -- 0. Idempotency fast-path.
  select * into v_existing
    from hire_enquiries
   where customer_user_id = p_customer_user_id
     and client_request_id = p_client_request_id;
  if found then
    return query
      select v_existing.id, v_existing.conversation_id,
             v_existing.opener_message_id, false;
    return;
  end if;

  -- 1. Pair-level advisory lock so two parallel first-enquiries between the
  --    same customer+creator serialise the conversation find-or-create.
  perform pg_advisory_xact_lock(
    hashtextextended(
      p_customer_user_id::text || ':' || p_creator_user_id::text, 0
    )
  );

  -- 2. Load product + variant under row lock. Reject on soft-delete.
  select name, description, currency, price_minor, product_kind, soft_deleted_at
    into v_product_title, v_product_description, v_product_currency,
         v_product_price_minor, v_product_kind, v_product_soft_deleted
    from products
   where id = p_product_id
   for update;
  if not found then
    raise exception 'product_not_found' using errcode = 'P0002';
  end if;
  if v_product_kind <> 'creator_service' then
    raise exception 'product_not_a_creator_service' using errcode = 'P0003';
  end if;
  if v_product_soft_deleted is not null then
    raise exception 'product_soft_deleted' using errcode = 'P0004';
  end if;

  if p_variant_id is not null then
    -- Variant price column is `price_minor_override` (0010:75): nullable
    -- integer meaning "override product.price_minor for this variant" or
    -- "fall back to the product price" when null. Earlier drafts of this
    -- migration referenced a non-existent `price_minor` column here;
    -- Stage E (2026-12-26) corrects that against the authoritative 0010
    -- schema BEFORE first database application. 0014:53-56 only adds
    -- `description`, `turnaround` and `deleted_at` — it never introduces
    -- a plain `price_minor` column.
    select label, description, turnaround, price_minor_override, deleted_at
      into v_variant_label, v_variant_description, v_variant_turnaround,
           v_variant_price_minor, v_variant_deleted_at
      from product_variants
     where id = p_variant_id and product_id = p_product_id
     for update;
    if not found then
      raise exception 'variant_not_found' using errcode = 'P0005';
    end if;
    if v_variant_deleted_at is not null then
      raise exception 'variant_soft_deleted' using errcode = 'P0006';
    end if;
  end if;

  -- 3. Conversation find-or-create. conversations.unique(owner,visitor)
  --    is enforced in 0001_init.sql. Visitor = customer; owner = creator.
  insert into conversations (
    id, owner_user_id, visitor_user_id, status,
    first_message_preview, created_at, updated_at, last_message_at
  ) values (
    v_conversation_candidate,
    p_creator_user_id, p_customer_user_id, 'pending',
    left(p_first_message_body, 120), p_now, p_now, p_now
  )
  on conflict (owner_user_id, visitor_user_id) do update
    set last_message_at = p_now, updated_at = p_now
  returning id into v_conversation_id;

  -- 4. HireEnquiry row with snapshots.
  insert into hire_enquiries (
    id, customer_user_id, creator_user_id, product_id, variant_id,
    conversation_id, opener_message_id,
    service_title_snapshot, service_description_snapshot,
    variant_label_snapshot, variant_description_snapshot,
    indicative_price_minor_snapshot, indicative_price_currency_snapshot,
    indicative_turnaround_snapshot, product_kind_snapshot,
    status, created_at, updated_at, client_request_id
  ) values (
    v_enquiry_id, p_customer_user_id, p_creator_user_id, p_product_id, p_variant_id,
    v_conversation_id, v_opener_message_id,
    v_product_title, v_product_description,
    v_variant_label, v_variant_description,
    coalesce(v_variant_price_minor, v_product_price_minor), v_product_currency,
    v_variant_turnaround, 'creator_service',
    'open', p_now, p_now, p_client_request_id
  );

  -- 5. Opener message. kind='hire_enquiry_opener' is only emittable here.
  --    Set the session flag that the messages_block_opener_kind_direct
  --    trigger (0022) checks, so this insert is permitted.
  perform set_config('nex.allow_opener_insert', 'on', true);
  insert into messages (
    id, conversation_id, sender_user_id, body,
    kind, hire_enquiry_id,
    created_at
  ) values (
    v_opener_message_id, v_conversation_id, p_customer_user_id, p_first_message_body,
    'hire_enquiry_opener', v_enquiry_id,
    p_now
  );

  -- 6. Return.
  return query
    select v_enquiry_id, v_conversation_id, v_opener_message_id, true;
end;
$$;

comment on function create_hire_enquiry is
  'Single-transaction RPC that creates a Hire enquiry together with its '
  'opener message and (if needed) the host conversation. Idempotent on '
  '(customer_user_id, client_request_id). Snapshot columns are '
  'server-authoritative — the caller cannot supply a price.';

-- =============================================================================
-- Status transition RPC (defence-in-depth; application also enforces)
-- =============================================================================

create or replace function update_hire_enquiry_status(
  p_enquiry_id uuid,
  p_actor_user_id uuid,
  p_new_status text
)
returns hire_enquiries
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row hire_enquiries%rowtype;
  v_allowed boolean;
begin
  select * into v_row from hire_enquiries where id = p_enquiry_id for update;
  if not found then
    raise exception 'hire_enquiry_not_found' using errcode = 'P0001';
  end if;

  if p_actor_user_id <> v_row.customer_user_id
     and p_actor_user_id <> v_row.creator_user_id then
    raise exception 'hire_enquiry_not_participant' using errcode = 'P0002';
  end if;

  -- Permitted transitions. open → agreed_in_chat / customer_withdrawn /
  -- creator_declined / abandoned. agreed_in_chat → customer_withdrawn /
  -- creator_declined. Terminal → nothing.
  v_allowed := false;
  if v_row.status = 'open' and p_new_status in (
    'agreed_in_chat','customer_withdrawn','creator_declined','abandoned'
  ) then
    v_allowed := true;
  end if;
  if v_row.status = 'agreed_in_chat' and p_new_status in (
    'customer_withdrawn','creator_declined'
  ) then
    v_allowed := true;
  end if;

  -- Role-gated transitions:
  if p_new_status = 'customer_withdrawn'
     and p_actor_user_id <> v_row.customer_user_id then
    v_allowed := false;
  end if;
  if p_new_status = 'creator_declined'
     and p_actor_user_id <> v_row.creator_user_id then
    v_allowed := false;
  end if;

  if not v_allowed then
    raise exception 'hire_enquiry_transition_forbidden' using errcode = 'P0003';
  end if;

  update hire_enquiries
     set status = p_new_status,
         updated_at = now()
   where id = p_enquiry_id
   returning * into v_row;

  return v_row;
end;
$$;

comment on function update_hire_enquiry_status is
  'Role-gated status transition for hire_enquiries. Only the customer may '
  'withdraw; only the creator may decline. Terminal states cannot re-open.';
