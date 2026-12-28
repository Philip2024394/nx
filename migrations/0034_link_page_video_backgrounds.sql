-- NEX migration 0034 — Link Page video backgrounds (Pro tier).
--
-- STATUS: AUTHORED, NOT APPLIED. Do not run without explicit owner authorisation.
--
-- Owner directive 2026-12-28 reversed the 2026-12-25 "no video" clause and
-- authorised paid video backgrounds as a Pro-tier capability. This migration
-- extends the existing Link Page background subsystem (0024) to support
-- MP4/WebM video uploads with a poster-frame fallback for reduced-motion
-- users and lapsed Pro entitlement.
--
-- Scope:
--   1. Extend link_pages.background_kind to include 'video-upload'.
--   2. Add link_pages.background_poster_ref for the poster-frame image.
--   3. Extend link_page_uploads with:
--      - kind column ('image' | 'video') so one ledger table serves both.
--      - duration_ms (nullable; only set for kind='video').
--      - widened mime check to include 'video/mp4' | 'video/webm'.
--      - widened byte_size ceiling to accommodate video (20MB cap enforced
--        at the service boundary; DB cap set defensively at 25MB).
--
-- Depends on: 0024_link_page_backgrounds.sql.
--
-- Governance:
--   * Not applied by any build pipeline. Owner must apply this manually
--     via `supabase db push` on the canonical NX project
--     `yhjbhovxzjpfsdktqenb` (per CLAUDE.md § 8.a, sealed 2026-12-26).
--     NEVER apply against `ijvqdvsvwtwxzcqmoqit` — that is nexapp
--     production and is blocked for NX per § 8.b.
--   * Preserves the four 2026-12-25 safeguards (provenance, lifecycle,
--     optimisation, accessibility) — see video-service.ts.
--   * Entitlement is enforced at the API route layer, not in SQL — a Pro
--     user whose subscription lapses can still have a video row in the
--     ledger; the public renderer falls back to the poster image.
--
-- Rollback: see 0034_rollback.sql.

-- =============================================================================
-- 1. Extend background_kind to include video-upload + add poster ref column
-- =============================================================================

alter table link_pages
  drop constraint if exists link_pages_background_kind_check;

alter table link_pages
  add constraint link_pages_background_kind_check
  check (background_kind is null
         or background_kind in ('none', 'library', 'upload', 'color', 'video-upload'));

alter table link_pages
  add column if not exists background_poster_ref text;

comment on column link_pages.background_kind is
  'One of none | library | upload | color | video-upload. Null = legacy row, treated as none.';
comment on column link_pages.background_poster_ref is
  'Only populated when background_kind=video-upload. link_page_uploads.id (kind=image) used as <video poster> + reduced-motion fallback.';

-- =============================================================================
-- 2. Extend link_page_uploads for kind=video
-- =============================================================================

alter table link_page_uploads
  add column if not exists kind text not null default 'image'
    check (kind in ('image', 'video'));

alter table link_page_uploads
  add column if not exists duration_ms integer
    check (duration_ms is null or (duration_ms > 0 and duration_ms <= 15000));

-- Widen the mime whitelist to accept both image and video mimes. Postgres
-- requires drop + re-add to change a CHECK constraint.
alter table link_page_uploads
  drop constraint if exists link_page_uploads_mime_check;

alter table link_page_uploads
  add constraint link_page_uploads_mime_check
  check (mime in (
    'image/jpeg', 'image/png', 'image/webp',
    'video/mp4',  'video/webm'
  ));

-- Cross-column invariant: video rows MUST have duration_ms + video mime;
-- image rows MUST have null duration_ms + image mime. Enforced defensively
-- so a buggy insert cannot create an inconsistent row.
alter table link_page_uploads
  drop constraint if exists link_page_uploads_kind_mime_consistency;

alter table link_page_uploads
  add constraint link_page_uploads_kind_mime_consistency
  check (
    (kind = 'image' and mime in ('image/jpeg', 'image/png', 'image/webp') and duration_ms is null)
    or
    (kind = 'video' and mime in ('video/mp4', 'video/webm') and duration_ms is not null)
  );

-- Widen the byte_size cap defensively (service enforces 10MB image / 20MB
-- video; DB cap is a safety net).
alter table link_page_uploads
  drop constraint if exists link_page_uploads_byte_size_check;

alter table link_page_uploads
  add constraint link_page_uploads_byte_size_check
  check (byte_size > 0 and byte_size <= 26214400);  -- 25 MB

comment on column link_page_uploads.kind is
  'image | video. Discriminates between poster/background uploads and Pro-tier video uploads. See src/lib/link-page/backgrounds/uploads/types.ts.';
comment on column link_page_uploads.duration_ms is
  'Only set for kind=video. In milliseconds. Capped at 15,000ms (15s loop). Null for kind=image.';

-- Helpful index for the video-background resolver + reconciler.
create index if not exists link_page_uploads_kind_state_idx
  on link_page_uploads (kind, state);
