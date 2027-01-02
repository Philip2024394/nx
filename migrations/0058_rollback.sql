-- Rollback for 0058_users_extended_jsonb.sql.
-- Drops the extended column. Any data stored there is lost — this is
-- intentional for a rollback; forward-re-apply reinstates the column
-- with default '{}'.

begin;

alter table users drop column if exists extended;

commit;
