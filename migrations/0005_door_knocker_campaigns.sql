-- =============================================================
-- Migration 0005 — Door Knocker Campaign Activation
-- =============================================================
-- Status: REVIEW ONLY. NOT APPLIED to any Supabase project.
-- Blocked on owner authorisation of:
--   OWNER-DECISION-DK-1  campaign acceptance workflow (what signals
--                        campaign-accepted and starts the 72h clock)
--   OWNER-DECISION-DK-2  delivery quantities per tier (contractually
--                        binding: 100 / 200 / 300)
--   OWNER-DECISION-DK-3  refund rules (one-time purchase + partial
--                        delivery edge case)
--   OWNER-DECISION-DK-4  cancellation window (pre-acceptance only?
--                        during delivery?)
--   OWNER-DECISION-DK-5  country coverage beyond Indonesia
--   OWNER-DECISION-DK-6  failure handling (door-not-opened accounting)
--   OWNER-DECISION-DK-7  pricing commitment (Starter/Pro/Elite USD)
--
-- The schema is designed so that NO policy decision is baked into
-- column types or defaults — states are strings with a CHECK list,
-- counts are configurable per campaign row, refund_window_hours is
-- nullable, etc. When the owner authorises each decision above,
-- values are written into the catalogue, NOT this schema.
--
-- Builds on 0004_universal_billing.sql.
-- =============================================================

-- -------------------------------------------------------------
-- door_knocker_campaigns — one row per purchased Door Knocker
-- -------------------------------------------------------------
--
-- Lifecycle states (strict transitions enforced in application code,
-- not in this schema, so the owner can refine the DAG without a
-- migration):
--
--   pending_acceptance   purchase confirmed by webhook; waiting on
--                        OWNER-DECISION-DK-1 campaign brief/accept
--   accepted             campaign accepted; 72h delivery clock starts
--   in_progress          NEX is actively knocking doors
--   completed            all doors delivered (not all opened); terminal
--   cancelled            terminal; cancellation per OWNER-DECISION-DK-4
--   refunded             terminal; refunded per OWNER-DECISION-DK-3
--   failed               terminal; operational failure
--
-- `tier_code` carries the capability code (door_knocker_starter|
-- professional|elite) so a change in pricing does not detach the
-- campaign record from the originating purchase.
create table if not exists door_knocker_campaigns (
  id                       uuid primary key default gen_random_uuid(),
  owner_id                 text not null,
  tier_code                text not null
    check (tier_code in (
      'door_knocker_starter',
      'door_knocker_professional',
      'door_knocker_elite'
    )),

  -- Links back to the authoritative billing row. Both nullable to
  -- allow administrative campaign creation (not a current path), but
  -- the webhook must set `purchase_id` on creation when the campaign
  -- originates from a Stripe payment.
  purchase_id              uuid references purchases(id) on delete restrict,

  -- Idempotency key — the webhook sets this to the Stripe payment
  -- intent id on first-sight and refuses to create a second row for
  -- the same intent. Prevents duplicate campaigns from webhook
  -- replays.
  provider_payment_intent  text,

  state                    text not null default 'pending_acceptance'
    check (state in (
      'pending_acceptance','accepted','in_progress','completed',
      'cancelled','refunded','failed'
    )),

  -- Brief + target market (captured client-side during purchase flow;
  -- persisted server-side on acceptance).
  target_country           text,              -- ISO 3166-1 alpha-2
  campaign_notes           text,

  -- Delivery accounting. doors_target is set from the catalogue tier
  -- at acceptance time so a later catalogue edit cannot retroactively
  -- change what was contractually promised. doors_knocked tracks
  -- operational progress and must never exceed doors_target.
  doors_target             integer,
  doors_knocked            integer not null default 0 check (doors_knocked >= 0),

  accepted_at              timestamptz,
  completion_deadline      timestamptz,       -- set when state → accepted
  completed_at             timestamptz,
  cancelled_at             timestamptz,
  refunded_at              timestamptz,

  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now(),

  -- Idempotency: one campaign row per payment intent, hard-enforced.
  unique (provider_payment_intent)
);

create index if not exists door_knocker_campaigns_owner_idx
  on door_knocker_campaigns (owner_id, created_at desc);
create index if not exists door_knocker_campaigns_state_idx
  on door_knocker_campaigns (state);

-- -------------------------------------------------------------
-- door_knocker_deliveries — one row per door knocked.
--
-- A knock is recorded whether or not the door "opens" (i.e. the
-- recipient responds). opened_at is non-null only on an actual
-- response. Refund/accounting rules (OWNER-DECISION-DK-3 and -6)
-- read from this table.
-- -------------------------------------------------------------
create table if not exists door_knocker_deliveries (
  id             uuid primary key default gen_random_uuid(),
  campaign_id    uuid not null references door_knocker_campaigns(id) on delete cascade,
  knocked_at     timestamptz not null default now(),
  opened_at      timestamptz,
  outcome        text not null
    check (outcome in ('pending','no_response','opened','bounced','suppressed')),
  notes          text
);
create index if not exists door_knocker_deliveries_campaign_idx
  on door_knocker_deliveries (campaign_id, knocked_at desc);

-- -------------------------------------------------------------
-- RLS
-- -------------------------------------------------------------
alter table door_knocker_campaigns  enable row level security;
alter table door_knocker_deliveries enable row level security;

-- Postgres has no IF NOT EXISTS on CREATE POLICY; drop-then-create is
-- the idempotent idiom (fix 2027-01-02).
drop policy if exists door_knocker_campaigns_select_own on door_knocker_campaigns;
create policy door_knocker_campaigns_select_own
  on door_knocker_campaigns for select
  using (auth.uid()::text = owner_id);

-- deliveries inherit the owner via the campaign row.
drop policy if exists door_knocker_deliveries_select_own on door_knocker_deliveries;
create policy door_knocker_deliveries_select_own
  on door_knocker_deliveries for select
  using (
    exists (
      select 1 from door_knocker_campaigns c
      where c.id = door_knocker_deliveries.campaign_id
        and c.owner_id = auth.uid()::text
    )
  );

-- No insert/update/delete policies: the webhook (service_role) creates
-- campaigns on `payment_intent.succeeded` for door_knocker_*
-- packages; the ops surface (also service_role-gated, not yet built)
-- advances state and inserts deliveries. No client-reachable write
-- path exists or may be added.
