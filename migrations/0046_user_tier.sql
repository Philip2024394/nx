-- =====================================================================
-- Migration 0046 — User tier (free/paid) boundary column
-- =====================================================================
-- Status: REVIEW ONLY. NOT APPLIED. Target: yhjbhovxzjpfsdktqenb.
--
-- Scope (owner-sealed 2026-12-28, two-tier persistence doctrine):
--   NX operates a two-tier persistence model:
--
--     • Free tier     — private chat history and chat media live on the
--                       user's device. Voice/video calls are device-to-
--                       device WebRTC. No persistent server-side free
--                       chat store. A short-lived encrypted relay
--                       (Cloudflare Durable Objects) carries undelivered
--                       messages with a strict TTL. No permanent
--                       server-side free-chat history.
--
--     • Paid tier     — chat history, chat media, and all paid features
--                       are persisted in Supabase. Media attachments
--                       use R2. Paid users retain data across devices
--                       and sessions.
--
--     • Shared/public — products, shops, link pages, live feed, hire
--                       enquiries, work orders, quotes, reviews,
--                       billing/entitlements, support, analytics, HQ —
--                       ALL use Supabase regardless of tier, so every
--                       viewer sees them.
--
--   This migration establishes the tier boundary as a column on
--   `users` so the server-side tier gate (src/lib/tier/gate.ts) can
--   consult a single authoritative column per request.
--
-- Entitlement authority (owner-sealed 2026-12-28):
--   `users.tier` is a CACHED projection of the true entitlement state.
--   The authority remains the `subscriptions` and `entitlements` rows
--   maintained by Stripe webhooks. The tier column is refreshed by the
--   billing path whenever a subscription row changes. If the cache ever
--   disagrees with the authority (e.g. after a backfill), the authority
--   wins — a reconciliation RPC (future migration) will scan and
--   realign.
--
--   NEVER use `users.tier` as the sole authority for a destructive
--   decision (purge, downgrade, refund). For those, resolve from
--   `subscriptions`/`entitlements` directly.
--
-- Safe default: every existing user receives `tier = 'free'`. Stripe
-- webhooks will flip rows to 'paid' as subscriptions activate. No
-- behaviour changes on apply — no code consults the column until the
-- src/lib/tier/gate.ts module is deployed.
--
-- Forward-only: ADDS a column and an index. Does not rename, drop, or
-- rewrite history.
-- =====================================================================

begin;

-- =====================================================================
-- Part A — Tier column
-- =====================================================================

alter table users
  add column if not exists tier text not null default 'free';

alter table users
  drop constraint if exists users_tier_check;

alter table users
  add  constraint users_tier_check
  check (tier in ('free','paid'));

-- =====================================================================
-- Part B — Tier-cache audit trail
-- =====================================================================
-- When the billing path refreshes `tier`, we record the transition so
-- HQ can audit free→paid and paid→free changes. The authority rows live
-- in `subscriptions` / `entitlements`; this table is a materialised
-- event log for admins, not a secondary source of truth.
-- =====================================================================

create table if not exists user_tier_events (
  id            uuid        primary key default gen_random_uuid(),
  user_id       uuid        not null references users(id) on delete cascade,
  from_tier     text        not null check (from_tier in ('free','paid')),
  to_tier       text        not null check (to_tier   in ('free','paid')),
  reason        text        not null,       -- e.g. 'stripe_subscription_activated'
  subscription_id text      null,           -- the authoritative row, if any
  changed_at    timestamptz not null default now()
);

create index if not exists user_tier_events_user_idx
  on user_tier_events (user_id, changed_at desc);

create index if not exists user_tier_events_at_idx
  on user_tier_events (changed_at desc);

alter table user_tier_events enable row level security;
alter table user_tier_events force  row level security;

-- Owner-only read: an authenticated user can see their own transitions.
-- (HQ reads via service_role, which bypasses this policy.)
-- Postgres has no IF NOT EXISTS on CREATE POLICY; drop-then-create is
-- the idempotent idiom (fix 2027-01-02).
drop policy if exists user_tier_events_select_own on user_tier_events;
create policy user_tier_events_select_own
  on user_tier_events
  for select
  using (user_id = auth.uid());

-- No INSERT / UPDATE / DELETE policies: only service_role (Stripe
-- webhook + reconcile RPC) writes to this table.

-- =====================================================================
-- Part C — Service-role grants
-- =====================================================================

grant select, insert, update, delete on table public.user_tier_events to service_role;

-- =====================================================================
-- Part D — Index for the hot path
-- =====================================================================
-- Many queries will filter users by tier (e.g. "store paid user's
-- chat row", "do not persist free user's private chat"). A simple
-- btree on tier is appropriate given the cardinality is 2.
-- =====================================================================

create index if not exists users_tier_idx on users (tier);

commit;

-- =====================================================================
-- OPERATIONAL NOTES
--
-- Backfill:
--   All existing rows receive 'free' by default. The billing path's
--   webhook handler will flip to 'paid' for every user that has an
--   active subscription row. A one-shot reconcile (NOT in this file)
--   should run once after apply to align the cache with any pre-existing
--   subscriptions.
--
-- Rollback:
--   Not required. Additive. If ever reversed, write a forward-only
--   migration that stops reading `users.tier` first, then drops it.
-- =====================================================================

-- END OF 0046_user_tier.sql
