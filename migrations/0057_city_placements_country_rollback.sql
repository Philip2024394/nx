-- ─────────────────────────────────────────────────────────────────────
-- Rollback for 0057_city_placements_country.sql
--
-- STATUS: UNAPPLIED. Owner-gated. Authored 2027-01-02.
--
-- Reverses the additive migration by dropping the index, the CHECK
-- constraint, and the column. Safe to run repeatedly — every step uses
-- IF EXISTS.
-- ─────────────────────────────────────────────────────────────────────

begin;

drop index if exists city_placements_country_idx;

alter table city_placements
  drop constraint if exists city_placements_country_iso2;

alter table city_placements
  drop column if exists country;

commit;
