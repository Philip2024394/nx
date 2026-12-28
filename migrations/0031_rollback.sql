-- NEX migration 0031 ROLLBACK — Link Page primary location.
--
-- STATUS: AUTHORED, NOT APPLIED. Do not run without explicit owner authorisation.
--
-- Reverses 0031_link_page_location.sql by dropping the primary-location
-- columns in reverse declaration order.
--
-- Safety: all dropped columns are nullable and carry no FK obligations.
-- Running this rollback is data-preserving at the application layer — the
-- resolver treats a missing primary location as "no location attached"
-- and the public Link Page continues to render without the Location view.
-- However, column drops are irreversible once committed: any live
-- primary-location data in these columns will be lost. Only run after
-- confirming no owner is relying on the attached location, or after a
-- data export has been taken.

alter table link_pages
  drop column if exists primary_location_enabled,
  drop column if exists primary_location_hours,
  drop column if exists primary_location_address_visibility,
  drop column if exists primary_location_description,
  drop column if exists primary_location_label,
  drop column if exists primary_location_address,
  drop column if exists primary_location_lng,
  drop column if exists primary_location_lat;
