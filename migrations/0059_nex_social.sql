-- 0059_nex_social.sql
-- NEX Socials — v2 persistence schema (DRAFT · REVIEW-ONLY).
--
-- Sealed 2027-01-02. This migration is drafted but **not yet
-- authorised to apply** per CLAUDE.md §8.d ("new migrations are
-- review-only until explicit owner authorisation"). The v1 surface
-- at /socials uses in-memory mock data (see
-- src/components/socials/_mock_profiles.ts) and localStorage-only
-- invitation records; it does NOT touch this schema.
--
-- Scope (from project memory `project_nex_social_vision_2027-01-02`):
--   · nex_social_profile             - discoverable profile
--   · nex_social_profile_photo       - 1..N photos per profile
--   · nex_social_profile_intent      - per-intent visibility toggle
--   · nex_social_first_meeting_pref  - per-intent activity preferences
--   · nex_social_invitation          - invitation records + status
--   · nex_social_block               - blocked-profile list
--   · nex_social_report              - user-submitted reports
--
-- Canonical Supabase project: yhjbhovxzjpfsdktqenb (sealed §8.a).
-- Apply command (when authorised, against sandbox first):
--   supabase db push --linked --project-ref yhjbhovxzjpfsdktqenb
--
-- Rollback lives at 0059_nex_social_rollback.sql.

-- ─── ENUMS ─────────────────────────────────────────────────────────

create type nex_social_intent as enum (
  'dating',
  'friendship',
  'business',
  'activities'
);

create type nex_social_gender as enum (
  'male',
  'female',
  'other'
);

create type nex_social_invitation_status as enum (
  'pending',
  'accepted',
  'declined',
  'expired'
);

-- ─── TABLES ────────────────────────────────────────────────────────

-- Profile — one row per NEX account that has opted into Socials.
create table nex_social_profile (
  id                uuid        primary key default gen_random_uuid(),
  account_id        uuid        not null unique,  -- FK → accounts.id (added post-review)
  first_name        text        not null,
  age               int,
  city              text        not null,
  gender            nex_social_gender not null,
  occupation        text,
  business_info     text,
  photo_url         text        not null,
  bio               text,
  interests         text[]      not null default '{}',
  languages         text[]      not null default '{}',
  verified          boolean     not null default false,
  online            boolean     not null default false,
  distance_km       int,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create index nex_social_profile_city_idx     on nex_social_profile (city);
create index nex_social_profile_gender_idx   on nex_social_profile (gender);
create index nex_social_profile_verified_idx on nex_social_profile (verified);

-- Per-intent visibility toggle (user can hide a given intent
-- without deleting the profile).
create table nex_social_profile_intent (
  profile_id  uuid              not null references nex_social_profile(id) on delete cascade,
  intent      nex_social_intent not null,
  visible     boolean           not null default true,
  primary key (profile_id, intent)
);

-- Per-intent first-meeting activity preferences. Activities are
-- stored as free-text codes matching FIRST_MEETING_ACTIVITIES in
-- src/components/socials/_types.ts. Private venues are OPT-IN only
-- and must never be added here by a default.
create table nex_social_first_meeting_pref (
  profile_id  uuid              not null references nex_social_profile(id) on delete cascade,
  intent      nex_social_intent not null,
  activity    text              not null,
  primary key (profile_id, intent, activity)
);

-- Invitation. The sender proposes an actual first-meeting activity,
-- not a "like". Recipient accepts or declines. Accepted invitations
-- trigger an NX Chat thread creation in the application layer.
create table nex_social_invitation (
  id                 uuid                         primary key default gen_random_uuid(),
  from_profile_id    uuid                         not null references nex_social_profile(id) on delete cascade,
  to_profile_id      uuid                         not null references nex_social_profile(id) on delete cascade,
  intent             nex_social_intent            not null,
  proposed_activity  text                         not null,
  message            text,
  status             nex_social_invitation_status not null default 'pending',
  sent_at            timestamptz                  not null default now(),
  responded_at       timestamptz,
  expires_at         timestamptz                  not null,
  constraint nex_social_invitation_no_self check (from_profile_id <> to_profile_id)
);

create index nex_social_invitation_to_idx     on nex_social_invitation (to_profile_id, status);
create index nex_social_invitation_from_idx   on nex_social_invitation (from_profile_id, status);
create index nex_social_invitation_expires_idx on nex_social_invitation (expires_at) where status = 'pending';

-- Block + report (minimum-viable safety set).
create table nex_social_block (
  blocker_id    uuid        not null references nex_social_profile(id) on delete cascade,
  blocked_id    uuid        not null references nex_social_profile(id) on delete cascade,
  created_at    timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  constraint nex_social_block_no_self check (blocker_id <> blocked_id)
);

create table nex_social_report (
  id             uuid        primary key default gen_random_uuid(),
  reporter_id    uuid        not null references nex_social_profile(id) on delete cascade,
  reported_id    uuid        not null references nex_social_profile(id) on delete cascade,
  reason         text        not null,
  details        text,
  created_at     timestamptz not null default now(),
  resolved_at    timestamptz,
  resolved_by    uuid,
  constraint nex_social_report_no_self check (reporter_id <> reported_id)
);

create index nex_social_report_open_idx on nex_social_report (reported_id) where resolved_at is null;

-- ─── RLS (drafted; owner to confirm before enabling) ──────────────
-- The following statements are commented out intentionally; RLS
-- wiring is a separate owner decision (per feedback_defaulted_policy_
-- not_approved — policy stance is an owner question, not a default).
--
-- alter table nex_social_profile             enable row level security;
-- alter table nex_social_profile_intent      enable row level security;
-- alter table nex_social_first_meeting_pref  enable row level security;
-- alter table nex_social_invitation          enable row level security;
-- alter table nex_social_block               enable row level security;
-- alter table nex_social_report              enable row level security;
