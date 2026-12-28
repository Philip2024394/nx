-- =====================================================================
-- Migration 0008 — NEX HQ Admin Control Centre + Analytics
-- =====================================================================
-- Status: REVIEW ONLY. NOT APPLIED to any Supabase project.
--
-- Target project: yhjbhovxzjpfsdktqenb (canonical NX Supabase per
--                 CLAUDE.md § 8.a, sealed 2026-12-26). The ref
--                 ijvqdvsvwtwxzcqmoqit is nexapp's production project
--                 and is BLOCKED for NX.
--
-- Governance (owner 2026-12-22):
--   D1 — Service-role server access. Every HQ route enforces the server
--        authorisation gate. RLS is DEFENCE IN DEPTH; service_role
--        bypasses RLS by design.
--   D2 — Bootstrap-token flow. No admin role is granted by this
--        migration. The first super_admin is created only when an
--        authenticated session redeems a minted, single-use, expiring
--        bootstrap token. This migration lays the schema; it does NOT
--        mint tokens or grant any role.
--   D3 — Alert webhook. No DB change required.
--
-- Three-layer billing doctrine preserved:
--   HQ tables are an operator surface. They are NOT billing-state
--   tables and NOT entitlement tables. Granting admin to a user does
--   NOT affect plan intent, billing state or entitlement.
--
-- Forward-only: this migration ADDS. It does not drop or rename.
-- =====================================================================

begin;

-- =====================================================================
-- Part A — HQ identity, elevation, audit
-- =====================================================================

-- A1. Role grants (append-only, soft-revoked via revoked_at)
create table if not exists hq_role_grants (
  id                 uuid        primary key default gen_random_uuid(),
  grantee_nex_id     text        not null,
  role               text        not null check (role in ('visitor','support','admin','super_admin')),
  grant_mechanism    text        not null check (grant_mechanism in ('bootstrap','admin_grant','mfa_reset')),
  granted_at         timestamptz not null default now(),
  granted_by_nex_id  text,                              -- NULL only for bootstrap
  revoked_at         timestamptz,
  revoked_by_nex_id  text
);

create index if not exists hq_role_grants_grantee_idx
  on hq_role_grants (grantee_nex_id)
  where revoked_at is null;

-- A2. Elevation sessions (short-lived privileged state after step-up)
create table if not exists hq_elevations (
  id             uuid        primary key default gen_random_uuid(),
  nex_id         text        not null,
  elevated_at    timestamptz not null default now(),
  last_used_at   timestamptz not null default now(),
  revoked_at     timestamptz
);

create index if not exists hq_elevations_nex_idx
  on hq_elevations (nex_id, last_used_at desc)
  where revoked_at is null;

-- A3. Bootstrap tokens (hashed at rest, single-use, expiring)
create table if not exists hq_bootstrap_tokens (
  id                uuid        primary key default gen_random_uuid(),
  token_hash        text        not null unique,      -- SHA-256 hex of the plaintext
  bound_nex_id      text        not null,
  bound_email       text        not null,             -- normalised lowercase
  bound_email_hash  text        not null,             -- SHA-256 hex; for reference even after redaction
  issued_at         timestamptz not null default now(),
  expires_at        timestamptz not null,
  consumed_at       timestamptz,
  locked_at         timestamptz,
  attempts          int         not null default 0
);

-- A4. Bootstrap state — single-row seal. After first redemption, sealed_at
-- is set and no further bootstrap redemptions are accepted. The library
-- layer enforces this; the row is informational + auditable.
create table if not exists hq_bootstrap_state (
  pk                     text        primary key default 'singleton' check (pk = 'singleton'),
  sealed_at              timestamptz,
  sealed_by_action_id    text
);

insert into hq_bootstrap_state (pk) values ('singleton') on conflict do nothing;

-- A5. Audit events (append-only; no updates/deletes exposed anywhere)
create table if not exists hq_audit_events (
  id                 uuid        primary key default gen_random_uuid(),
  at                 timestamptz not null default now(),
  actor_nex_id       text,                             -- NULL only for the bootstrap grant
  actor_role_at_time text        check (actor_role_at_time in ('super_admin','admin','support','visitor')),
  action             text        not null,
  target_table       text        not null,
  target_id          text        not null,
  before_hash        text,
  after_hash         text,
  ip_hash            text,
  ua_hash            text,
  elevation_id       uuid,
  details            jsonb       not null default '{}'::jsonb
);

create index if not exists hq_audit_events_at_idx
  on hq_audit_events (at desc);
create index if not exists hq_audit_events_actor_idx
  on hq_audit_events (actor_nex_id, at desc);
create index if not exists hq_audit_events_action_idx
  on hq_audit_events (action, at desc);

-- =====================================================================
-- Part B — Analytics
-- =====================================================================
--
-- Minimise PII. No raw IPs. The IP fingerprint is SHA-256(ip + daily
-- pepper) so same-visitor same-day events can be correlated for drop-off
-- analysis without the IP ever being stored.
--
-- No conversation bodies. No PINs. No payment identifiers. No vault
-- item ids. The ingestion layer enforces a strict allowlist on event
-- names and context keys.
-- =====================================================================

-- B1. Page view: every HTTP GET hitting a page route, written by middleware.
create table if not exists page_view (
  id                uuid        primary key default gen_random_uuid(),
  at                timestamptz not null default now(),
  path              text        not null,              -- normalised, no query string
  country           text,                              -- ISO alpha-2 from cf-ipcountry
  owner_id          text,                              -- NULL for anon
  session_fp        text,                              -- SHA-256(sid + daily pepper)
  ip_fp             text,                              -- SHA-256(ip + daily pepper)
  ua_fp             text,                              -- SHA-256(ua)
  referrer_host     text,                              -- registered domain only
  is_bot            boolean     not null default false
);

create index if not exists page_view_at_idx on page_view (at desc);
create index if not exists page_view_path_idx on page_view (path, at desc);
create index if not exists page_view_country_idx on page_view (country, at desc);
create index if not exists page_view_owner_idx on page_view (owner_id, at desc)
  where owner_id is not null;

-- B2. Funnel event: milestones named by the app. Allowlisted server-side.
--     Only names from the enum are accepted.
create table if not exists funnel_event (
  id                uuid        primary key default gen_random_uuid(),
  at                timestamptz not null default now(),
  name              text        not null check (name in (
                      'landing_visited',
                      'signup_started',
                      'signup_completed',
                      'chat_opened',
                      'chat_first_message',
                      'shop_viewed',
                      'shop_message_sent',
                      'offers_viewed',
                      'welcome_viewed',
                      'claim_viewed',
                      'vault_pin_setup_started',
                      'vault_pin_setup_completed',
                      'checkout_opened'
                    )),
  owner_id          text,
  session_fp        text,
  country           text,
  path              text,
  -- Context is a small, allowlisted shape — the route rejects unknown keys.
  context           jsonb       not null default '{}'::jsonb
);

create index if not exists funnel_event_at_idx on funnel_event (at desc);
create index if not exists funnel_event_name_idx on funnel_event (name, at desc);

-- B3. Sign-in / new-user record. Written by the sign-in path.
create table if not exists signin_event (
  id                uuid        primary key default gen_random_uuid(),
  at                timestamptz not null default now(),
  owner_id          text        not null,
  kind              text        not null check (kind in ('first_seen','return','claim')),
  country           text,
  session_fp        text
);

create index if not exists signin_event_at_idx on signin_event (at desc);
create index if not exists signin_event_owner_idx on signin_event (owner_id, at desc);

-- =====================================================================
-- Part C — Error log severity extension (adds 'critical' + 'security')
-- =====================================================================
-- 0007 constrained severity to (info|warn|error|fatal). Owner directive
-- now requires fatal / critical / security as alertable severities.
-- Forward-only: we drop the old check and add a wider one that still
-- accepts every previously valid value.
-- =====================================================================
alter table error_log
  drop constraint if exists error_log_severity_check;

alter table error_log
  add constraint error_log_severity_check
  check (severity in ('info','warn','error','fatal','critical','security'));

-- =====================================================================
-- Part D — RLS as defence in depth
-- =====================================================================
-- D1 is Service-role: every HQ route uses the service_role client and
-- performs the server-side authorisation check before it reads/writes.
-- Service_role bypasses RLS. These policies exist so that if any of
-- these tables are ever accidentally queried from an anon/JWT context
-- (via Supabase SDK), reads return empty and writes fail.
-- =====================================================================

alter table hq_role_grants       enable row level security;
alter table hq_elevations        enable row level security;
alter table hq_bootstrap_tokens  enable row level security;
alter table hq_bootstrap_state   enable row level security;
alter table hq_audit_events      enable row level security;
alter table page_view            enable row level security;
alter table funnel_event         enable row level security;
alter table signin_event         enable row level security;

-- No SELECT / INSERT / UPDATE / DELETE policies are created on the HQ
-- tables. With RLS enabled and no policies, every non-service_role
-- operation is denied. Service_role bypasses RLS and remains the sole
-- writer and reader. This is the intended behaviour for an operator
-- control plane.

-- Analytics tables: the app layer always writes via service_role. We
-- deliberately expose zero policies so anon/SDK reads return empty
-- and only service_role can observe the data.

commit;

-- =====================================================================
-- OPERATIONAL NOTES (not enforced here)
--
-- Retention:
--   page_view         90 days
--   funnel_event      365 days (aggregated; keep longer)
--   signin_event      365 days
--   hq_audit_events   keep indefinitely (compliance evidence)
--   error_log         90 days (per 0007)
--
-- Admin grant:
--   This migration DOES NOT grant any admin role to any user, including
--   the owner. The first super_admin is minted via the bootstrap flow:
--     1. Operator runs `pnpm hq:mint-bootstrap --email <owner-email> --nex-id <owner-nex-id>`.
--     2. CLI prints the plaintext token ONCE. The DB stores SHA-256.
--     3. Owner, while signed in to NEX, POSTs the token to
--        /api/hq/bootstrap/redeem. On success, the grant + audit +
--        token consumption + seal land atomically.
--   The seal in `hq_bootstrap_state` makes bootstrap a one-time
--   lifetime action for this Supabase project.
-- =====================================================================

-- END OF 0008_hq_and_analytics.sql
