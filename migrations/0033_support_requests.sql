-- NEX migration 0033 — support_requests table (Stage S1).
--
-- STATUS: AUTHORED, NOT APPLIED. Do not run without explicit owner authorisation.
--
-- Scope: establishes the first Supabase-backed persistence store for NX.
-- Replaces the JSON append log at data/support-requests.json, which is
-- (a) incompatible with Cloudflare Workers (no writable filesystem) and
-- (b) race-prone under concurrent submissions on any multi-process host.
--
-- Target project: yhjbhovxzjpfsdktqenb (NX canonical Supabase project).
-- Explicitly NOT targeted at the nexapp projects ijvqdvsvwtwxzcqmoqit
-- or kdstoyyeygcopkogqsyv (see D:/nx/CLAUDE.md § 8.b and the preflight
-- banned-ref list in scripts/preflight-env.ts).
--
-- Governance: this file is READ-ONLY until a separate owner-authorised
-- apply stage. The S1 implementation binds the TypeScript adapter but
-- leaves the feature flag OFF by default, so no code path in this
-- repository reaches a running database until both (a) this migration
-- has been applied and (b) NX_SUPABASE_SUPPORT_STORE is explicitly set
-- to '1' in a reviewed environment.
--
-- Design notes:
--
--  * nex_id is `text`, not `uuid`. The current session-layer identity
--    format (see data/support-requests.json field `nexId`) is a 32-char
--    hex string, not a UUID. The users-table id type is uuid per 0001,
--    but 0001 is not applied to yhjbhovxzjpfsdktqenb either. Keeping
--    nex_id as text here lets this migration land stand-alone without
--    depending on 0001.
--
--  * No foreign-key reference to `users`. support_requests is a
--    service-role-only audit of inbound help tickets — it must still
--    be writable after a user delete; cascading deletion of support
--    history is a legal / safety matter, not an automatic DB action.
--
--  * No source IP / source IP hash column. The TypeScript route handler
--    (src/app/api/support/route.ts) does NOT collect IP information
--    today, and S1 explicitly does not expand data collection. If IP
--    retention becomes a requirement it should be a separate, reviewed
--    migration with an owner-signed retention policy.
--
--  * RLS enabled + forced, with NO policies. Only the service-role
--    connection (server-side admin client in src/lib/server/supabase-admin.ts)
--    can read or write this table. The anon key cannot see support rows.
--    This matches the service-role boundary already established in
--    0022 for hire_enquiries (writes-only-via-RPC) and 0006 lockdown.
--
-- Retention policy (owner-sealed default, enforce via scheduled job
-- outside this file):
--
--    Rows are retained for 12 months from `received_at`, after which a
--    separate reaper job must delete them. The retention window matches
--    NX's broader data-minimisation posture: support records are needed
--    to resolve a request and to show it to the submitter if they
--    reference the ticket, but are not operational beyond that window.
--    The reaper is NOT part of S1; it is called out here so that a
--    future reviewer knows the implicit lifecycle of this table.
--
-- Depends on: nothing. Deliberately decoupled from 0001_init so Stage
-- S1 can prove the adapter pattern without pulling the full user model
-- into scope.

create extension if not exists pgcrypto;

create table if not exists support_requests (
  id                      uuid        primary key default gen_random_uuid(),
  reference               text        not null unique,
  received_at             timestamptz not null default now(),
  nex_id                  text        not null,
  slug                    text,
  tier                    text        not null,
  plan_id                 text        not null,
  email                   text        not null,
  category_id             text        not null,
  transaction_reference   text,
  description             text        not null
);

comment on table support_requests is
  'NX help-desk inbound submissions. Service-role only (no RLS policies). '
  'Retention: 12 months from received_at — reaper enforced out-of-band. '
  'See src/app/api/support/route.ts for the write path and '
  'src/lib/support/store-supabase.ts for the adapter contract.';

comment on column support_requests.nex_id is
  'Server-resolved NEX user id from the HMAC session cookie. NEVER '
  'populated from the request body — see Body schema in route.ts.';

comment on column support_requests.email is
  'Caller-supplied contact email for the reply. This is user-supplied '
  'contact data, NOT an identity claim; identity is the nex_id above.';

create index if not exists idx_support_requests_received_at
  on support_requests (received_at desc);

create index if not exists idx_support_requests_nex_id
  on support_requests (nex_id, received_at desc);

alter table support_requests enable row level security;
alter table support_requests force row level security;

-- No SELECT / INSERT / UPDATE / DELETE policies. Service-role bypasses
-- RLS by design; any session role without a matching policy is denied
-- by default. This is intentional: support records must not be visible
-- to the anon key or to a client-side session, and all writes flow
-- through the application-layer adapter.
