-- Rollback for 0054_city_streets_and_slots.sql.
-- STATUS: UNAPPLIED. Owner-gated.

begin;

alter table city_placements
  drop constraint if exists city_placements_street_slot_paired;

drop index if exists city_placements_street_slot_unique;

alter table city_placements
  drop column if exists slot_index;

alter table city_placements
  drop column if exists street_id;

drop trigger if exists city_streets_touch_updated_at on city_streets;
drop function if exists city_streets_touch_updated_at();

drop index if exists city_streets_published_idx;
drop index if exists city_streets_district_idx;

drop table if exists city_streets;

commit;
