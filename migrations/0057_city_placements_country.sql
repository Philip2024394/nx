-- ─────────────────────────────────────────────────────────────────────
-- Migration 0057 — NEX City country column
--
-- STATUS: UNAPPLIED. Owner-gated per CLAUDE.md §8.d. Authored 2027-01-02.
-- Target project: yhjbhovxzjpfsdktqenb (NX canonical — see CLAUDE.md §8.a).
-- Apply-auth required: explicit owner instruction naming this file AND
-- project ref before any `psql -f` or `supabase db push`.
--
-- Adds:
--   1. `country` column on `city_placements` — ISO 3166-1 alpha-2,
--      uppercase. Null means "resolve from business.shop_profile.home_country
--      at query time" (the app-layer fallback is already in place so this
--      column is additive, not load-bearing, on day one).
--   2. Partial index `city_placements_country_idx` for fast header-flag
--      filtering in the NEX City surface.
--
-- Depends on: 0052_city_environments.sql (must be applied first).
-- Rollback:   0057_city_placements_country_rollback.sql
--
-- Doctrine alignment:
--   • The placement-level country is the *physical* storefront country,
--     never an aspirational export market. The export list lives on
--     the business's shop profile, not here.
--   • `char(2)` + CHECK keeps junk codes out at the DB edge. The app
--     layer also validates against the sealed `COUNTRIES` list in
--     src/lib/countries.ts, so any code that reaches the DB is already
--     canonicalised to uppercase ISO-2 — the CHECK exists to defend the
--     invariant if a future direct-SQL path forgets.
-- ─────────────────────────────────────────────────────────────────────

begin;

alter table city_placements
  add column if not exists country char(2);

alter table city_placements
  drop constraint if exists city_placements_country_iso2;

alter table city_placements
  add constraint city_placements_country_iso2
    check (country is null or country ~ '^[A-Z]{2}$');

create index if not exists city_placements_country_idx
  on city_placements (country)
  where country is not null;

commit;
