-- =====================================================================
-- Migration 0051 — Payment Cards (seller bank accounts + chat snapshot)
-- =====================================================================
-- Status: AUTHORED, NOT APPLIED. Owner approval required before apply.
--
-- Target project: yhjbhovxzjpfsdktqenb (canonical NX Supabase per
--                 CLAUDE.md § 8.a, sealed 2026-12-26). The ref
--                 `ijvqdvsvwtwxzcqmoqit` is nexapp's project and
--                 `msdonkkechxzgagyguoe` is BLACKLISTED for NX.
-- Author:   Claude Code
-- Date:     2026-12-30
-- Directive: project_nx_payment_cards_and_move_to_live.md (owner sealed
--            2026-12-30). Reserves migration 0050 for the chat-dedup
--            workstream (per project_nx_friends_chat_architecture_
--            doctrine_2026-12-29) — intentionally skipped here.
--
-- Scope
--   Introduces the "Payment Cards" feature:
--     1. Seller-owned bank-account records (multi-currency, multi-country).
--     2. A new `messages.kind = 'payment_card_v1'` discriminator that
--        carries a SNAPSHOT of the chosen account at send time, so later
--        edits to the seller's saved account do NOT retroactively mutate
--        a chat card already delivered to a customer.
--     3. Server-enforced 72-hour expiry on the sensitive snapshot payload.
--        Expiry is a database column (`card_expires_at`), NOT a JS
--        visibility flag. A security-definer reader (added in a follow-up
--        migration or wired in app layer) masks the payload after expiry.
--
-- Doctrine
--   • Strictly additive — no DROP TABLE, no ALTER COLUMN TYPE, no DELETE.
--   • Reuses canonical `users` and `messages` schemas (no second product
--     system, no parallel chat table) per owner directive § 3.
--   • Soft-delete on `payment_accounts` (`soft_deleted_at`) so historical
--     snapshots in chat remain intact when a seller later removes an
--     account — the snapshot in `messages.payment_card_payload` is the
--     authoritative record for any posted card.
--   • RLS policies are sketched below (commented) in the 0001_init
--     style. Enabling them in production is a separate owner-approved
--     step (see 0006_rls_lockdown.sql precedent).
--
-- Depends on: 0001_init.sql (users, messages), 0014_product_kind_and_
--             message_discriminator.sql (messages.kind + soft-delete
--             columns).
--
-- Rollback: `0051_payment_cards_rollback.sql` — authored separately before
--           any apply, against the then-current state.

-- =============================================================================
-- Table: payment_accounts
-- =============================================================================
-- Seller's saved bank accounts. Each row = one card the seller can send
-- in chat. `account_details` is a free-form jsonb to accommodate per-country
-- field sets (UK sort/account, EU IBAN/BIC, US routing/account, IDR bank/
-- branch/account, etc.) without proliferating nullable columns.

create table if not exists payment_accounts (
  id uuid primary key,
  owner_user_id uuid not null references users(id) on delete cascade,
  label text not null,
  currency text not null,
  country_iso text not null,
  holder_name text not null,
  bank_name text not null,
  account_details jsonb not null default '{}'::jsonb,
  qr_asset_id text,
  is_default_for_currency boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  soft_deleted_at timestamptz,
  constraint payment_accounts_currency_fmt
    check (char_length(currency) = 3 and currency = upper(currency)),
  constraint payment_accounts_country_fmt
    check (char_length(country_iso) = 2 and country_iso = upper(country_iso))
);

-- Fast lookup: a seller's non-deleted accounts grouped by currency.
create index if not exists idx_payment_accounts_owner_currency
  on payment_accounts (owner_user_id, currency)
  where soft_deleted_at is null;

-- At most one default per (owner, currency). Enforced partial unique index
-- so sellers may have multiple accounts per currency with exactly one
-- marked default.
create unique index if not exists uniq_payment_accounts_default_per_ccy
  on payment_accounts (owner_user_id, currency)
  where is_default_for_currency = true and soft_deleted_at is null;

-- =============================================================================
-- Messages — extend kind discriminator + snapshot payload + expiry
-- =============================================================================
-- Adds:
--   kind value 'payment_card_v1'
--   payment_card_payload jsonb — SNAPSHOT at send time (holder, bank,
--     account_details, currency, country_iso, qr_asset_id).
--   card_expires_at timestamptz — server-enforced 72h expiry.
--
-- The messages.kind CHECK in 0014 was created with an auto-generated name.
-- We drop (if exists) the known anonymous constraint via a DO block, then
-- add a named constraint that includes the new value. Pattern mirrors
-- defensive constraint rewrites elsewhere in this tree.

alter table if exists messages
  add column if not exists payment_card_payload jsonb,
  add column if not exists card_expires_at timestamptz,
  add column if not exists payment_account_id uuid
    references payment_accounts(id) on delete set null;

do $$
declare
  conname text;
begin
  select c.conname into conname
  from pg_constraint c
  join pg_class t on t.oid = c.conrelid
  where t.relname = 'messages'
    and c.contype = 'c'
    and pg_get_constraintdef(c.oid) ilike '%kind%hire_enquiry_opener%';
  if conname is not null then
    execute format('alter table messages drop constraint %I', conname);
  end if;
end$$;

alter table if exists messages
  add constraint messages_kind_check
    check (kind in (
      'text',
      'hire_enquiry_opener',
      'work_order_opener',
      'payment_card_v1'
    ));

-- When a message is kind='payment_card_v1' the snapshot MUST be present
-- and expiry MUST be set. Any other kind MUST NOT carry a payload. A
-- row-level check keeps kind ↔ payload ↔ expiry mutually consistent.
alter table if exists messages
  add constraint messages_payment_card_payload_consistency
    check (
      (kind = 'payment_card_v1'
        and payment_card_payload is not null
        and card_expires_at is not null)
      or
      (kind <> 'payment_card_v1'
        and payment_card_payload is null
        and card_expires_at is null)
    );

-- Index for the server-side expiry reader (masks payload after expiry).
create index if not exists idx_messages_payment_card_expiry
  on messages (card_expires_at)
  where kind = 'payment_card_v1' and deleted_at is null;

-- =============================================================================
-- RLS policy sketch (NOT enabled by this migration)
-- =============================================================================
-- Enabling RLS on payment_accounts and extending messages RLS is a
-- separate owner-approved step. The sketch below documents the intended
-- shape so reviewers can judge the end-state before apply.
--
-- alter table payment_accounts enable row level security;
--
-- -- Owner can read their own non-deleted accounts.
-- create policy payment_accounts_owner_read on payment_accounts
--   for select using (owner_user_id = auth.uid() and soft_deleted_at is null);
--
-- -- Owner can insert/update/soft-delete their own accounts.
-- create policy payment_accounts_owner_write on payment_accounts
--   for all using (owner_user_id = auth.uid())
--   with check (owner_user_id = auth.uid());
--
-- -- Messages RLS (already in 0022/0044) must be extended so that direct
-- -- inserts of kind='payment_card_v1' from a non-service-role client are
-- -- rejected. A security-definer RPC `send_payment_card(conversation_id,
-- -- payment_account_id)` snapshots the account into payment_card_payload
-- -- and stamps card_expires_at = now() + interval '72 hours' atomically.
-- -- Reads of expired cards return the message row with a masked payload
-- -- via a security-definer reader or a view.

-- =============================================================================
-- Comments
-- =============================================================================
-- Snapshot discipline (sealed 2026-12-30):
--   Editing or soft-deleting a row in payment_accounts MUST NOT alter any
--   messages.payment_card_payload already written. The snapshot in the
--   message row is the authoritative customer-facing record. The FK
--   messages.payment_account_id is `on delete set null` precisely so that
--   a hard-deleted account (should it ever occur) does not cascade into
--   the chat history.
--
-- Expiry policy:
--   72 hours is enforced by card_expires_at at write time AND by the
--   reader at read time. No browser-only hide. If an RPC masks the
--   payload after expiry, it returns a minimal envelope ({ currency,
--   country_iso, holder_name_initial }) so the conversation still shows
--   that a card was sent, without the sensitive details.
--
-- Payment processing (reaffirmed from owner directive § 4):
--   Sending a payment card MUST NOT mark any order as paid. This
--   migration introduces no `paid_at`, no `settlement_id`, and no link
--   between payment_accounts and orders. Reconciliation is manual by
--   the seller until a separate payments-processing workstream is
--   explicitly authorised.
