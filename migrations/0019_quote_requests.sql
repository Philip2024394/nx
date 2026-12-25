-- NEX migration 0019 — QuoteRequest table + create_quote_request() RPC.
--
-- STATUS: AUTHORED, NOT APPLIED. Do not run without explicit owner authorisation.
--
-- Scope: migrate the TypeScript-only QuoteRequest entity (src/lib/types.ts:
-- 449-470) into Postgres with a single-transaction RPC. Today the
-- /api/quotes flow writes a QuoteRequest row, then a conversation, then a
-- message, then back-fills quote.messageId — five sequential JSON writes with
-- a documented dangling-messageId class (SUPABASE-MIGRATION-READINESS §6.2).
-- This migration eliminates that class by making the writes atomic.
--
-- Depends on: 0001_init.sql (users, conversations, messages, products),
-- 0010_products.sql (products enriched), 0014 (messages.kind + deleted_at).
--
-- Governance: not applied by this file.

create extension if not exists pgcrypto;

-- =============================================================================
-- QuoteRequests
-- =============================================================================

create table if not exists quote_requests (
  id uuid primary key default gen_random_uuid(),
  customer_user_id uuid not null references users(id) on delete restrict,
  seller_user_id uuid not null references users(id) on delete restrict,
  product_id text not null references products(id) on delete restrict,
  variant_id text references product_variants(id) on delete restrict,
  conversation_id text not null references conversations(id) on delete restrict,
  first_message_id text not null references messages(id) on delete restrict,

  -- Immutable snapshot at request time.
  product_title_snapshot text not null,
  product_price_minor_snapshot bigint not null,
  product_currency_snapshot text not null,
  quantity int not null check (quantity >= 1),
  customer_message_snapshot text not null,

  status text not null default 'open' check (status in (
    'open','accepted','declined','withdrawn','completed','abandoned'
  )),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  client_request_id text not null,
  unique (customer_user_id, client_request_id)
);

create index if not exists idx_quote_requests_seller_status
  on quote_requests (seller_user_id, status);

create index if not exists idx_quote_requests_customer_status
  on quote_requests (customer_user_id, status);

-- =============================================================================
-- create_quote_request RPC
-- =============================================================================

create or replace function create_quote_request(
  p_customer_user_id uuid,
  p_seller_user_id uuid,
  p_product_id text,
  p_variant_id text,
  p_quantity int,
  p_client_request_id text,
  p_first_message_body text,
  p_now timestamptz default now()
)
returns table (
  quote_id uuid,
  conversation_id text,
  first_message_id text,
  is_new boolean
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_existing quote_requests%rowtype;
  v_conv_id text;
  v_conv_candidate text := 'cnv_' || encode(gen_random_bytes(12), 'hex');
  v_msg_id text := 'msg_' || encode(gen_random_bytes(12), 'hex');
  v_quote_id uuid := gen_random_uuid();
  v_product_name text;
  v_product_price bigint;
  v_product_currency text;
  v_product_soft_deleted timestamptz;
begin
  if p_customer_user_id = p_seller_user_id then
    raise exception 'self_quote_forbidden' using errcode = 'P0001';
  end if;

  -- Idempotency fast-path.
  select * into v_existing
    from quote_requests
   where customer_user_id = p_customer_user_id
     and client_request_id = p_client_request_id;
  if found then
    return query
      select v_existing.id, v_existing.conversation_id,
             v_existing.first_message_id, false;
    return;
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended(
      p_customer_user_id::text || ':' || p_seller_user_id::text, 0
    )
  );

  -- Load product under row lock.
  select name, price_minor, currency, soft_deleted_at
    into v_product_name, v_product_price, v_product_currency, v_product_soft_deleted
    from products where id = p_product_id for update;
  if not found then
    raise exception 'product_not_found' using errcode = 'P0002';
  end if;
  if v_product_soft_deleted is not null then
    raise exception 'product_soft_deleted' using errcode = 'P0003';
  end if;

  -- Conversation upsert (owner=seller, visitor=customer).
  insert into conversations (
    id, owner_user_id, visitor_user_id, status,
    first_message_preview, created_at, updated_at, last_message_at
  ) values (
    v_conv_candidate,
    p_seller_user_id, p_customer_user_id, 'pending',
    left(p_first_message_body, 120), p_now, p_now, p_now
  )
  on conflict (owner_user_id, visitor_user_id) do update
    set last_message_at = p_now, updated_at = p_now
  returning id into v_conv_id;

  -- First message (ordinary text kind — QuoteRequest does not use its own
  -- opener kind; the QuoteRequest row is the authoritative record).
  insert into messages (
    id, conversation_id, sender_user_id, body, kind, created_at
  ) values (
    v_msg_id, v_conv_id, p_customer_user_id, p_first_message_body, 'text', p_now
  );

  -- QuoteRequest row.
  insert into quote_requests (
    id, customer_user_id, seller_user_id, product_id, variant_id,
    conversation_id, first_message_id,
    product_title_snapshot, product_price_minor_snapshot,
    product_currency_snapshot, quantity, customer_message_snapshot,
    status, created_at, updated_at, client_request_id
  ) values (
    v_quote_id, p_customer_user_id, p_seller_user_id, p_product_id, p_variant_id,
    v_conv_id, v_msg_id,
    v_product_name, v_product_price, v_product_currency,
    p_quantity, p_first_message_body,
    'open', p_now, p_now, p_client_request_id
  );

  return query
    select v_quote_id, v_conv_id, v_msg_id, true;
end;
$$;

comment on function create_quote_request is
  'Single-transaction RPC replacing the five sequential JSON writes of the '
  'legacy QuoteRequest flow. Idempotent on (customer_user_id, '
  'client_request_id).';
