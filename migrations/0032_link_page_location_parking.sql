-- NEX migration 0032 — Link Page primary location: parking flag.
--
-- STATUS: AUTHORED, NOT APPLIED. Do not run without explicit owner authorisation.
--
-- Scope: owner directive 2026-12-26 (follow-up) — "also if have parking
-- or not". Add a tri-state nullable boolean to `link_pages` so the public
-- Location card can display "Parking: Available / Not available" when the
-- owner has answered, and nothing when they haven't.
--
-- Depends on: 0031_link_page_location.sql (adds the primary_location_*
-- columns this migration extends).
--
-- Governance:
--   * Not applied by any build pipeline. Owner must apply manually.
--   * No backfill required: null = owner hasn't answered, which is the
--     implicit state for every existing row today.
--
-- Rollback: see 0032_rollback.sql.

alter table link_pages
  add column if not exists primary_location_has_parking boolean;

comment on column link_pages.primary_location_has_parking is
  'Tri-state parking flag for the business location. Null = not answered, true = available, false = not available. Rendered on the public Location card only when non-null.';
