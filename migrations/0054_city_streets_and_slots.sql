-- ─────────────────────────────────────────────────────────────────────
-- Migration 0054 — NEX City Phase 7 additions
--
-- STATUS: UNAPPLIED. Owner-gated. Authored 2027-01-01.
--
-- Adds:
--   1. `city_streets` — virtual streets inside a district. Districts
--      themselves are code-constant (src/lib/nex-city/districts.ts),
--      NOT a DB table.
--   2. `street_id` + `slot_index` columns on `city_placements`, plus a
--      partial unique index so each (street, slot) pair holds one
--      business.
--
-- Depends on: 0052_city_environments.sql (must be applied first).
-- Rollback:   0054_city_streets_and_slots_rollback.sql
--
-- Doctrine alignment:
--   • District slug is a reference to a sealed static registry, NOT a
--     FK — we deliberately don't normalise the registry into the DB.
--     That keeps the seven districts as code law, not content.
--   • slot_index is smallint with a CHECK for [0, 16). The app layer
--     constrains it further against the street's actual slot_count.
-- ─────────────────────────────────────────────────────────────────────

begin;

create table if not exists city_streets (
  id              text primary key,
  district_slug   text not null,
  slug            text not null,
  label           text not null,
  -- city_environments.id is uuid (0052); FK must match (fix 2027-01-02).
  environment_id  uuid not null references city_environments(id) on delete restrict,
  slot_count      smallint not null default 8
                    check (slot_count > 0 and slot_count <= 16),
  display_order   integer not null default 0,
  is_published    boolean not null default false,
  created_by      uuid not null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (district_slug, slug)
);

create index if not exists city_streets_district_idx
  on city_streets (district_slug);
create index if not exists city_streets_published_idx
  on city_streets (is_published) where is_published = true;

-- Touch updated_at.
create or replace function city_streets_touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists city_streets_touch_updated_at on city_streets;
create trigger city_streets_touch_updated_at
  before update on city_streets
  for each row execute function city_streets_touch_updated_at();

-- Add slot-binding columns to city_placements. Both are nullable so
-- legacy placements (environment-only, no street) remain valid.
alter table city_placements
  add column if not exists street_id text
    references city_streets(id) on delete set null;

alter table city_placements
  add column if not exists slot_index smallint
    check (slot_index is null or (slot_index >= 0 and slot_index < 16));

-- Uniqueness: one business per (street, slot). Applies only to rows
-- that are actually slot-bound; environment-only placements are
-- unaffected.
create unique index if not exists city_placements_street_slot_unique
  on city_placements (street_id, slot_index)
  where street_id is not null and slot_index is not null;

-- Invariant: if street_id is set, slot_index MUST be set (and vice
-- versa). Enforced as a table-level check so partial rows cannot slip
-- past the app-layer validation.
alter table city_placements
  drop constraint if exists city_placements_street_slot_paired;

alter table city_placements
  add constraint city_placements_street_slot_paired check (
    (street_id is null and slot_index is null) or
    (street_id is not null and slot_index is not null)
  );

commit;
