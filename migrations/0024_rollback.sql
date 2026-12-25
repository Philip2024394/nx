-- NEX migration 0024 ROLLBACK — Link Page background subsystem.
--
-- STATUS: AUTHORED, NOT APPLIED. Do not run without explicit owner authorisation.
--
-- Reverses 0024_link_page_backgrounds.sql in dependency order:
--   1. Retention view
--   2. RLS policies on link_page_uploads
--   3. Indexes on link_page_uploads
--   4. link_page_uploads table
--   5. Background columns on link_pages
--
-- Safety: this rollback is non-destructive for the owner's actual link-page
-- content — the `background_*` columns are nullable and dropping them is
-- an irreversible but data-preserving change (the resolver falls back to
-- the palette automatically). The uploads table drop is destructive for
-- any live personal-upload bytes still referenced; run only after a
-- successful reconciliation pass has quiesced the ledger.

drop view if exists link_page_uploads_retention_expired;

drop policy if exists link_page_uploads_owner_delete on link_page_uploads;
drop policy if exists link_page_uploads_owner_update on link_page_uploads;
drop policy if exists link_page_uploads_owner_insert on link_page_uploads;
drop policy if exists link_page_uploads_owner_read   on link_page_uploads;

drop index if exists link_page_uploads_state_createdat_idx;
drop index if exists link_page_uploads_owner_state_idx;

drop table if exists link_page_uploads;

alter table link_pages
  drop column if exists background_position_y,
  drop column if exists background_position_x,
  drop column if exists background_ref,
  drop column if exists background_kind;
