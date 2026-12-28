-- =====================================================================
-- Migration 0041 — HQ Operations Ledger
-- =====================================================================
-- Status: REVIEW ONLY. NOT APPLIED to any Supabase project.
--
-- Target project: yhjbhovxzjpfsdktqenb (canonical NX Supabase per
--                 CLAUDE.md § 8.a, sealed 2026-12-26).
--
-- Purpose
--   Introduces `hq_operations` — a dedicated ledger table for HQ
--   send-as operations (and, by extension, any future HQ-initiated
--   mutation that requires strict idempotency). Separates the
--   business-idempotency concern from the audit-forensics concern
--   (hq_audit_events) so each can evolve independently.
--
-- Design (owner-sealed 2026-12-28, Workstream B)
--   • Primary key: operation_id (text) — minted by the NX server. The
--     server is the sole mintery; clients NEVER mint operation_ids.
--   • Payload fingerprint: SHA-256 hex of the normalised request body.
--     Same operation_id + same fingerprint ⇒ idempotent return. Same
--     operation_id + different fingerprint ⇒ reject.
--   • State: one of ('pending','succeeded','failed'). Under the atomic
--     transaction model, 'pending' is only ever visible WITHIN a
--     transaction — a committed ledger row is terminal. A 'pending'
--     row that becomes visible after commit indicates a design
--     violation and should be surfaced by reconciliation.
--   • message_id (text, FK to messages.id) is set when state becomes
--     'succeeded'. ON DELETE RESTRICT — we never allow message deletes
--     to orphan the ledger reference.
--   • last_event_id (uuid, FK to hq_audit_events.id) references the
--     completion audit event written INSIDE the same transaction.
--
-- Three-verb audit taxonomy
--   • send_as_requested_by_hq  — written by the NX server BEFORE
--     calling the RPC, OUTSIDE the ledger transaction. If this event
--     lands but no ledger row exists, the transaction rolled back or
--     the client never completed the call.
--   • send_as_completed_by_hq  — written INSIDE the ledger RPC
--     transaction, atomic with the message insert and the ledger
--     succeed update.
--   • send_as_failed_by_hq     — written by the NX server AFTER the
--     RPC returns an error, OUTSIDE the ledger transaction.
--
-- Not applied by this file. Prepared for owner-authorised apply only.
-- =====================================================================

begin;

-- REVIEW ONLY — do not apply without owner authorisation naming this file.
-- Dedicated operations ledger. Separate from hq_audit_events so the
-- audit stream stays append-only forensic data and this table carries
-- business idempotency state.
create table if not exists hq_operations (
  operation_id         text        primary key,
  -- The HQ operator who requested the operation (not the represented sender).
  actor_nex_id         text        not null,
  actor_role_at_time   text        not null check (actor_role_at_time in ('super_admin','admin','support')),
  elevation_id         uuid,
  -- The represented sender — an HQ-managed NexUser id.
  account_user_id      uuid        not null,
  -- The target conversation.
  conversation_id      text        not null,
  -- SHA-256 hex of the normalised payload (body, reply_to, sender, conversation).
  -- Caller supplies; server computes. Used to prove idempotency equivalence.
  payload_fingerprint  text        not null check (length(payload_fingerprint) = 64),
  state                text        not null check (state in ('pending','succeeded','failed')),
  started_at           timestamptz not null default now(),
  completed_at         timestamptz,
  failed_at            timestamptz,
  failure_reason       text,
  -- Set on success. FK to messages. ON DELETE RESTRICT so a soft-delete
  -- does not break the reference — soft-delete only toggles deleted_at.
  message_id           text        references messages(id) on delete restrict,
  -- Set on success. FK to the completion audit event. ON DELETE SET
  -- NULL is sufficient; audit rows are never deleted in practice.
  last_event_id        uuid        references hq_audit_events(id) on delete set null,
  -- IP/UA fingerprints forwarded from the NX server for provenance.
  ip_hash              text,
  ua_hash              text,
  check (
    (state = 'pending'   and completed_at is null and failed_at is null and message_id is null) or
    (state = 'succeeded' and completed_at is not null and failed_at is null and message_id is not null) or
    (state = 'failed'    and failed_at is not null and completed_at is null and failure_reason is not null)
  )
);

-- REVIEW ONLY — do not apply without owner authorisation naming this file.
-- Reconciliation scan — committed 'pending' rows should not exist under
-- the atomic model; this index makes any violation cheap to find.
create index if not exists hq_operations_pending_idx
  on hq_operations (started_at)
  where state = 'pending';

-- REVIEW ONLY — do not apply without owner authorisation naming this file.
-- Actor-scoped history for the HQ dashboard.
create index if not exists hq_operations_actor_idx
  on hq_operations (actor_nex_id, started_at desc);

-- REVIEW ONLY — do not apply without owner authorisation naming this file.
-- Conversation-scoped lookup so the operator UI can list all HQ-driven
-- turns inside one managed-account conversation.
create index if not exists hq_operations_conversation_idx
  on hq_operations (conversation_id, started_at desc);

-- REVIEW ONLY — do not apply without owner authorisation naming this file.
-- Account-scoped lookup — all HQ sends for one managed account.
create index if not exists hq_operations_account_idx
  on hq_operations (account_user_id, started_at desc);

-- REVIEW ONLY — do not apply without owner authorisation naming this file.
-- Defence in depth. Service_role bypasses RLS; the app layer enforces
-- the real authorisation. With RLS enabled and no policies, a stray
-- anon/JWT caller receives no rows and cannot write.
alter table hq_operations enable row level security;

-- REVIEW ONLY — do not apply without owner authorisation naming this file.
-- Extend the hq_audit_events action check (if any). 0008 does not
-- constrain action; see audit events enum in
-- src/lib/hq/audit/events.ts which is the application-layer source of
-- truth for allowed actions.

commit;

-- =====================================================================
-- END OF 0041_hq_operations_ledger.sql
-- =====================================================================
