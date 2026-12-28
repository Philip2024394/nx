-- NEX migration 0032 ROLLBACK — Link Page primary location parking flag.
--
-- STATUS: AUTHORED, NOT APPLIED. Do not run without explicit owner authorisation.
--
-- Reverses 0032_link_page_location_parking.sql by dropping the column.
-- Nullable column drop is data-preserving at the app layer (resolver
-- treats missing as "not answered").

alter table link_pages
  drop column if exists primary_location_has_parking;
