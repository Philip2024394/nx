-- NEX migration 0024 — Link Page background subsystem.
--
-- STATUS: AUTHORED, NOT APPLIED. Do not run without explicit owner authorisation.
--
-- Scope: persist LinkPage.background (the owner's chosen library asset or
-- personal upload), plus an owner-scoped upload ledger. Mirrors the in-
-- memory types in src/lib/link-page/backgrounds/types.ts and
-- src/lib/link-page/backgrounds/uploads/types.ts 1:1.
--
-- Depends on: 0012_link_pages.sql (link_pages), 0001_init.sql (users),
-- 0006_rls_lockdown.sql (RLS pattern).
--
-- Governance:
--   * Not applied by any build pipeline. Owner must apply this manually
--     via `supabase db push` on the canonical NX project
--     `yhjbhovxzjpfsdktqenb` (per CLAUDE.md § 8.a, sealed 2026-12-26).
--     NEVER apply against `ijvqdvsvwtwxzcqmoqit` — that is nexapp
--     production and is blocked for NX per § 8.b.
--   * No live data is inserted here. The library catalogue continues to
--     be resolved from the application-layer manifest until the owner
--     confirms licensing — the licence confirmation step is independent
--     from this migration.
--   * Row-level security: a user may read/write only their OWN upload
--     ledger rows, and may read only their OWN link_pages.background.
--     The library catalogue is public (no RLS needed) when it is stored
--     server-side in a future migration.
--
-- Rollback: see 0024_rollback.sql — drops the uploads table and background
-- columns in reverse dependency order.

-- =============================================================================
-- 1. Background columns on link_pages
--
-- Four nullable columns so legacy rows (background not set) still render
-- via the palette fallback — the application resolver already handles
-- that case.
-- =============================================================================

alter table link_pages
  add column if not exists background_kind        text check (background_kind in ('none', 'library', 'upload', 'color')),
  add column if not exists background_ref         text,
  add column if not exists background_position_x  smallint check (background_position_x between 0 and 100),
  add column if not exists background_position_y  smallint check (background_position_y between 0 and 100);

comment on column link_pages.background_kind       is 'One of none | library | upload | color. Null = legacy row, treated as none.';
comment on column link_pages.background_ref        is 'Library catalogue id, link_page_uploads.id (kind=upload), or 6 lowercase hex chars (kind=color).';
comment on column link_pages.background_position_x is 'Focal point X% in [0,100]. Defaults to 50 at write time.';
comment on column link_pages.background_position_y is 'Focal point Y% in [0,100]. Defaults to 50 at write time.';

-- Lightweight ref-integrity for uploads: when kind=upload, the ref must
-- match an uploads row. We DO NOT enforce as an FK because the uploads
-- table is created below and we want the migration to be safe in either
-- direction — the application layer already filters pending/missing refs.

-- =============================================================================
-- 2. link_page_uploads — owner-scoped upload ledger
-- =============================================================================

create table if not exists link_page_uploads (
  id              text primary key,
  owner_user_id   uuid not null references users(id) on delete cascade,
  storage_key     text not null,
  mime            text not null check (mime in ('image/jpeg', 'image/png', 'image/webp')),
  width           integer not null check (width  > 0 and width  <= 10000),
  height          integer not null check (height > 0 and height <= 10000),
  byte_size       integer not null check (byte_size > 0),
  sha256          text    not null check (char_length(sha256) = 64),
  created_at      timestamptz not null default now(),
  state           text    not null default 'active' check (state in ('active', 'replaced', 'deleted'))
);

create index if not exists link_page_uploads_owner_state_idx
  on link_page_uploads (owner_user_id, state);
create index if not exists link_page_uploads_state_createdat_idx
  on link_page_uploads (state, created_at);

comment on table  link_page_uploads is 'Owner-scoped ledger of personal background uploads. Storage bytes live in Supabase Storage bucket link-page-backgrounds.';
comment on column link_page_uploads.state is 'Lifecycle: active → replaced (swapped out) → deleted (bytes removed). Reconciler flips based on reconcile report; see src/lib/link-page/backgrounds/uploads/reconcile.ts.';

-- =============================================================================
-- 3. RLS
-- =============================================================================

alter table link_page_uploads enable row level security;

-- Postgres has no "CREATE POLICY IF NOT EXISTS"; drop-then-create is the
-- idiomatic idempotent pattern (fix 2027-01-02).

-- Owner-only read.
drop policy if exists link_page_uploads_owner_read on link_page_uploads;
create policy link_page_uploads_owner_read
  on link_page_uploads for select
  using (owner_user_id = auth.uid());

-- Owner-only insert; owner_user_id MUST come from auth context, never body.
drop policy if exists link_page_uploads_owner_insert on link_page_uploads;
create policy link_page_uploads_owner_insert
  on link_page_uploads for insert
  with check (owner_user_id = auth.uid());

-- Owner-only state transitions.
drop policy if exists link_page_uploads_owner_update on link_page_uploads;
create policy link_page_uploads_owner_update
  on link_page_uploads for update
  using (owner_user_id = auth.uid())
  with check (owner_user_id = auth.uid());

-- Owner-only delete (reserved for reconciler running as the owner).
drop policy if exists link_page_uploads_owner_delete on link_page_uploads;
create policy link_page_uploads_owner_delete
  on link_page_uploads for delete
  using (owner_user_id = auth.uid());

-- =============================================================================
-- 4. Retention helper (view-only, read-only for the app)
--
-- The reconciliation script in scripts/link-page-reconcile.ts queries this
-- view to list rows past the 30-day retention window.
-- =============================================================================

create or replace view link_page_uploads_retention_expired as
  select *
    from link_page_uploads
   where state = 'replaced'
     and created_at < now() - interval '30 days';
