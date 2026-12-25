-- NEX migration 0015 — HireEnquiry table + FK binding on messages.
--
-- STATUS: AUTHORED, NOT APPLIED. Do not run without explicit owner authorisation.
--
-- Scope: materialise the HireEnquiry entity documented in
-- CREATOR-SERVICES-FINAL-RECONCILIATION §3 and SUPABASE-MIGRATION-READINESS
-- §2.5. The entity holds an immutable server-authoritative snapshot of the
-- creator-service product + variant at the moment the enquiry is created, so
-- later product edits/deletes do not retroactively change the enquiry record
-- the customer and creator agreed on.
--
-- Invariants encoded here:
--   * Snapshot columns are write-once at insert. Updates rejected by RLS +
--     trigger (trigger defence-in-depth authored in 0022).
--   * `on delete restrict` on product_id/variant_id — a creator-service
--     product cannot be hard-deleted while an enquiry references it; only
--     soft-delete via products.soft_deleted_at (0010) is permitted.
--   * `unique (customer_user_id, client_request_id)` is the DB-level
--     idempotency guarantee against duplicate submits.
--   * `status` lifecycle: open → agreed_in_chat | customer_withdrawn
--     | creator_declined | abandoned. Terminal states are the latter three;
--     'open' and 'agreed_in_chat' are the "open" set referenced by the
--     productKind guardrail.
--
-- Depends on: 0001_init.sql (users, conversations, messages), 0010_products.sql
-- (products enriched), 0014 (product_kind, messages discriminator).
--
-- Governance: not applied by this file.
--
-- Rollback: NOT bundled.

create extension if not exists pgcrypto;  -- for gen_random_uuid()

-- =============================================================================
-- HireEnquiries
-- =============================================================================

create table if not exists hire_enquiries (
  id uuid primary key default gen_random_uuid(),
  customer_user_id uuid not null references users(id) on delete restrict,
  creator_user_id uuid not null references users(id) on delete restrict,
  product_id text not null references products(id) on delete restrict,
  variant_id text references product_variants(id) on delete restrict,
  conversation_id text not null references conversations(id) on delete restrict,
  opener_message_id text not null references messages(id) on delete restrict,

  -- Immutable server-authoritative snapshots at enquiry time.
  service_title_snapshot text not null,
  service_description_snapshot text not null,
  variant_label_snapshot text,
  variant_description_snapshot text,
  indicative_price_minor_snapshot bigint,
  indicative_price_currency_snapshot text,
  indicative_turnaround_snapshot text,
  product_kind_snapshot text not null check (product_kind_snapshot in ('creator_service')),

  -- Lifecycle.
  status text not null default 'open' check (status in (
    'open',
    'agreed_in_chat',
    'customer_withdrawn',
    'creator_declined',
    'abandoned'
  )),

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  -- Idempotency key supplied by client; fast-path dedup inside
  -- create_hire_enquiry().
  client_request_id text not null,
  unique (customer_user_id, client_request_id),

  -- Self-consistency: a creator may not hire themselves.
  check (customer_user_id <> creator_user_id)
);

create index if not exists idx_hire_enquiries_creator_status
  on hire_enquiries (creator_user_id, status);

create index if not exists idx_hire_enquiries_customer_status
  on hire_enquiries (customer_user_id, status);

create index if not exists idx_hire_enquiries_product
  on hire_enquiries (product_id);

-- =============================================================================
-- FK on messages.hire_enquiry_id now that the parent table exists
-- =============================================================================

alter table if exists messages
  drop constraint if exists messages_hire_enquiry_id_fkey;

alter table if exists messages
  add constraint messages_hire_enquiry_id_fkey
    foreign key (hire_enquiry_id)
    references hire_enquiries(id)
    on delete restrict;

-- =============================================================================
-- Snapshot-immutability enforcement (defence-in-depth; application also enforces)
-- =============================================================================

create or replace function hire_enquiries_block_snapshot_updates()
returns trigger
language plpgsql
as $$
begin
  if (new.service_title_snapshot is distinct from old.service_title_snapshot)
     or (new.service_description_snapshot is distinct from old.service_description_snapshot)
     or (new.variant_label_snapshot is distinct from old.variant_label_snapshot)
     or (new.variant_description_snapshot is distinct from old.variant_description_snapshot)
     or (new.indicative_price_minor_snapshot is distinct from old.indicative_price_minor_snapshot)
     or (new.indicative_price_currency_snapshot is distinct from old.indicative_price_currency_snapshot)
     or (new.indicative_turnaround_snapshot is distinct from old.indicative_turnaround_snapshot)
     or (new.product_id is distinct from old.product_id)
     or (new.variant_id is distinct from old.variant_id)
     or (new.customer_user_id is distinct from old.customer_user_id)
     or (new.creator_user_id is distinct from old.creator_user_id)
     or (new.conversation_id is distinct from old.conversation_id)
     or (new.opener_message_id is distinct from old.opener_message_id)
     or (new.client_request_id is distinct from old.client_request_id)
  then
    raise exception 'hire_enquiry_snapshot_immutable'
      using errcode = 'P0001';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists hire_enquiries_block_snapshot_updates_trg on hire_enquiries;

create trigger hire_enquiries_block_snapshot_updates_trg
before update on hire_enquiries
for each row
execute function hire_enquiries_block_snapshot_updates();
