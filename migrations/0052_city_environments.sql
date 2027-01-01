-- 0052_city_environments.sql
--
-- NEX City — platform-controlled shopping & discovery destination.
-- Doctrine sealed by owner 2027-01-01. See
-- docs/product/nex-city-phase-1-architecture.md.
--
-- STATUS: AUTHORED, UNAPPLIED. Do NOT run against production without
-- explicit owner apply-auth. Local dev currently uses
-- data/nex-city-store.json via src/lib/nex-city/store.ts.
--
-- Separation invariant: businesses do NOT own rows here. Every write is
-- gated by `is_hq_admin(auth.uid())` (see companion 0053_city_rls.sql).
-- A business is bound to a city environment only via a
-- `city_placements` row created by HQ moderation — never directly.

create extension if not exists "pgcrypto";

create type city_environment_category as enum (
  'city_street',
  'shopping_district',
  'shopping_mall',
  'neighbourhood',
  'special_district'
);

create table if not exists city_assets (
  id              uuid primary key default gen_random_uuid(),
  kind            text not null check (kind in ('image', 'video')),
  url             text not null,
  width           integer,
  height          integer,
  licence         text not null,
  uploaded_by     uuid not null,                -- HQ admin user id
  created_at      timestamptz not null default now()
);

create index if not exists city_assets_uploaded_by_idx
  on city_assets (uploaded_by);

create table if not exists city_environments (
  id                   uuid primary key default gen_random_uuid(),
  slug                 text not null unique,
  category             city_environment_category not null,
  name                 text not null,
  description          text not null,
  hero_asset_id        uuid not null references city_assets (id)
                         on delete restrict,
  background_asset_id  uuid not null references city_assets (id)
                         on delete restrict,
  is_published         boolean not null default false,
  created_by           uuid not null,             -- HQ admin
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
  -- representation_only is an invariant of the type, not a column:
  -- every environment is illustrative. Real location data lives on
  -- city_placements only.
);

create index if not exists city_environments_category_idx
  on city_environments (category);

create index if not exists city_environments_published_idx
  on city_environments (is_published);

create table if not exists city_placements (
  id                    uuid primary key default gen_random_uuid(),
  business_id           uuid not null,            -- references existing business
  environment_id        uuid not null references city_environments (id)
                          on delete cascade,
  display_context       text not null default 'nex_city'
                          check (display_context = 'nex_city'),
  location_verified     boolean not null default false,
  real_latitude         double precision,
  real_longitude        double precision,
  illustrative_x        double precision,         -- 0..1 in hero asset
  illustrative_y        double precision,
  promoted_until        timestamptz,
  organic_rank          integer not null default 100,
  added_by              uuid not null,
  approved_by           uuid,                     -- null until HQ approves
  created_at            timestamptz not null default now(),
  -- A business can only appear ONCE per environment.
  unique (business_id, environment_id),
  -- Invariant: if location_verified is true, coordinates MUST be set
  -- (doctrine §5: never invent geographical precision).
  constraint city_placements_verified_has_coords check (
    location_verified = false or
    (real_latitude is not null and real_longitude is not null)
  )
);

create index if not exists city_placements_env_idx
  on city_placements (environment_id);
create index if not exists city_placements_business_idx
  on city_placements (business_id);
create index if not exists city_placements_approved_idx
  on city_placements (approved_by) where approved_by is not null;

-- Touch updated_at on environment updates.
create or replace function city_environments_touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists city_environments_touch_updated_at on city_environments;
create trigger city_environments_touch_updated_at
  before update on city_environments
  for each row execute function city_environments_touch_updated_at();
