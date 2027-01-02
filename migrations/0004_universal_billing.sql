-- =============================================================
-- Migration 0004 — NEX Universal Billing
-- =============================================================
-- Status: REVIEW ONLY. Not applied to any Supabase project. Apply
-- only after owner authorises Stage-2 on the Vault workstream
-- *and* re-authorises extension beyond Vault scope.
--
-- Builds on 0003_vault.sql. Introduces:
--   * `customers`            — owner_id ↔ stripe_customer_id
--   * `purchases`            — one-time purchase ledger
--   * `policy_acceptances`   — recorded pre-confirm policy versions
--   * `entitlement_grants`   — per-capability grants (replaces
--                              single-row `entitlements` doctrine
--                              with a per-capability model while
--                              preserving the old table as a
--                              derived view for backwards-compat)
--
-- All owner_id columns are `text` to match NEX 32-char hex ids
-- (see 0003_vault.sql note).
-- =============================================================

-- -------------------------------------------------------------
-- customers
-- -------------------------------------------------------------
create table if not exists customers (
  owner_id              text primary key,
  provider              text not null default 'stripe',
  provider_customer_id  text not null,
  email                 text,
  country               text,              -- ISO 3166-1 alpha-2
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  unique (provider, provider_customer_id)
);

create index if not exists customers_provider_cust_idx
  on customers (provider, provider_customer_id);

-- -------------------------------------------------------------
-- purchases — one-time payments ledger
-- -------------------------------------------------------------
create table if not exists purchases (
  id                        uuid primary key default gen_random_uuid(),
  owner_id                  text not null,
  provider                  text not null default 'stripe',
  provider_payment_intent   text not null,
  provider_checkout_session text,
  package_code              text not null,
  capability_codes          text[] not null,
  amount_minor              bigint not null,
  currency                  text not null,
  status                    text not null,        -- succeeded|refunded|failed|pending
  policy_version            text,
  policy_accepted_at        timestamptz,
  transaction_reference     text,                 -- human-visible NEX ref
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now(),
  unique (provider, provider_payment_intent)
);

create index if not exists purchases_owner_idx on purchases (owner_id, created_at desc);

-- -------------------------------------------------------------
-- policy_acceptances — records the policy version a user clicked
-- "I agree" against, with the transaction reference it applies to.
-- -------------------------------------------------------------
create table if not exists policy_acceptances (
  id                       uuid primary key default gen_random_uuid(),
  owner_id                 text not null,
  package_code             text not null,
  policy_version           text not null,
  transaction_reference    text,
  provider_checkout_session text,
  accepted_at              timestamptz not null default now(),
  ip_fingerprint           text,              -- hashed, not raw
  user_agent_fingerprint   text
);
create index if not exists policy_acceptances_owner_idx
  on policy_acceptances (owner_id, accepted_at desc);

-- -------------------------------------------------------------
-- entitlement_grants — per-capability entitlement table.
-- Supersedes the single-row `entitlements` doctrine with a model
-- that supports owning multiple capabilities independently.
-- -------------------------------------------------------------
create table if not exists entitlement_grants (
  owner_id           text not null,
  capability_code    text not null,
  source             text not null,            -- 'subscription' | 'purchase' | 'trial'
  source_ref         text,                     -- subscription id or purchase id
  state              text not null,            -- 'active' | 'grace' | 'expired' | 'revoked'
  active_from        timestamptz not null default now(),
  active_until       timestamptz,
  grace_until        timestamptz,
  updated_at         timestamptz not null default now(),
  primary key (owner_id, capability_code)
);
create index if not exists entitlement_grants_state_idx
  on entitlement_grants (state, active_until);

-- -------------------------------------------------------------
-- RLS — owner-scoped reads; writes via service_role only.
-- -------------------------------------------------------------
alter table customers              enable row level security;
alter table purchases              enable row level security;
alter table policy_acceptances     enable row level security;
alter table entitlement_grants     enable row level security;

-- Postgres has no IF NOT EXISTS on CREATE POLICY; drop-then-create is
-- the idempotent idiom (fix 2027-01-02).
drop policy if exists customers_select_own on customers;
create policy customers_select_own
  on customers for select
  using (auth.uid()::text = owner_id);

drop policy if exists purchases_select_own on purchases;
create policy purchases_select_own
  on purchases for select
  using (auth.uid()::text = owner_id);

drop policy if exists policy_acceptances_select_own on policy_acceptances;
create policy policy_acceptances_select_own
  on policy_acceptances for select
  using (auth.uid()::text = owner_id);

drop policy if exists entitlement_grants_select_own on entitlement_grants;
create policy entitlement_grants_select_own
  on entitlement_grants for select
  using (auth.uid()::text = owner_id);

-- No insert/update/delete policies for non-service-role identities.
-- The webhook (service_role) is the only writer for all four tables.
