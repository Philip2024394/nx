-- ─────────────────────────────────────────────────────────────────────
-- Migration 0055 — RLS for NEX City Phase 7 (city_streets).
--
-- STATUS: UNAPPLIED. Owner-gated. Authored 2027-01-01.
--
-- Mirrors the shape of 0053 for the new `city_streets` table.
-- Policies:
--   • Public read gated by `is_published = true`.
--   • All writes require `is_hq_admin(auth.uid())`.
--
-- Depends on: 0054_city_streets_and_slots.sql.
-- Assumes:    `is_hq_admin(uuid)` already defined by earlier HQ RLS.
-- ─────────────────────────────────────────────────────────────────────

begin;

alter table city_streets enable row level security;

drop policy if exists city_streets_public_read on city_streets;
create policy city_streets_public_read on city_streets
  for select
  using (is_published = true);

drop policy if exists city_streets_hq_all on city_streets;
create policy city_streets_hq_all on city_streets
  for all
  using (is_hq_admin(auth.uid()))
  with check (is_hq_admin(auth.uid()));

commit;
