-- =====================================================================
-- NEX Vault + Business billing — review-only migration.
--
-- Target project: yhjbhovxzjpfsdktqenb (canonical NX Supabase per
--                 CLAUDE.md § 8.a, sealed 2026-12-26). The ref
--                 ijvqdvsvwtwxzcqmoqit is nexapp's production project
--                 and is BLOCKED for NX.
-- Status        : NOT APPLIED. Owner approval required before `supabase
--                 db push` / `psql` / `supabase migration up`.
--
-- Scope sealed  : 2026-12-21.
-- Covers        : vault_items, vault_auth, vault_quotas, subscriptions,
--                 billing_events, entitlements; RLS policies; storage
--                 bucket + storage.objects policy.
--
-- Three-layer billing doctrine enforced in schema:
--   plan intent  — not persisted (ephemeral Stripe Checkout params)
--   billing state — subscriptions + billing_events
--   entitlement  — entitlements (derived, never client-writable)
--
-- RLS stance    : default-deny on billing tables. No client writes to
--                 billing/entitlement rows. Service_role is the sole
--                 write path, triggered by signature-verified webhooks.
--
-- Rollback plan (reverse order):
--   DROP POLICY ... ON storage.objects;
--   DELETE FROM storage.buckets WHERE id = 'vault-media';
--   DROP TABLE entitlements, billing_events, subscriptions,
--              vault_quotas, vault_auth, vault_items CASCADE;
-- =====================================================================

-- Prerequisites: pgcrypto for gen_random_uuid()
create extension if not exists pgcrypto;

-- =====================================================================
-- VAULT ITEMS — one row per saved photo or video.
-- =====================================================================
create table if not exists vault_items (
  id                  uuid         primary key default gen_random_uuid(),
  owner_id            text         not null,
  kind                text         not null check (kind in ('photo', 'video')),
  storage_path        text         not null,
  size_bytes          bigint       not null check (size_bytes >= 0),
  mime_type           text         not null,
  saved_at            timestamptz  not null default now(),
  source_message_id   text,
  status              text         not null default 'active'
                      check (status in ('active', 'deleted')),
  deleted_at          timestamptz
);
create index if not exists vault_items_owner_saved_idx
  on vault_items (owner_id, saved_at desc)
  where status = 'active';
create unique index if not exists vault_items_storage_path_unique
  on vault_items (storage_path);

-- =====================================================================
-- VAULT AUTH — per-owner PIN + recovery code hashes.
-- =====================================================================
create table if not exists vault_auth (
  owner_id              text         primary key,
  pin_algo              text         not null default 'pbkdf2-sha256',
  pin_salt              bytea        not null,
  pin_hash              bytea        not null,
  pin_iterations        int          not null default 310000
                        check (pin_iterations >= 310000),
  recovery_algo         text         not null default 'pbkdf2-sha256',
  recovery_salt         bytea        not null,
  recovery_hash         bytea        not null,
  recovery_iterations   int          not null default 310000
                        check (recovery_iterations >= 310000),
  failed_attempts       int          not null default 0,
  cooldown_until        timestamptz,
  created_at            timestamptz  not null default now(),
  updated_at            timestamptz  not null default now()
);

-- =====================================================================
-- VAULT QUOTAS — bytes + item-count budget per owner.
-- =====================================================================
create table if not exists vault_quotas (
  owner_id      text         primary key,
  bytes_used    bigint       not null default 0 check (bytes_used >= 0),
  item_count    int          not null default 0 check (item_count >= 0),
  bytes_cap     bigint       not null default 5368709120,    -- 5 GiB default; owner-editable
  item_cap      int          not null default 10000,
  updated_at    timestamptz  not null default now()
);

-- =====================================================================
-- SUBSCRIPTIONS — provider-agnostic billing state.
-- 0001_init.sql declares a legacy `subscriptions` shape (user_id PK +
-- plan_id enum) that predates the three-layer billing doctrine. Drop
-- the legacy definition here so this file's shape is authoritative. The
-- legacy shape has never been populated in any live environment.
-- (fix 2027-01-02)
-- =====================================================================
drop table if exists subscriptions cascade;
create table if not exists subscriptions (
  id                        uuid         primary key default gen_random_uuid(),
  owner_id                  text         not null,
  provider                  text         not null check (provider in ('stripe', 'midtrans')),
  provider_customer_id      text         not null,
  provider_subscription_id  text         not null,
  plan_code                 text         not null,
  status                    text         not null,
  current_period_end        timestamptz,
  expired_at                timestamptz,
  created_at                timestamptz  not null default now(),
  updated_at                timestamptz  not null default now()
);
create unique index if not exists subscriptions_provider_sub_unique
  on subscriptions (provider, provider_subscription_id);
create index if not exists subscriptions_owner_idx
  on subscriptions (owner_id);

-- =====================================================================
-- BILLING EVENTS — append-only audit log, idempotent by event_id.
-- =====================================================================
create table if not exists billing_events (
  event_id             text         primary key,
  provider             text         not null,
  event_type           text         not null,
  signature_verified   boolean      not null,
  received_at          timestamptz  not null default now(),
  source               text         not null,
  payload_fingerprint  text         not null,
  previous_state       jsonb,
  new_state            jsonb,
  write_outcome        text         not null
                       check (write_outcome in ('applied', 'rejected', 'idempotent_skip'))
);

-- =====================================================================
-- ENTITLEMENTS — derived; sole table read by access gate.
-- =====================================================================
create table if not exists entitlements (
  owner_id      text         primary key,
  tier          text         not null default 'free'
                check (tier in ('free', 'business')),
  state         text         not null default 'active'
                check (state in ('active', 'grace', 'locked')),
  grace_until   timestamptz,
  updated_at    timestamptz  not null default now()
);

-- =====================================================================
-- ROW LEVEL SECURITY — enabled on every table from the moment it exists.
--
-- Vault tables: client can read/write OWN rows via auth.uid() match.
-- Billing tables: default-deny. Service_role is the sole writer.
--
-- NR-1 resolution: this RLS is Boundary A. Boundary B is the Next.js
-- route-handler ownership + entitlement re-check performed before any
-- service_role operation or signed-URL issue. Both must pass.
-- =====================================================================
alter table vault_items    enable row level security;
alter table vault_auth     enable row level security;
alter table vault_quotas   enable row level security;
alter table subscriptions  enable row level security;
alter table billing_events enable row level security;
alter table entitlements   enable row level security;

-- vault_items ----------------------------------------------------------
create policy vault_items_select_own on vault_items
  for select using (owner_id = auth.uid()::text);
create policy vault_items_insert_own on vault_items
  for insert with check (owner_id = auth.uid()::text);
create policy vault_items_update_own on vault_items
  for update using (owner_id = auth.uid()::text)
                with check (owner_id = auth.uid()::text);
create policy vault_items_delete_own on vault_items
  for delete using (owner_id = auth.uid()::text);

-- vault_auth: owner may SELECT / INSERT / UPDATE own row; DELETE is
-- service_role only (prevents a compromised client clearing PIN state).
create policy vault_auth_select_own on vault_auth
  for select using (owner_id = auth.uid()::text);
create policy vault_auth_insert_own on vault_auth
  for insert with check (owner_id = auth.uid()::text);
create policy vault_auth_update_own on vault_auth
  for update using (owner_id = auth.uid()::text)
                with check (owner_id = auth.uid()::text);
-- no delete policy → clients cannot DELETE; service_role bypasses RLS.

-- vault_quotas: owner may SELECT own row for UI display. No client writes.
create policy vault_quotas_select_own on vault_quotas
  for select using (owner_id = auth.uid()::text);
-- no insert/update/delete policies.

-- subscriptions / billing_events: NO policies → default-deny for all
-- non-service_role callers. Enforces the three-layer doctrine at RLS.

-- entitlements: owner may SELECT own row (UI badge / state display).
create policy entitlements_select_own on entitlements
  for select using (owner_id = auth.uid()::text);
-- no write policies.

-- =====================================================================
-- STORAGE BUCKET — private, server-mediated reads via signed URL.
-- =====================================================================
insert into storage.buckets (id, name, public)
  values ('vault-media', 'vault-media', false)
  on conflict (id) do nothing;

-- Allow owner-level SELECT so signed URLs can be generated against
-- `storage.objects`; no client-side upload / update / delete.
create policy vault_media_owner_read on storage.objects
  for select using (
    bucket_id = 'vault-media'
    and auth.uid()::text = (storage.foldername(name))[1]
  );
-- Deliberately NO insert / update / delete policies for clients.
-- Uploads + deletes execute via service_role from the NEX server only.

-- =====================================================================
-- DERIVATION TRIGGER — recomputes entitlement whenever subscription
-- state changes. Keeps the entitlement layer in sync with billing
-- state without manual intervention.
--
-- Grace policy (owner-sealed 2026-12-21):
--   active / trialing with future period_end  → tier=business  state=active
--   expired, < 30 days elapsed                → tier=business  state=grace
--   expired, ≥ 30 days elapsed                → tier=business  state=locked
--   otherwise                                 → tier=free      state=active
-- Files are never deleted automatically. Reactivation restores.
-- =====================================================================
create or replace function derive_entitlement_for_owner(p_owner text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  rec           record;
  v_tier        text   := 'free';
  v_state       text   := 'active';
  v_grace_until timestamptz;
begin
  select status, current_period_end, expired_at
    into rec
    from subscriptions
   where owner_id = p_owner
   order by updated_at desc
   limit 1;

  if rec is null then
    v_tier  := 'free';
    v_state := 'active';
  elsif rec.status in ('active', 'trialing')
        and rec.current_period_end is not null
        and rec.current_period_end > now() then
    v_tier  := 'business';
    v_state := 'active';
  elsif rec.expired_at is not null
        and now() - rec.expired_at < interval '30 days' then
    v_tier        := 'business';
    v_state       := 'grace';
    v_grace_until := rec.expired_at + interval '30 days';
  elsif rec.expired_at is not null
        and now() - rec.expired_at >= interval '30 days' then
    v_tier  := 'business';
    v_state := 'locked';
  else
    v_tier  := 'free';
    v_state := 'active';
  end if;

  insert into entitlements (owner_id, tier, state, grace_until, updated_at)
       values (p_owner, v_tier, v_state, v_grace_until, now())
  on conflict (owner_id) do update
     set tier        = excluded.tier,
         state       = excluded.state,
         grace_until = excluded.grace_until,
         updated_at  = now();
end;
$$;

create or replace function trg_subscriptions_derive()
returns trigger
language plpgsql
as $$
begin
  perform derive_entitlement_for_owner(new.owner_id);
  return new;
end;
$$;

drop trigger if exists subscriptions_derive_entitlement on subscriptions;
create trigger subscriptions_derive_entitlement
after insert or update on subscriptions
for each row execute function trg_subscriptions_derive();

-- =====================================================================
-- END OF 0003_vault.sql
-- =====================================================================
