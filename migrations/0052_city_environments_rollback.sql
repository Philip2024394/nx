-- 0052_city_environments_rollback.sql
--
-- Rollback for 0052_city_environments.sql. Drops tables in dependency
-- order. RLS policies from 0053 are dropped automatically when the
-- tables are dropped.

drop trigger  if exists city_environments_touch_updated_at on city_environments;
drop function if exists city_environments_touch_updated_at();

drop table if exists city_placements;
drop table if exists city_environments;
drop table if exists city_assets;

drop type if exists city_environment_category;
