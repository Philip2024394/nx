-- NEX migration 0028 — Extend hire_enquiries with the customer's agreed
-- scope snapshot (owner directive 2026-12-26 pm).
--
-- STATUS: AUTHORED, NOT APPLIED. Do not run without explicit owner authorisation.
--
-- Context: the original hire_enquiries snapshot (0015) captures only the
-- service-side indicative values (service title/description, variant
-- label/description, indicative price, indicative turnaround). It does NOT
-- carry the customer's agreed scope description, deliverables, committed
-- price, currency, deadline or milestones. The activate_work_order RPC
-- (0021) requires all of those as non-trivial inputs.
--
-- Rather than letting the browser supply those values at accept time
-- (which would violate "do not trust arbitrary browser-submitted values on
-- accept"), we move the customer's agreed terms into the enquiry row at
-- CREATION time as an immutable snapshot. The creator's accept then calls
-- activate_work_order using the enquiry's own snapshot values — the
-- server never trusts a scope field submitted to the accept endpoint.
--
-- Columns added here:
--   customer_scope_description  text        — the agreed scope, free-text.
--   customer_deliverables       jsonb       — structured deliverables list.
--   customer_price_minor        bigint      — committed price, in minor units.
--   customer_currency           text(3)     — ISO 4217 currency code.
--   customer_deadline_at        timestamptz — hard deadline (must be future
--                                             at accept time; checked by
--                                             activate_work_order).
--   customer_milestones         jsonb       — optional milestone structure.
--
-- All columns are nullable at the schema level so existing (pre-0028) rows
-- remain valid. The accept RPC (0029) refuses to activate any enquiry
-- where the required subset is null — that is where the "complete
-- snapshot or scope-confirmation required" rule is enforced in code.
--
-- The snapshot-immutability trigger from 0015 is REPLACED here (function
-- body only — same signature) to also defend the new columns, so once the
-- enquiry is written these terms cannot be rewritten in place.
--
-- Depends on: 0015 (hire_enquiries + trigger).
-- Governance: not applied by this file.
-- Rollback: not bundled.

alter table hire_enquiries
  add column if not exists customer_scope_description text,
  add column if not exists customer_deliverables      jsonb,
  add column if not exists customer_price_minor       bigint,
  add column if not exists customer_currency          text,
  add column if not exists customer_deadline_at       timestamptz,
  add column if not exists customer_milestones        jsonb;

-- Keep currency as ISO 4217 when present.
alter table hire_enquiries
  drop constraint if exists hire_enquiries_customer_currency_shape;
alter table hire_enquiries
  add constraint hire_enquiries_customer_currency_shape
    check (customer_currency is null or char_length(customer_currency) = 3);

-- Reject negative prices if provided.
alter table hire_enquiries
  drop constraint if exists hire_enquiries_customer_price_nonneg;
alter table hire_enquiries
  add constraint hire_enquiries_customer_price_nonneg
    check (customer_price_minor is null or customer_price_minor >= 0);

-- =============================================================================
-- Replace the snapshot-immutability trigger to also defend the new columns.
-- Same signature, extended column list. Preserves updated_at touch
-- behaviour from 0015.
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
     -- Customer-agreed scope snapshot (0028):
     or (new.customer_scope_description is distinct from old.customer_scope_description)
     or (new.customer_deliverables is distinct from old.customer_deliverables)
     or (new.customer_price_minor is distinct from old.customer_price_minor)
     or (new.customer_currency is distinct from old.customer_currency)
     or (new.customer_deadline_at is distinct from old.customer_deadline_at)
     or (new.customer_milestones is distinct from old.customer_milestones)
  then
    raise exception 'hire_enquiry_snapshot_immutable'
      using errcode = 'P0001';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

-- Trigger from 0015 is already bound to this function name; no re-create needed.
