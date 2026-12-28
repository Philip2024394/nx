-- NEX migration 0031 — Link Page primary location (business-tier feature).
--
-- STATUS: AUTHORED, NOT APPLIED. Do not run without explicit owner authorisation.
--
-- Scope: persist the single primary location an owner may attach to their
-- Link Page. Mirrors the LinkPageLocation shape in
-- src/lib/link-page/types.ts 1:1. Entitlement enforcement (Business tier
-- and above) happens in the application layer via resolveLocationForPublic
-- and the PATCH /api/link-page handler; this migration does not encode
-- tier checks because stored data may lag behind downgrades, exactly as
-- the LinkPageLayout "lapsed owner" pattern already handles.
--
-- Depends on: 0012_link_pages.sql (link_pages).
--
-- Governance:
--   * Not applied by any build pipeline. Owner must apply this manually.
--   * No data backfill is required: every new column is nullable, and the
--     application resolver already treats a null primary_location as
--     "no location attached".
--   * Row-level security: these columns inherit the existing link_pages
--     RLS — the owner reads/writes their own row only. The public view
--     joins through the same owner-published surface and relies on the
--     application resolver to null-out below-tier owners (see
--     src/lib/link-page/location.ts).
--
-- Rollback: see 0031_rollback.sql — drops all added columns in reverse
-- declaration order.

-- =============================================================================
-- 1. Primary-location columns on link_pages
--
-- All columns nullable so legacy rows (no location) are valid as-is.
-- Latitude / longitude use numeric with range checks matching
-- validateLocation() in src/lib/link-page/validation.ts.
-- =============================================================================

alter table link_pages
  add column if not exists primary_location_lat                 numeric(9,6)  check (primary_location_lat  between -90  and 90),
  add column if not exists primary_location_lng                 numeric(9,6)  check (primary_location_lng  between -180 and 180),
  add column if not exists primary_location_address             text,
  add column if not exists primary_location_label               text,
  add column if not exists primary_location_description         text,
  add column if not exists primary_location_address_visibility  text          check (primary_location_address_visibility in ('full', 'city', 'hidden')),
  add column if not exists primary_location_hours               jsonb,
  add column if not exists primary_location_enabled             boolean;

comment on column link_pages.primary_location_lat                is 'Latitude in [-90, 90]. Null = no location attached.';
comment on column link_pages.primary_location_lng                is 'Longitude in [-180, 180]. Null = no location attached.';
comment on column link_pages.primary_location_address            is 'Owner-entered street address. Max 200 chars (enforced in app layer).';
comment on column link_pages.primary_location_label              is 'Optional business / place name shown on the Location view. Max 80 chars.';
comment on column link_pages.primary_location_description        is 'Optional owner-authored blurb about the location. Max 400 chars.';
comment on column link_pages.primary_location_address_visibility is 'Visibility policy for the printed address: full | city | hidden.';
comment on column link_pages.primary_location_hours              is 'Optional WeeklyHours JSON — see WeeklyHours in src/lib/link-page/types.ts.';
comment on column link_pages.primary_location_enabled            is 'Owner toggle: when false, the public Location view is hidden even for Business+ owners.';
