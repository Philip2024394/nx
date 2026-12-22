-- NEX migration 0013 — NEX Live (vertical feed + Connect requests).
--
-- STATUS: AUTHORED, NOT APPLIED. Do not run without explicit owner authorisation.
--
-- Scope: persist Live feed posts, likes, comments, views, 72-hour Connect
-- requests, per-post reports, and per-user blocks behind RLS. The
-- application layer currently stores Live data in the JSON sidecar at
-- data/live.json (see src/lib/live/store.ts). This migration is the
-- Supabase target shape used when the gate is cleared — mirrors the
-- in-memory types 1:1.
--
-- Depends on: 0001_init.sql (users), 0006_rls_lockdown.sql (RLS pattern),
-- 0011_products_create_cap_gate.sql (shop allowance pattern reused for
-- rate limits).
--
-- Governance:
--   * Not applied by any build pipeline. Owner must apply this manually
--     via `supabase db push` on the canonical project.
--   * No live data is inserted here. Seed rows are a separate authoring step.
--   * Connect request expiry is enforced server-side via (a) the `expires_at`
--     column plus (b) an idempotent sweep in the application layer. No
--     cron/trigger is required for the JSON-sidecar implementation; the
--     Supabase variant uses a scheduled function (see 0013_notes.md to be
--     authored before apply).
--   * Principle #2 is enforced in the application layer, NOT the schema:
--     a Live like / comment / view / follow MUST NOT create a contact row.
--     This is a code-review invariant with tests, because the schema cannot
--     express "the absence of a row in table X when row Y is written".

-- =============================================================================
-- Tables
-- =============================================================================

create table if not exists live_posts (
  id                 text primary key,
  creator_user_id    uuid not null references users(id) on delete cascade,
  kind               text not null check (kind in ('video', 'image', 'text')),
  caption            text,
  media_src          text,                 -- store key / signed URL target
  media_width        int,
  media_height       int,
  media_duration_ms  int,                  -- null for image/text
  poster_src         text,                 -- video first-frame poster
  music_track_id     text,                 -- optional NEX music catalogue id
  music_label        text,                 -- display label; licensing gated
  audience           text not null check (audience in ('private', 'selected', 'contacts', 'public')),
  audience_user_ids  jsonb not null default '[]'::jsonb,
  lifecycle          text not null check (lifecycle in ('draft', 'published', 'removed')),
  like_count         int not null default 0,
  comment_count      int not null default 0,
  view_count         int not null default 0,
  share_count        int not null default 0,
  created_at         timestamptz not null default now(),
  published_at       timestamptz,
  removed_at         timestamptz,
  constraint live_posts_media_required check (
    (kind = 'text' and media_src is null)
    or (kind in ('video', 'image') and media_src is not null)
  )
);

create index if not exists live_posts_feed_idx
  on live_posts (lifecycle, published_at desc)
  where lifecycle = 'published' and audience = 'public';

create index if not exists live_posts_creator_idx
  on live_posts (creator_user_id, created_at desc);

create table if not exists live_reactions (
  post_id        text not null references live_posts(id) on delete cascade,
  user_id        uuid not null references users(id) on delete cascade,
  kind           text not null check (kind in ('like')),
  created_at     timestamptz not null default now(),
  primary key (post_id, user_id, kind)
);

create index if not exists live_reactions_by_user_idx
  on live_reactions (user_id, created_at desc);

create table if not exists live_comments (
  id             text primary key,
  post_id        text not null references live_posts(id) on delete cascade,
  author_user_id uuid not null references users(id) on delete cascade,
  body           text not null,
  created_at     timestamptz not null default now(),
  edited_at      timestamptz,
  deleted_at     timestamptz,                -- soft-delete for moderation
  deleted_by     uuid references users(id)
);

create index if not exists live_comments_by_post_idx
  on live_comments (post_id, created_at asc)
  where deleted_at is null;

create table if not exists live_views (
  post_id        text not null references live_posts(id) on delete cascade,
  viewer_user_id uuid not null references users(id) on delete cascade,
  first_at       timestamptz not null default now(),
  last_at        timestamptz not null default now(),
  primary key (post_id, viewer_user_id)
);

-- 72-hour Connect requests. Independent of ContactInvitation (24h flow for
-- the main contacts system). Owner directive 2026-12-22: Live discovery
-- MUST NOT auto-create contacts; acceptance here does — and only then —
-- following existing NEX contact rules at the application layer.
create table if not exists live_connect_requests (
  id              text primary key,
  sender_user_id  uuid not null references users(id) on delete cascade,
  recipient_user_id uuid not null references users(id) on delete cascade,
  source_post_id  text references live_posts(id) on delete set null,
  message         text,                     -- optional sender note, length-capped
  status          text not null check (status in ('pending', 'accepted', 'declined', 'withdrawn', 'expired', 'blocked')),
  created_at      timestamptz not null default now(),
  decided_at      timestamptz,
  expires_at      timestamptz not null,     -- exactly createdAt + 72h
  -- Only ONE pending request from sender → recipient at a time.
  constraint live_connect_no_duplicate_pending
    exclude using btree (sender_user_id with =, recipient_user_id with =)
    where (status = 'pending')
);

create index if not exists live_connect_recipient_idx
  on live_connect_requests (recipient_user_id, status, created_at desc);

create index if not exists live_connect_sender_idx
  on live_connect_requests (sender_user_id, status, created_at desc);

create index if not exists live_connect_expiry_sweep_idx
  on live_connect_requests (expires_at)
  where status = 'pending';

-- Per-post reports. Flags routed to a moderation queue (future feature,
-- gated by owner approval of moderation surface). Reporters are deduped
-- per post so a single user cannot inflate the signal.
create table if not exists live_reports (
  id              text primary key,
  post_id         text not null references live_posts(id) on delete cascade,
  reporter_user_id uuid not null references users(id) on delete cascade,
  reason          text not null,            -- bounded category tag
  context         text,                     -- up to 500 chars
  status          text not null check (status in ('open', 'actioned', 'dismissed')),
  created_at      timestamptz not null default now(),
  resolved_at     timestamptz,
  resolved_by     uuid references users(id),
  unique (post_id, reporter_user_id)
);

create index if not exists live_reports_queue_idx
  on live_reports (status, created_at)
  where status = 'open';

-- User-level blocks (Live-scoped; separate from any future global block
-- surface). Blocking X: (a) hides X's content from user's feed, (b) blocks
-- X from commenting / Connecting / tipping / viewing user's Live content.
create table if not exists live_blocks (
  blocker_user_id uuid not null references users(id) on delete cascade,
  blocked_user_id uuid not null references users(id) on delete cascade,
  created_at      timestamptz not null default now(),
  primary key (blocker_user_id, blocked_user_id),
  constraint live_blocks_no_self check (blocker_user_id <> blocked_user_id)
);

-- User-level "not interested" hints (feed ranking signal; not a hard block).
create table if not exists live_not_interested (
  user_id         uuid not null references users(id) on delete cascade,
  target_user_id  uuid references users(id) on delete cascade,
  post_id         text references live_posts(id) on delete cascade,
  created_at      timestamptz not null default now(),
  check ((target_user_id is not null) or (post_id is not null))
);

create index if not exists live_not_interested_user_idx
  on live_not_interested (user_id);

-- User-level saves. Separate from any shop-save pattern.
create table if not exists live_saves (
  user_id         uuid not null references users(id) on delete cascade,
  post_id         text not null references live_posts(id) on delete cascade,
  created_at      timestamptz not null default now(),
  primary key (user_id, post_id)
);

-- Creator tips (Stripe Connect integration). ROW INSERTED ONLY AFTER a
-- successful Stripe payment-intent → transfer. The application layer MUST
-- NEVER write a tip row from a client claim alone. Until Stripe Connect is
-- approved + wired, the `/api/live/tip` boundary refuses to create rows
-- and returns a "tipping not yet available" response.
create table if not exists live_tips (
  id                      text primary key,
  sender_user_id          uuid not null references users(id) on delete cascade,
  creator_user_id         uuid not null references users(id) on delete cascade,
  post_id                 text references live_posts(id) on delete set null,
  amount_minor            int not null check (amount_minor > 0),
  currency                text not null,
  stripe_payment_intent   text not null,
  stripe_transfer_id      text,
  status                  text not null check (status in ('pending', 'succeeded', 'refunded', 'failed')),
  created_at              timestamptz not null default now(),
  settled_at              timestamptz
);

create index if not exists live_tips_creator_idx
  on live_tips (creator_user_id, created_at desc);

-- =============================================================================
-- Row-level security
-- =============================================================================

alter table live_posts              enable row level security;
alter table live_reactions          enable row level security;
alter table live_comments           enable row level security;
alter table live_views              enable row level security;
alter table live_connect_requests   enable row level security;
alter table live_reports            enable row level security;
alter table live_blocks             enable row level security;
alter table live_not_interested     enable row level security;
alter table live_saves              enable row level security;
alter table live_tips               enable row level security;

-- Policy names are placeholders; concrete policies depend on the auth
-- claim shape used by the canonical Supabase project. Sketched here:
--
--   live_posts: public SELECT on lifecycle='published' AND audience='public'
--     AND no live_block from the post creator to current viewer; private
--     posts selectable only by owner; 'selected' audience selectable by
--     userIds in audience_user_ids OR the creator; 'contacts' audience
--     selectable by accepted-contact set.
--
--   live_connect_requests: INSERT by sender; SELECT by sender OR recipient;
--     UPDATE (accept/decline) by recipient only; UPDATE (withdraw) by
--     sender only; DELETE never (expiry sweep does UPDATE → 'expired').
--
-- Draft policies live in 0013_policies.sql (TO BE AUTHORED before apply).
