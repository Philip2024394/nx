-- NEX migration 0030 — Extend create_hire_enquiry() to capture the
-- customer's agreed scope snapshot at enquiry creation time.
--
-- STATUS: AUTHORED, NOT APPLIED. Do not run without explicit owner authorisation.
--
-- Stage D · Priority 2 (owner-sealed 2026-12-26). The Stage C audit
-- confirmed the existing create_hire_enquiry() signature (0016) accepts
-- no customer_* scope params, so every row it INSERTs leaves all six
-- customer_* columns NULL. accept_hire_enquiry() (0029) then correctly
-- refuses to activate with errcode P0004 missing_scope_snapshot.
--
-- Fix: extend the RPC signature with six new params carrying the
-- customer's agreed terms, and INSERT them into the enquiry row at the
-- same transaction as the opener message. The columns themselves (0028)
-- plus the immutability trigger (0028, replacing the 0015 trigger)
-- continue to enforce that these values cannot be rewritten afterwards.
--
-- Sealed rules:
--   • Snapshot is CAPTURED FROM THE REQUEST BODY on the create endpoint
--     — not inferred, not defaulted from the product. The route-layer
--     zod schema validates shape, this RPC validates ranges.
--   • Deadline MUST be strictly > p_now. Rejected with errcode P0007
--     (deadline_must_be_future). This is stricter than the accept RPC,
--     which also checks the deadline but at accept time — catching it
--     at create time stops a dead-at-birth enquiry from being minted.
--   • Price MUST be non-negative when provided. Currency MUST be a
--     3-char ISO 4217 code when provided. Check constraints on the
--     columns (0028) remain the authoritative DB-side guard; this RPC
--     raises friendlier error codes for the application layer.
--   • Deliverables and milestones are JSON blobs validated at the app
--     layer (zod) — the DB stores them opaquely in jsonb. No schema
--     claim beyond "parseable JSON" is made here.
--
-- Signature compatibility:
--   This migration DROPS the earlier six-plus-timestamp signature from
--   0016 and re-creates `create_hire_enquiry` with the extended param
--   list. Postgres cannot `create or replace` across different argument
--   lists. If 0016 was applied first, the DROP removes the older
--   overload cleanly; if 0016 was never applied, the DROP is a no-op
--   (IF EXISTS). The function name is retained so the Supabase JS
--   client (`client.rpc("create_hire_enquiry", {...})`) does not need
--   to change.
--
-- Backwards compatibility:
--   The six new params are all NULLABLE at the signature level so that
--   existing callers (migration tests, draft scripts) can keep passing
--   the original six params by naming. The RPC itself raises if any of
--   the four "required-for-accept" fields are null — see below for the
--   exact list, matched to accept_hire_enquiry's missing_scope_snapshot
--   guard (0029).
--
-- Depends on: 0016 (prior function), 0028 (customer_* columns + trigger).
-- Governance: not applied by this file.

-- =============================================================================
-- Drop the older signature so the replacement can land cleanly.
-- =============================================================================

drop function if exists create_hire_enquiry(
  uuid, uuid, text, text, text, text, timestamptz
);

-- =============================================================================
-- create_hire_enquiry (extended with customer_* scope params)
-- =============================================================================

create or replace function create_hire_enquiry(
  p_customer_user_id uuid,
  p_creator_user_id uuid,
  p_product_id text,
  p_variant_id text,
  p_client_request_id text,
  p_first_message_body text,
  -- Customer scope snapshot. Four are required for a valid accept
  -- downstream; deliverables + milestones are optional per 0029.
  p_customer_scope_description text default null,
  p_customer_deliverables jsonb default null,
  p_customer_price_minor bigint default null,
  p_customer_currency text default null,
  p_customer_deadline_at timestamptz default null,
  p_customer_milestones jsonb default null,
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
  v_variant_price_minor bigint;
  v_variant_turnaround text;
  v_variant_deleted_at timestamptz;
  v_conversation_candidate text;
  v_enquiry_id uuid := gen_random_uuid();
  v_opener_message_id text := 'msg_' || replace(gen_random_uuid()::text, '-', '');
  v_customer_scope text;
  v_customer_currency text;
begin
  -- 0. Fast path — idempotency on (customer, client_request_id).
  select * into v_existing
  from hire_enquiries
  where customer_user_id = p_customer_user_id
    and client_request_id = p_client_request_id
  limit 1;

  if found then
    -- Return the previously-minted row unchanged. Scope params are
    -- ignored on replay because the enquiry row is now immutable — see
    -- hire_enquiries_block_snapshot_updates trigger (0028).
    return query
      select v_existing.id,
             v_existing.conversation_id,
             v_existing.opener_message_id,
             false;
    return;
  end if;

  -- 1. Validate customer scope snapshot. We catch the obvious NULL /
  --    shape issues HERE so the error surfaces at the create endpoint
  --    with a specific code; downstream guards in accept_hire_enquiry
  --    remain as defence-in-depth (migrations/0029:91–100).
  v_customer_scope := nullif(btrim(coalesce(p_customer_scope_description, '')), '');
  if v_customer_scope is null then
    raise exception 'missing_scope_description' using errcode = 'P0008';
  end if;
  if p_customer_price_minor is null or p_customer_price_minor < 0 then
    raise exception 'missing_or_invalid_price' using errcode = 'P0009';
  end if;
  v_customer_currency := upper(coalesce(p_customer_currency, ''));
  if char_length(v_customer_currency) <> 3 then
    raise exception 'missing_or_invalid_currency' using errcode = 'P0010';
  end if;
  if p_customer_deadline_at is null or p_customer_deadline_at <= p_now then
    raise exception 'deadline_must_be_future' using errcode = 'P0007';
  end if;

  -- 2. Self-enquiry guard (defence-in-depth; app layer also rejects).
  if p_customer_user_id = p_creator_user_id then
    raise exception 'self_enquiry_forbidden' using errcode = 'P0001';
  end if;

  -- 3. Per-pair advisory lock so two create requests from the same
  --    (customer, creator) pair cannot race the conversation upsert.
  perform pg_advisory_xact_lock(
    hashtextextended(
      p_customer_user_id::text || ':' || p_creator_user_id::text,
      0
    )
  );

  -- 4. Load the product under row lock + validate.
  --
  -- Column names here mirror the 0016 reference implementation exactly
  -- (0016:95): `name` (not `title`) and `soft_deleted_at` (not
  -- `deleted_at`). The `products` schema is established by 0001 (name)
  -- + 0010 (soft_deleted_at) + 0014 (product_kind).
  select name, description, currency, price_minor, product_kind, soft_deleted_at
    into v_product_title, v_product_description, v_product_currency,
         v_product_price_minor, v_product_kind, v_product_soft_deleted
  from products
  where id = p_product_id
  for update;

  if not found then
    raise exception 'product_not_found' using errcode = 'P0002';
  end if;
  if v_product_kind is distinct from 'creator_service' then
    raise exception 'product_not_a_creator_service' using errcode = 'P0003';
  end if;
  if v_product_soft_deleted is not null then
    raise exception 'product_soft_deleted' using errcode = 'P0004';
  end if;

  -- 5. Load variant if supplied.
  --
  -- The authoritative variant price column is `price_minor_override`
  -- (0010:75) — nullable, meaning "fall back to the product's
  -- price_minor". The coalesce at insert-time (step 7 below) still
  -- resolves to the product price when override is null, matching the
  -- indicative-price semantics documented on 0028. Prior drafts
  -- referenced a non-existent `price_minor` column here; 0030 fixes
  -- that for the extended RPC signature.
  if p_variant_id is not null then
    select label, description, price_minor_override, turnaround, deleted_at
      into v_variant_label, v_variant_description, v_variant_price_minor,
           v_variant_turnaround, v_variant_deleted_at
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

  -- 6. Conversation find-or-create. visitor = customer; owner = creator.
  v_conversation_candidate :=
    'conv_' || replace(gen_random_uuid()::text, '-', '');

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

  -- 7. HireEnquiry row with BOTH the indicative (product-side) and
  --    customer-agreed snapshots.
  insert into hire_enquiries (
    id, customer_user_id, creator_user_id, product_id, variant_id,
    conversation_id, opener_message_id,
    service_title_snapshot, service_description_snapshot,
    variant_label_snapshot, variant_description_snapshot,
    indicative_price_minor_snapshot, indicative_price_currency_snapshot,
    indicative_turnaround_snapshot, product_kind_snapshot,
    customer_scope_description, customer_deliverables,
    customer_price_minor, customer_currency,
    customer_deadline_at, customer_milestones,
    status, created_at, updated_at, client_request_id
  ) values (
    v_enquiry_id, p_customer_user_id, p_creator_user_id, p_product_id, p_variant_id,
    v_conversation_id, v_opener_message_id,
    v_product_title, v_product_description,
    v_variant_label, v_variant_description,
    coalesce(v_variant_price_minor, v_product_price_minor), v_product_currency,
    v_variant_turnaround, 'creator_service',
    v_customer_scope, p_customer_deliverables,
    p_customer_price_minor, v_customer_currency,
    p_customer_deadline_at, p_customer_milestones,
    'open', p_now, p_now, p_client_request_id
  );

  -- 8. Opener message. kind='hire_enquiry_opener' is only emittable
  --    through this RPC; the session flag defeats the direct-insert
  --    trigger (migrations/0022).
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

  -- 9. Return.
  return query
    select v_enquiry_id, v_conversation_id, v_opener_message_id, true;
end;
$$;

comment on function create_hire_enquiry is
  'Single-transaction RPC that creates a Hire enquiry together with its '
  'opener message and (if needed) the host conversation. Captures the '
  'customer-agreed scope snapshot (description, deliverables, price, '
  'currency, deadline, milestones) immutably. Idempotent on '
  '(customer_user_id, client_request_id). The caller never supplies a '
  'product price; indicative pricing is loaded from the product row.';

-- =============================================================================
-- Error-code allocation (extends 0016 which used P0001–P0006):
--   P0001  self_enquiry_forbidden        (existing)
--   P0002  product_not_found             (existing)
--   P0003  product_not_a_creator_service (existing)
--   P0004  product_soft_deleted          (existing)
--   P0005  variant_not_found             (existing)
--   P0006  variant_soft_deleted          (existing)
--   P0007  deadline_must_be_future       (0030 — matches accept RPC)
--   P0008  missing_scope_description     (0030)
--   P0009  missing_or_invalid_price      (0030)
--   P0010  missing_or_invalid_currency   (0030)
-- =============================================================================
