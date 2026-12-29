-- NEX migration 0047 — Live feed RLS policies (counterpart to 0013_live_feed.sql).
--
-- RENAMED 2026-12-29: was previously drafted as `0013_policies.sql`, which
--   collided with `0013_live_feed.sql` on the numeric prefix. NX does not
--   use `supabase db push` so there is no `supabase_migrations.schema_migrations`
--   row collision; the collision was a source-tree naming conflict. Renumbered
--   to the next free prefix (after `0046_user_tier.sql`). Content is applied
--   AFTER 0013_live_feed.sql (which creates the tables) and 0022 (which
--   installs `current_nex_user_id()`). Ordering is satisfied by prefix.
--
-- STATUS: REVIEW ONLY. NOT APPLIED. Do not run without explicit owner
--         authorisation naming this file.
--
-- Depends on: 0013_live_feed.sql (live_* tables + RLS enabled),
--             0022_rls_hire_and_work_orders (introduces current_nex_user_id()).
--             0022 MUST be present in the database before this migration can
--             function; its helper cannot be re-declared here because both
--             would use `create or replace`.
--
-- Doctrine applied:
--
--   1. Session identity: `current_nex_user_id()` (0022). NX does not use
--      Supabase Auth in v1; auth.uid() is never used. The helper reads
--      `current_setting('nex.user_id', true)` which the server-side admin
--      Postgres client sets per request after HMAC-cookie resolution.
--
--   2. FORCE row level security. Matches 0022's defence-in-depth stance so
--      even the table owner cannot bypass RLS outside of service_role.
--      0013_live_feed.sql enabled RLS but did NOT force — this file closes
--      that gap.
--
--   3. Resource-coupled visibility on INSERT. For `live_reactions`,
--      `live_comments`, `live_views`, `live_saves` the actor must be able
--      to SEE the referenced post. A helper function `live_posts_is_visible_to`
--      centralises the visibility predicate so it stays in sync with the
--      SELECT policies on `live_posts`.
--
--   4. Column immutability on UPDATE via BEFORE UPDATE triggers. RLS WITH
--      CHECK cannot pin a column to its pre-update value in PostgreSQL
--      (no OLD reference inside policies). Triggers are the standard
--      idiom. They RAISE on illegal mutation of structural fields:
--        - live_comments:          post_id, author_user_id, id, created_at
--        - live_views:             post_id, viewer_user_id
--        - live_connect_requests:  sender_user_id, recipient_user_id,
--                                   source_post_id, expires_at, created_at
--                                   plus a status-transition guard.
--
--   5. Status transition guard on `live_connect_requests`. Only these
--      transitions are legal via client UPDATE:
--        pending  → accepted | declined | blocked   (recipient path)
--        pending  → withdrawn                        (sender path)
--      The `expired` transition is reserved for service_role sweeps (the
--      policy UPDATE paths above exclude anyone not sender/recipient, and
--      the trigger bypass check below lets service_role perform the sweep).
--
--   6. Service_role continues to bypass RLS. Triggers added here honour
--      that bypass via `current_setting('role') = 'service_role'` check
--      at the top of each trigger body; service-mediated writes
--      (moderation, expiry sweeps, Stripe-settled tips) remain unaffected.
--
--   7. Writes to `live_tips` are owner-side INSERTs blocked: tips rows are
--      inserted by the server ONLY after a signature-verified Stripe
--      Connect event. See 0013_live_feed.sql:187–200 governance note.
--
-- =============================================================================

-- =============================================================================
-- FORCE RLS — complete the posture 0013_live_feed.sql left on `enable` only.
-- =============================================================================

alter table live_posts              force row level security;
alter table live_reactions          force row level security;
alter table live_comments           force row level security;
alter table live_views              force row level security;
alter table live_connect_requests   force row level security;
alter table live_reports            force row level security;
alter table live_blocks             force row level security;
alter table live_not_interested     force row level security;
alter table live_saves              force row level security;
alter table live_tips               force row level security;

-- =============================================================================
-- Visibility helper
--
-- Centralises the "can user U see post P?" predicate used by (a) the
-- SELECT policy on `live_posts` and (b) the INSERT WITH CHECK on every
-- post-coupled interaction table. Keeping the two in one function
-- prevents drift.
--
-- SECURITY DEFINER so the function can read live_posts / live_blocks
-- behind their own RLS without requiring the caller to have SELECT on
-- those tables through their own policy (the WITH CHECK paths for
-- reactions/comments/views/saves must evaluate this without needing a
-- separate policy join).
-- =============================================================================

create or replace function live_posts_is_visible_to(p_post_id text, p_user_id uuid)
returns boolean
language sql
security definer
set search_path = public, pg_catalog
stable
as $$
  select exists (
    select 1
      from live_posts p
     where p.id = p_post_id
       and p.lifecycle = 'published'
       and (
         -- creator always sees their own post
         p.creator_user_id = p_user_id
         -- public: visible unless creator has blocked viewer
         or (
           p.audience = 'public'
           and not exists (
             select 1 from live_blocks b
              where b.blocker_user_id = p.creator_user_id
                and b.blocked_user_id = p_user_id
           )
         )
         -- selected: viewer must be in audience list AND not blocked
         or (
           p.audience = 'selected'
           and p.audience_user_ids ? p_user_id::text
           and not exists (
             select 1 from live_blocks b
              where b.blocker_user_id = p.creator_user_id
                and b.blocked_user_id = p_user_id
           )
         )
         -- 'contacts' audience not supported in v1 and deliberately
         -- omitted; falls through to false
         -- 'private' audience falls through to the creator-only arm above
       )
  );
$$;

-- Lock down executor set per 0044 doctrine.
revoke execute on function live_posts_is_visible_to(text, uuid) from public;
revoke execute on function live_posts_is_visible_to(text, uuid) from anon;
revoke execute on function live_posts_is_visible_to(text, uuid) from authenticated;
grant  execute on function live_posts_is_visible_to(text, uuid) to service_role;

-- =============================================================================
-- live_posts
-- =============================================================================

drop policy if exists live_posts_read_public   on live_posts;
drop policy if exists live_posts_read_selected on live_posts;
drop policy if exists live_posts_read_own      on live_posts;
drop policy if exists live_posts_insert_own    on live_posts;
drop policy if exists live_posts_update_own    on live_posts;

create policy live_posts_read_public
  on live_posts for select
  using (
    current_nex_user_id() is not null
    and lifecycle = 'published'
    and audience = 'public'
    and not exists (
      select 1 from live_blocks b
       where b.blocker_user_id = live_posts.creator_user_id
         and b.blocked_user_id = current_nex_user_id()
    )
  );

-- Selected-audience read: viewer must be in the audience list AND must
-- not have been blocked by the creator. Blocking was missing from the
-- previous draft — tightened 2026-12-29.
create policy live_posts_read_selected
  on live_posts for select
  using (
    current_nex_user_id() is not null
    and lifecycle = 'published'
    and audience = 'selected'
    and audience_user_ids ? current_nex_user_id()::text
    and not exists (
      select 1 from live_blocks b
       where b.blocker_user_id = live_posts.creator_user_id
         and b.blocked_user_id = current_nex_user_id()
    )
  );

create policy live_posts_read_own
  on live_posts for select
  using (
    current_nex_user_id() is not null
    and creator_user_id = current_nex_user_id()
  );

create policy live_posts_insert_own
  on live_posts for insert
  with check (
    current_nex_user_id() is not null
    and creator_user_id = current_nex_user_id()
  );

create policy live_posts_update_own
  on live_posts for update
  using (
    current_nex_user_id() is not null
    and creator_user_id = current_nex_user_id()
  )
  with check (
    current_nex_user_id() is not null
    and creator_user_id = current_nex_user_id()
  );

-- Creator-identity immutability on UPDATE: prevent a post owner from
-- transferring ownership via UPDATE.
drop trigger if exists live_posts_pin_identity on live_posts;
create or replace function live_posts_pin_identity_fn() returns trigger
language plpgsql as $$
begin
  if current_setting('role', true) = 'service_role' then
    return new;
  end if;
  if new.id <> old.id then
    raise exception 'live_posts.id is immutable';
  end if;
  if new.creator_user_id <> old.creator_user_id then
    raise exception 'live_posts.creator_user_id is immutable';
  end if;
  if new.created_at <> old.created_at then
    raise exception 'live_posts.created_at is immutable';
  end if;
  return new;
end;
$$;
create trigger live_posts_pin_identity
  before update on live_posts
  for each row execute function live_posts_pin_identity_fn();

-- No DELETE policy — lifecycle='removed' is the soft-delete contract.

-- =============================================================================
-- live_reactions  (likes)
-- =============================================================================
-- Liker-owned. INSERT now also requires post visibility: a user who cannot
-- see the post may not react to it. (Previously the draft documented this
-- as "enforced indirectly via the posts SELECT policy" — that was wrong,
-- because an attacker who knows the post id can still INSERT without first
-- SELECTing.)

drop policy if exists live_reactions_read_own   on live_reactions;
drop policy if exists live_reactions_insert_own on live_reactions;
drop policy if exists live_reactions_delete_own on live_reactions;

create policy live_reactions_read_own
  on live_reactions for select
  using (
    current_nex_user_id() is not null
    and user_id = current_nex_user_id()
  );

create policy live_reactions_insert_own
  on live_reactions for insert
  with check (
    current_nex_user_id() is not null
    and user_id = current_nex_user_id()
    and live_posts_is_visible_to(post_id, current_nex_user_id())
  );

create policy live_reactions_delete_own
  on live_reactions for delete
  using (
    current_nex_user_id() is not null
    and user_id = current_nex_user_id()
  );

-- =============================================================================
-- live_comments
-- =============================================================================

drop policy if exists live_comments_read_participant on live_comments;
drop policy if exists live_comments_insert_own       on live_comments;
drop policy if exists live_comments_update_own       on live_comments;

create policy live_comments_read_participant
  on live_comments for select
  using (
    current_nex_user_id() is not null
    and deleted_at is null
    and (
      author_user_id = current_nex_user_id()
      or exists (
        select 1 from live_posts p
         where p.id = live_comments.post_id
           and p.creator_user_id = current_nex_user_id()
      )
    )
  );

create policy live_comments_insert_own
  on live_comments for insert
  with check (
    current_nex_user_id() is not null
    and author_user_id = current_nex_user_id()
    and live_posts_is_visible_to(post_id, current_nex_user_id())
  );

create policy live_comments_update_own
  on live_comments for update
  using (
    current_nex_user_id() is not null
    and author_user_id = current_nex_user_id()
  )
  with check (
    current_nex_user_id() is not null
    and author_user_id = current_nex_user_id()
  );

-- Column immutability trigger — pins id, post_id, author_user_id,
-- created_at so a comment author cannot migrate their comment between
-- posts or transfer authorship.
drop trigger if exists live_comments_pin_identity on live_comments;
create or replace function live_comments_pin_identity_fn() returns trigger
language plpgsql as $$
begin
  if current_setting('role', true) = 'service_role' then
    return new;
  end if;
  if new.id <> old.id then
    raise exception 'live_comments.id is immutable';
  end if;
  if new.post_id <> old.post_id then
    raise exception 'live_comments.post_id is immutable';
  end if;
  if new.author_user_id <> old.author_user_id then
    raise exception 'live_comments.author_user_id is immutable';
  end if;
  if new.created_at <> old.created_at then
    raise exception 'live_comments.created_at is immutable';
  end if;
  return new;
end;
$$;
create trigger live_comments_pin_identity
  before update on live_comments
  for each row execute function live_comments_pin_identity_fn();

-- =============================================================================
-- live_views
-- =============================================================================

drop policy if exists live_views_read_self_or_creator on live_views;
drop policy if exists live_views_insert_own          on live_views;
drop policy if exists live_views_update_own          on live_views;

create policy live_views_read_self_or_creator
  on live_views for select
  using (
    current_nex_user_id() is not null
    and (
      viewer_user_id = current_nex_user_id()
      or exists (
        select 1 from live_posts p
         where p.id = live_views.post_id
           and p.creator_user_id = current_nex_user_id()
      )
    )
  );

create policy live_views_insert_own
  on live_views for insert
  with check (
    current_nex_user_id() is not null
    and viewer_user_id = current_nex_user_id()
    and live_posts_is_visible_to(post_id, current_nex_user_id())
  );

create policy live_views_update_own
  on live_views for update
  using (
    current_nex_user_id() is not null
    and viewer_user_id = current_nex_user_id()
  )
  with check (
    current_nex_user_id() is not null
    and viewer_user_id = current_nex_user_id()
  );

-- Column immutability — pin post_id and viewer_user_id on UPDATE.
drop trigger if exists live_views_pin_identity on live_views;
create or replace function live_views_pin_identity_fn() returns trigger
language plpgsql as $$
begin
  if current_setting('role', true) = 'service_role' then
    return new;
  end if;
  if new.post_id <> old.post_id then
    raise exception 'live_views.post_id is immutable';
  end if;
  if new.viewer_user_id <> old.viewer_user_id then
    raise exception 'live_views.viewer_user_id is immutable';
  end if;
  if new.first_at <> old.first_at then
    raise exception 'live_views.first_at is immutable';
  end if;
  return new;
end;
$$;
create trigger live_views_pin_identity
  before update on live_views
  for each row execute function live_views_pin_identity_fn();

-- =============================================================================
-- live_connect_requests  (72-hour Connect)
-- =============================================================================

drop policy if exists live_connect_insert_sender       on live_connect_requests;
drop policy if exists live_connect_read_participant    on live_connect_requests;
drop policy if exists live_connect_update_recipient    on live_connect_requests;
drop policy if exists live_connect_update_sender       on live_connect_requests;

create policy live_connect_insert_sender
  on live_connect_requests for insert
  with check (
    current_nex_user_id() is not null
    and sender_user_id = current_nex_user_id()
    and sender_user_id <> recipient_user_id
    and status = 'pending'
    -- The sender must not be blocked by the recipient at Connect time.
    and not exists (
      select 1 from live_blocks b
       where b.blocker_user_id = live_connect_requests.recipient_user_id
         and b.blocked_user_id = live_connect_requests.sender_user_id
    )
  );

create policy live_connect_read_participant
  on live_connect_requests for select
  using (
    current_nex_user_id() is not null
    and (
      sender_user_id = current_nex_user_id()
      or recipient_user_id = current_nex_user_id()
    )
  );

-- UPDATE paths split: recipient path and sender path. Both constrain the
-- new row to still point at the same sender/recipient/source post /
-- expires_at / created_at (enforced by trigger below). Status transitions
-- are also gated by trigger.
create policy live_connect_update_recipient
  on live_connect_requests for update
  using (
    current_nex_user_id() is not null
    and recipient_user_id = current_nex_user_id()
  )
  with check (
    current_nex_user_id() is not null
    and recipient_user_id = current_nex_user_id()
  );

create policy live_connect_update_sender
  on live_connect_requests for update
  using (
    current_nex_user_id() is not null
    and sender_user_id = current_nex_user_id()
  )
  with check (
    current_nex_user_id() is not null
    and sender_user_id = current_nex_user_id()
  );

-- Column + status-transition immutability trigger.
drop trigger if exists live_connect_pin_identity on live_connect_requests;
create or replace function live_connect_pin_identity_fn() returns trigger
language plpgsql as $$
declare
  acting_user uuid;
  acting_is_recipient boolean;
  acting_is_sender boolean;
begin
  -- Service_role bypass: the expiry sweep updates status to 'expired' and
  -- moderation may need to flip status to 'blocked'. Both run as
  -- service_role, which bypasses RLS and this trigger.
  if current_setting('role', true) = 'service_role' then
    return new;
  end if;

  -- Structural immutability.
  if new.id <> old.id then
    raise exception 'live_connect_requests.id is immutable';
  end if;
  if new.sender_user_id <> old.sender_user_id then
    raise exception 'live_connect_requests.sender_user_id is immutable';
  end if;
  if new.recipient_user_id <> old.recipient_user_id then
    raise exception 'live_connect_requests.recipient_user_id is immutable';
  end if;
  if new.source_post_id is distinct from old.source_post_id then
    raise exception 'live_connect_requests.source_post_id is immutable';
  end if;
  if new.created_at <> old.created_at then
    raise exception 'live_connect_requests.created_at is immutable';
  end if;
  if new.expires_at <> old.expires_at then
    raise exception 'live_connect_requests.expires_at is immutable';
  end if;
  if new.message is distinct from old.message then
    raise exception 'live_connect_requests.message is immutable after creation';
  end if;

  -- Status transition guard. Only 'pending' is a legal starting state
  -- for client-initiated updates; recipient may accept/decline/block,
  -- sender may withdraw. Any other transition is rejected.
  if new.status <> old.status then
    acting_user := current_nex_user_id();
    acting_is_recipient := acting_user is not null and acting_user = old.recipient_user_id;
    acting_is_sender    := acting_user is not null and acting_user = old.sender_user_id;

    if old.status <> 'pending' then
      raise exception 'live_connect_requests: only pending requests may change status (was %)', old.status;
    end if;

    if acting_is_recipient then
      if new.status not in ('accepted', 'declined', 'blocked') then
        raise exception 'live_connect_requests: recipient may only accept/decline/block (got %)', new.status;
      end if;
    elsif acting_is_sender then
      if new.status <> 'withdrawn' then
        raise exception 'live_connect_requests: sender may only withdraw (got %)', new.status;
      end if;
    else
      -- Neither sender nor recipient: policy USING clauses would have
      -- already blocked this row, but belt-and-braces:
      raise exception 'live_connect_requests: only participants may change status';
    end if;

    -- decided_at must be stamped on any non-null outcome transition.
    if new.decided_at is null then
      raise exception 'live_connect_requests: decided_at must be set when status transitions';
    end if;
  end if;

  return new;
end;
$$;
create trigger live_connect_pin_identity
  before update on live_connect_requests
  for each row execute function live_connect_pin_identity_fn();

-- =============================================================================
-- live_reports
-- =============================================================================

drop policy if exists live_reports_read_self   on live_reports;
drop policy if exists live_reports_insert_own  on live_reports;

create policy live_reports_read_self
  on live_reports for select
  using (
    current_nex_user_id() is not null
    and reporter_user_id = current_nex_user_id()
  );

create policy live_reports_insert_own
  on live_reports for insert
  with check (
    current_nex_user_id() is not null
    and reporter_user_id = current_nex_user_id()
    and status = 'open'
  );

-- =============================================================================
-- live_blocks
-- =============================================================================

drop policy if exists live_blocks_read_own    on live_blocks;
drop policy if exists live_blocks_insert_own  on live_blocks;
drop policy if exists live_blocks_delete_own  on live_blocks;

create policy live_blocks_read_own
  on live_blocks for select
  using (
    current_nex_user_id() is not null
    and blocker_user_id = current_nex_user_id()
  );

create policy live_blocks_insert_own
  on live_blocks for insert
  with check (
    current_nex_user_id() is not null
    and blocker_user_id = current_nex_user_id()
    and blocker_user_id <> blocked_user_id
  );

create policy live_blocks_delete_own
  on live_blocks for delete
  using (
    current_nex_user_id() is not null
    and blocker_user_id = current_nex_user_id()
  );

-- =============================================================================
-- live_not_interested
-- =============================================================================

drop policy if exists live_not_interested_read_own   on live_not_interested;
drop policy if exists live_not_interested_insert_own on live_not_interested;
drop policy if exists live_not_interested_delete_own on live_not_interested;

create policy live_not_interested_read_own
  on live_not_interested for select
  using (
    current_nex_user_id() is not null
    and user_id = current_nex_user_id()
  );

create policy live_not_interested_insert_own
  on live_not_interested for insert
  with check (
    current_nex_user_id() is not null
    and user_id = current_nex_user_id()
  );

create policy live_not_interested_delete_own
  on live_not_interested for delete
  using (
    current_nex_user_id() is not null
    and user_id = current_nex_user_id()
  );

-- =============================================================================
-- live_saves
-- =============================================================================

drop policy if exists live_saves_read_own   on live_saves;
drop policy if exists live_saves_insert_own on live_saves;
drop policy if exists live_saves_delete_own on live_saves;

create policy live_saves_read_own
  on live_saves for select
  using (
    current_nex_user_id() is not null
    and user_id = current_nex_user_id()
  );

create policy live_saves_insert_own
  on live_saves for insert
  with check (
    current_nex_user_id() is not null
    and user_id = current_nex_user_id()
    and live_posts_is_visible_to(post_id, current_nex_user_id())
  );

create policy live_saves_delete_own
  on live_saves for delete
  using (
    current_nex_user_id() is not null
    and user_id = current_nex_user_id()
  );

-- =============================================================================
-- live_tips
-- =============================================================================

drop policy if exists live_tips_read_participant on live_tips;

create policy live_tips_read_participant
  on live_tips for select
  using (
    current_nex_user_id() is not null
    and (
      sender_user_id = current_nex_user_id()
      or creator_user_id = current_nex_user_id()
    )
  );

-- No INSERT / UPDATE / DELETE policies. Service_role (the Stripe webhook
-- route) is the sole writer.

-- =============================================================================
-- END OF 0047_live_feed_policies.sql
--
-- Post-apply verification (operator responsibility)
--
--   -- Verify FORCE RLS on all live_* tables:
--   SELECT c.relname, c.relrowsecurity, c.relforcerowsecurity
--     FROM pg_class c
--     JOIN pg_namespace n ON n.oid = c.relnamespace
--    WHERE n.nspname = 'public'
--      AND c.relname LIKE 'live\_%' ESCAPE '\';
--   -- Expected: relrowsecurity=true AND relforcerowsecurity=true for all.
--
--   -- Verify helpers + triggers exist:
--   SELECT p.proname FROM pg_proc p
--     JOIN pg_namespace n ON n.oid = p.pronamespace
--    WHERE n.nspname='public'
--      AND p.proname IN (
--        'current_nex_user_id',
--        'live_posts_is_visible_to',
--        'live_posts_pin_identity_fn',
--        'live_comments_pin_identity_fn',
--        'live_views_pin_identity_fn',
--        'live_connect_pin_identity_fn'
--      );
--
--   -- Verify PUBLIC has no EXECUTE on the visibility helper (use pg_proc.proacl):
--   SELECT p.proname, p.proacl
--     FROM pg_proc p
--     JOIN pg_namespace n ON n.oid = p.pronamespace
--    WHERE n.nspname='public' AND p.proname='live_posts_is_visible_to';
--   -- Expected: no ACL entry granting EXECUTE to PUBLIC (empty grantee);
--   -- service_role should be the sole explicit grantee.
--
--   -- List policies by table:
--   SELECT schemaname, tablename, policyname, cmd
--     FROM pg_policies
--    WHERE schemaname='public' AND tablename LIKE 'live\_%' ESCAPE '\'
--    ORDER BY tablename, cmd, policyname;
--
-- =============================================================================
