-- NEX Status — additive schema migration
-- Prepared 2026-12-20 for Batch 1 of the NEX Status workstream.
--
-- ============================================================================
-- REVIEW-ONLY — DO NOT APPLY WITHOUT OWNER APPROVAL
-- ============================================================================
--
-- Mirrors `migrations/0001_init.sql` posture (per README.md:16-18): this
-- file exists so the schema is reviewable alongside the code that would
-- consume it, not to be executed by any part of the application. The
-- running system today uses `data/store.json` via `src/lib/data/store.ts`.
--
-- No part of this file is run automatically. No connection string is
-- read. Storage-layer code reads from the JSON mock until the owner
-- clears the Supabase binding and explicitly authorises `psql`-level
-- application.
--
-- Scope: adds four tables (statuses, status_views, status_mentions, and
-- a reserved status_contributions placeholder for Batch 8) plus one
-- column on the existing messages table for Section-10 D15
-- (`reply_to_status_id`). All additive. No existing columns are
-- renamed or dropped.
--
-- Status row lifecycle encodes the 24h expiry invariant via
-- `expires_at`; deletion is soft via `deleted_at` so viewer-list
-- integrity survives cleanup. The server-side background job
-- responsible for physical cleanup lives in Batch 9 and is not
-- introduced by this migration.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- statuses
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS statuses (
  id                      text PRIMARY KEY,
  -- user FKs must match users.id (uuid from 0001); fix 2027-01-02
  owner_user_id           uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  contributor_user_id     uuid REFERENCES users(id) ON DELETE SET NULL,
  parent_status_id        text REFERENCES statuses(id) ON DELETE SET NULL,
  lifecycle               text NOT NULL CHECK (lifecycle IN ('draft','published','expired','deleted')),
  audience                text NOT NULL CHECK (audience IN ('private','contacts','selected')),
  audience_user_ids       jsonb NOT NULL DEFAULT '[]'::jsonb,
  media                   jsonb NOT NULL,
  caption                 text,
  overlays                jsonb NOT NULL DEFAULT '[]'::jsonb,
  link                    text,
  contribution_policy     text NOT NULL CHECK (contribution_policy IN ('nobody','contacts','selected')),
  contribution_allowlist  jsonb NOT NULL DEFAULT '[]'::jsonb,
  viewer_count            integer NOT NULL DEFAULT 0,
  created_at              timestamptz NOT NULL DEFAULT now(),
  published_at            timestamptz,
  expires_at              timestamptz NOT NULL,
  deleted_at              timestamptz,
  CONSTRAINT contribution_identity_consistent
    CHECK ((contributor_user_id IS NULL) = (parent_status_id IS NULL))
);

CREATE INDEX IF NOT EXISTS statuses_owner_created_idx
  ON statuses (owner_user_id, created_at DESC)
  WHERE lifecycle = 'published';

CREATE INDEX IF NOT EXISTS statuses_expires_idx
  ON statuses (expires_at)
  WHERE lifecycle = 'published';

-- ----------------------------------------------------------------------------
-- status_views (one row per (status, viewer); upsert on repeat views)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS status_views (
  id                text PRIMARY KEY,
  status_id         text NOT NULL REFERENCES statuses(id) ON DELETE CASCADE,
  viewer_user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  viewer_state      text NOT NULL CHECK (viewer_state IN ('guest','claimed','deleted')),
  first_viewed_at   timestamptz NOT NULL DEFAULT now(),
  last_viewed_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT status_views_unique UNIQUE (status_id, viewer_user_id)
);

CREATE INDEX IF NOT EXISTS status_views_status_last_idx
  ON status_views (status_id, last_viewed_at DESC);

-- ----------------------------------------------------------------------------
-- status_mentions
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS status_mentions (
  id                 text PRIMARY KEY,
  status_id          text NOT NULL REFERENCES statuses(id) ON DELETE CASCADE,
  mentioned_user_id  uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  by_user_id         uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at         timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS status_mentions_mentioned_idx
  ON status_mentions (mentioned_user_id, created_at DESC);

-- ----------------------------------------------------------------------------
-- messages.reply_to_status_id (Section-10 D15)
--
-- Additive. Existing messages receive NULL. The /api/messages handler
-- will begin writing this field in Batch 2 when the Status viewer's
-- Reply action lands.
-- ----------------------------------------------------------------------------
ALTER TABLE messages
  ADD COLUMN IF NOT EXISTS reply_to_status_id text REFERENCES statuses(id) ON DELETE SET NULL;

COMMIT;

-- ============================================================================
-- ROW-LEVEL SECURITY POLICIES
-- ============================================================================
--
-- RLS templates are drafted below but NOT ENABLED by this migration.
-- Enabling them requires the Supabase binding + authenticated-user JWT
-- claims shape that the owner has not yet cleared. These remain as
-- documentation of intent for the review that will precede Batch 8.
--
-- -- ALTER TABLE statuses ENABLE ROW LEVEL SECURITY;
-- -- CREATE POLICY status_owner_full
-- --   ON statuses
-- --   USING (owner_user_id = auth.uid())
-- --   WITH CHECK (owner_user_id = auth.uid());
-- -- CREATE POLICY status_contacts_read
-- --   ON statuses FOR SELECT
-- --   USING (
-- --     lifecycle = 'published'
-- --     AND (
-- --       (audience = 'private' AND owner_user_id = auth.uid())
-- --       OR (audience = 'contacts' AND EXISTS (
-- --         SELECT 1 FROM contact_invitations ci
-- --         WHERE ci.status = 'accepted'
-- --           AND ((ci.requester_user_id = owner_user_id AND ci.recipient_user_id = auth.uid())
-- --             OR (ci.recipient_user_id = owner_user_id AND ci.requester_user_id = auth.uid()))
-- --       ))
-- --       OR (audience = 'selected' AND auth.uid()::text = ANY (
-- --         SELECT jsonb_array_elements_text(audience_user_ids)))
-- --     )
-- --   );
-- -- ALTER TABLE status_views ENABLE ROW LEVEL SECURITY;
-- -- CREATE POLICY status_views_owner_read
-- --   ON status_views FOR SELECT
-- --   USING (EXISTS (
-- --     SELECT 1 FROM statuses s
-- --     WHERE s.id = status_views.status_id AND s.owner_user_id = auth.uid()));
-- -- CREATE POLICY status_views_self_write
-- --   ON status_views FOR INSERT
-- --   WITH CHECK (viewer_user_id = auth.uid());
-- ============================================================================
