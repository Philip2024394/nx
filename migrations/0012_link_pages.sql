-- NEX migration 0012 — Link Page (Link-in-Bio).
--
-- STATUS: AUTHORED, NOT APPLIED. Do not run without explicit owner authorisation.
--
-- Scope: persist LinkPage header + LinkEntry rows + analytics events behind
-- RLS. The application layer currently stores Link Pages in the JSON sidecar
-- at data/link-pages.json (see src/lib/link-page/store.ts). This migration is
-- the Supabase target shape used when the gate is cleared — mirrors the
-- in-memory types 1:1.
--
-- Depends on: 0001_init.sql (users), 0006_rls_lockdown.sql (RLS pattern),
-- 0004_universal_billing.sql (capability table).
--
-- Governance:
--   * Not applied by any build pipeline. Owner must apply this manually
--     via `supabase db push` on the canonical project.
--   * No live data is inserted here. Seed rows (if any) are a separate
--     authoring step.
--   * The `link_page_events` table collects pageview + click counts. It
--     stores viewer id (NexUser.id of the visitor cookie) and nothing
--     else — no IP, no user-agent — per the Link Page analytics policy.
--
-- Rollback: a separate 0012_rollback.sql drops the three tables in
-- reverse dependency order. Document before applying.

-- =============================================================================
-- Tables
-- =============================================================================

create table if not exists link_pages (
  id                  text primary key,
  owner_user_id       uuid not null references users(id) on delete cascade,
  published_slug      text,
  display_name        text not null,
  intro               text,
  description         text,
  location_label      text,
  avatar_override     text,
  theme_id            text not null default 'minimal',
  theme_tier_required text not null default 'free',
  published           boolean not null default false,
  published_at        timestamptz,
  unpublished_at      timestamptz,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  -- At most one Link Page per owner.
  constraint link_pages_owner_unique unique (owner_user_id),
  -- At most one page per published_slug when published.
  constraint link_pages_slug_unique  unique (published_slug)
);

create index if not exists link_pages_owner_idx     on link_pages (owner_user_id);
create index if not exists link_pages_published_idx on link_pages (published) where published = true;

create table if not exists link_page_entries (
  id              text primary key,
  page_id         text not null references link_pages(id) on delete cascade,
  title           text not null,
  url             text not null,
  category_id     text not null,
  style           text,
  enabled         boolean not null default true,
  sort_order      integer not null default 0,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index if not exists link_page_entries_page_idx on link_page_entries (page_id, sort_order);

create table if not exists link_page_events (
  id              text primary key,
  page_id         text not null references link_pages(id) on delete cascade,
  owner_user_id   uuid not null references users(id) on delete cascade,
  kind            text not null check (kind in ('pageview','click')),
  link_id         text references link_page_entries(id) on delete set null,
  viewer_user_id  uuid not null,
  occurred_at     timestamptz not null default now()
);

create index if not exists link_page_events_page_idx  on link_page_events (page_id, occurred_at desc);
create index if not exists link_page_events_owner_idx on link_page_events (owner_user_id, occurred_at desc);

-- =============================================================================
-- Row-Level Security
-- =============================================================================
-- Pattern mirrors 0006_rls_lockdown.sql: enable + force RLS, then grant
-- least-privilege policies. The anon role never reaches these tables; all
-- access is server-side using the service role, which bypasses RLS. These
-- policies are a defence-in-depth boundary against accidental client
-- queries.

alter table link_pages        enable row level security;
alter table link_page_entries enable row level security;
alter table link_page_events  enable row level security;
alter table link_pages        force row level security;
alter table link_page_entries force row level security;
alter table link_page_events  force row level security;

-- Public read: only PUBLISHED link pages, by slug. Used by the public
-- renderer at /link/[slug] if the server ever queries with the anon
-- key (currently it uses the service role — see note above).
create policy link_pages_public_read on link_pages
  for select
  using (published = true);

create policy link_page_entries_public_read on link_page_entries
  for select
  using (
    enabled = true
    and exists (
      select 1 from link_pages p
      where p.id = link_page_entries.page_id
        and p.published = true
    )
  );

-- Analytics events are NEVER readable by anon. Owner-read + service-role
-- writes only; no public select policy declared → default deny.

-- =============================================================================
-- Comments
-- =============================================================================

comment on table  link_pages        is 'NEX Link Page — one per owner.';
comment on column link_pages.published_slug is
  'Slug captured from NexUser.slug at publish time. Keeps URLs stable across slug renames.';
comment on table  link_page_entries is 'Ordered link buttons on a Link Page.';
comment on table  link_page_events  is 'Analytics audit log. Viewer is coarse cookie id — no IP/UA stored.';
