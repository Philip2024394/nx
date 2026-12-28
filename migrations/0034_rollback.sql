-- NEX migration 0034 rollback — revert Link Page video backgrounds.
--
-- STATUS: AUTHORED, NOT APPLIED. Pairs with 0034_link_page_video_backgrounds.sql.
--
-- Drops the video additions in strict reverse order. After this script
-- any video rows in link_page_uploads will fail the restored CHECK
-- constraints — the caller MUST delete video rows first if they exist:
--
--   delete from link_page_uploads where kind = 'video';
--   update link_pages set background_kind = 'none',
--                         background_ref = null,
--                         background_poster_ref = null
--     where background_kind = 'video-upload';
--
-- and only then apply this rollback.

drop index if exists link_page_uploads_kind_state_idx;

alter table link_page_uploads
  drop constraint if exists link_page_uploads_kind_mime_consistency;

alter table link_page_uploads
  drop constraint if exists link_page_uploads_byte_size_check;

alter table link_page_uploads
  add constraint link_page_uploads_byte_size_check
  check (byte_size > 0);

alter table link_page_uploads
  drop constraint if exists link_page_uploads_mime_check;

alter table link_page_uploads
  add constraint link_page_uploads_mime_check
  check (mime in ('image/jpeg', 'image/png', 'image/webp'));

alter table link_page_uploads drop column if exists duration_ms;
alter table link_page_uploads drop column if exists kind;

alter table link_pages drop column if exists background_poster_ref;

alter table link_pages
  drop constraint if exists link_pages_background_kind_check;

alter table link_pages
  add constraint link_pages_background_kind_check
  check (background_kind is null or background_kind in ('none', 'library', 'upload', 'color'));
