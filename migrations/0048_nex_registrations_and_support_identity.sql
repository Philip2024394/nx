-- =====================================================================
-- Migration 0048 — nex_registrations durable ledger + support identity
-- =====================================================================
-- Status: AUTHORED, NOT APPLIED. Owner approval required before apply.
--
-- Target project: yhjbhovxzjpfsdktqenb (canonical NX Supabase).
-- Author: Claude Code, owner-sealed autonomous engineering directive
-- Date: 2026-12-29
--
-- Scope
--   Two independent but related additions driven by the "end-to-end
--   Supabase connectivity + HQ administration" directive:
--
--   (1) `nex_registrations` — a dedicated, append-only ledger of NEX
--       ID lifecycle events (created / claimed / reset / deleted /
--       suspended / restored). The application code already writes
--       the same information into `hq_audit_events`
--       (see src/lib/hq/audit/registration-events.ts), which is
--       enough to power /hq/registrations today. This dedicated
--       table is for tighter indexing, richer per-id views, and
--       future reconciliation jobs that want to query
--       "registrations" without competing with the broader audit
--       stream.
--
--   (2) `messages.sent_by_hq` — a boolean column on the Supabase
--       messages table (if present) that distinguishes messages
--       authored by HQ via hq_send_as_managed from genuine user
--       messages. The chat UI renders a "NEX Support" badge when
--       this flag is true (see components/PersonalDestination.tsx
--       and components/chat/ChatBubble.tsx). Without this column
--       the flag defaults to NULL/false and the badge never
--       appears — the UI is already wired, so flipping the column
--       on will immediately light up the badge end-to-end.
--
-- Safety
--   • Defensive `IF NOT EXISTS` / `IF EXISTS` guards throughout.
--   • The `messages` table may not yet exist in the canonical
--     project (chat-plane migration path still in flight). The
--     ALTER is wrapped in a DO block so this migration no-ops
--     cleanly on projects without the table.
--   • RLS: nex_registrations is service-role-only. No anon / auth
--     policies are granted; application code reaches it exclusively
--     through the service-role client (same pattern as
--     hq_audit_events, migration 0008).
--   • No destructive operation (no DROP, no DELETE, no ALTER COLUMN
--     TYPE). This migration only ADDS state.
--
-- Rollback
--   See 0048_rollback.sql for the inverse operations.
-- =====================================================================

BEGIN;

-- ---------------------------------------------------------------------
-- (1) nex_registrations ledger
-- ---------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.nex_registrations (
  id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  at              timestamptz NOT NULL DEFAULT now(),
  nex_id          text        NOT NULL,
  -- Mirrors the hq_audit_events nex_id.* action enum. Kept as text so
  -- new actions can land in application code without an ALTER TYPE
  -- round-trip. Rejected values should be caught by the application
  -- writer; this is a defence-in-depth check only.
  action          text        NOT NULL
                              CHECK (action IN (
                                'nex_id.created',
                                'nex_id.claimed',
                                'nex_id.reset',
                                'nex_id.deleted',
                                'nex_id.suspended',
                                'nex_id.restored'
                              )),
  source          text        NULL, -- 'guest_middleware', 'claim_api', …
  prior_state     text        NULL, -- 'guest' | 'claimed' | 'suspended' | 'deleted'
  new_state       text        NULL,
  -- Opaque sha256(sid) prefix; never raw sid. Nullable for admin-
  -- initiated transitions that have no browser session.
  sid_fingerprint text        NULL,
  details         jsonb       NOT NULL DEFAULT '{}'::jsonb
);

-- Oldest-first per-id lookup for /hq/registrations/[nexId].
CREATE INDEX IF NOT EXISTS nex_registrations_nex_id_at_idx
  ON public.nex_registrations (nex_id, at);

-- Newest-first global scan for /hq/registrations list.
CREATE INDEX IF NOT EXISTS nex_registrations_at_desc_idx
  ON public.nex_registrations (at DESC);

-- Per-action filters.
CREATE INDEX IF NOT EXISTS nex_registrations_action_at_idx
  ON public.nex_registrations (action, at DESC);

ALTER TABLE public.nex_registrations ENABLE ROW LEVEL SECURITY;

-- No anon or authenticated policies are created. Service-role bypasses
-- RLS; every other role is denied by default. Matches hq_audit_events.
REVOKE ALL ON public.nex_registrations FROM PUBLIC;
REVOKE ALL ON public.nex_registrations FROM anon, authenticated;

-- COMMENT ON takes a single string literal; || concat is not legal in
-- that position. Collapsed to one literal (fix 2027-01-02).
COMMENT ON TABLE public.nex_registrations IS
  'NEX ID lifecycle ledger — owner-sealed 2026-12-29. Dedicated durable log of create/claim/reset/delete/suspend/restore events. Append-only; service-role only; mirrors application-side audit rows in hq_audit_events for defence-in-depth and tighter indexing.';

-- ---------------------------------------------------------------------
-- (2) messages.sent_by_hq support-identity flag
-- ---------------------------------------------------------------------
-- Wrapped in DO so this migration no-ops if the messages table
-- isn't present yet in this project.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'messages'
  ) THEN
    IF NOT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name   = 'messages'
        AND column_name  = 'sent_by_hq'
    ) THEN
      EXECUTE $alter$
        ALTER TABLE public.messages
          ADD COLUMN sent_by_hq boolean NOT NULL DEFAULT false
      $alter$;
      -- COMMENT ON takes a single literal; || concat is not legal there.
      -- Collapsed to one literal (fix 2027-01-02).
      EXECUTE $comment$
        COMMENT ON COLUMN public.messages.sent_by_hq IS
          'True when written by hq_send_as_managed on behalf of the account owner. Chat UI renders a NEX Support badge. Owner-sealed 2026-12-29.'
      $comment$;
    END IF;
  END IF;
END$$;

-- NOTE: migration 0042 (hq_send_as_managed) does NOT currently set
-- sent_by_hq. A follow-up migration is required to teach the RPC to
-- INSERT the flag on every message it writes. Authoring that change
-- is dependent on the current 0042 body — tracked in the final
-- report rather than inlined here so this migration remains a pure
-- additive-schema change.

COMMIT;
