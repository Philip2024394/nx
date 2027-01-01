-- =====================================================================
-- Migration 0050 — insert_message client-idempotency dedup (M-6)
-- =====================================================================
-- Status: AUTHORED, NOT APPLIED. Owner approval required before apply.
--
-- Target project: yhjbhovxzjpfsdktqenb (canonical NX Supabase, PRODUCTION
--                 per memory project_nx_vault_canonical_supabase_project
--                 sealed 2026-12-26). A non-production NX Supabase
--                 project does not currently exist; provisioning that
--                 sandbox remains a separate prerequisite before any
--                 apply.
-- Author:   Claude Code, Friends-Chat M-6 preparation step.
-- Date:     2027-01-01
-- Directive: project_nx_m1_authorisation_2027-01-01 (sealed owner
--           authorisation to author 0050 + rollback without applying).
-- Architecture: project_nx_friends_chat_architecture_doctrine_2026-12-29
--           Decision 2 — "clientMessageId dedup MUST be enforced by the
--           durable database operation (the insert_message RPC / its
--           unique index), not by the JSON fallback or the in-memory
--           relay."
-- Reservation: migration 0051_payment_cards.sql header explicitly
--           records that slot 0050 was reserved for the chat-dedup
--           workstream and intentionally skipped there. This migration
--           fills that reservation exactly as planned.
--
-- Scope
--   Closes M-6 of the sealed Friends-Chat milestone sequence by
--   materialising a durable, database-enforced idempotency contract
--   for client-originated chat messages.
--
--   1. Adds a nullable `client_message_id text` column to `messages`.
--      Historical rows remain NULL; only future inserts that arrive
--      with a client-supplied idempotency token populate it.
--
--   2. Adds a partial UNIQUE INDEX on
--           (conversation_id, sender_user_id, client_message_id)
--      WHERE client_message_id IS NOT NULL.
--      This is the single source of truth for dedup. Any retried POST
--      carrying the same (conversation, sender, clientMessageId)
--      triple can never produce a second row.
--
--   3. Replaces the `insert_message` RPC with a signature that accepts
--      an optional `p_client_message_id text default null` as a new
--      trailing parameter. When supplied, the RPC first looks up the
--      pre-existing row for that triple and returns it verbatim. When
--      NULL (legacy callers), behaviour is bit-for-bit identical to
--      the 0017 definition: generate a fresh id, insert, bump
--      conversation.last_message_at.
--
-- Doctrine
--   • Strictly additive on the data side: no DROP COLUMN, no ALTER
--     COLUMN TYPE, no data deletion. The new column is nullable with
--     no default, so existing rows are unaffected on the cut-over.
--   • The RPC signature change IS a true signature change (new
--     parameter), so Postgres forbids plain CREATE OR REPLACE and we
--     must DROP and re-create. No caller inside migrations/** invokes
--     insert_message() — 0016, 0019, 0021, 0030, 0042 all write into
--     `messages` directly for their server-originated kinds (openers,
--     work-orders, HQ impersonation) and are unaffected. The only
--     application caller is src/lib/chat/insert-message-transactional
--     (via the messages route M-1 path), which uses named arguments
--     and will be updated to pass p_client_message_id in a follow-up
--     change outside this migration.
--   • Security-definer and search_path pinning are preserved byte-for-
--     byte from 0017 to keep the privilege envelope unchanged.
--   • No RLS policies are added or altered. The existing RLS posture
--     on `messages` continues to govern row visibility.
--   • Friends-Chat Rule #4 (tier never blocks personal chat) is not
--     touched: this migration only adds an idempotency receipt and
--     contains no tier branching.
--
-- Sequencing gate
--   M-2 must not precede M-6. This migration IS M-6. Once applied in
--   a sandbox and verified, M-2 (peer_conversations table and
--   conversation-resolution RPC) may proceed. Until then M-2 remains
--   BLOCKED per the 2027-01-01 owner seal.
--
-- Depends on
--   • 0001_init.sql               (creates `messages` table)
--   • 0014_product_kind_and_message_discriminator.sql
--                                  (adds kind + reply_to_message_id)
--   • 0017_chat_transactional.sql (original insert_message definition)
--
-- Rollback
--   0050_insert_message_dedup_rollback.sql restores the 0017 function
--   body exactly, drops the unique index, and drops the
--   client_message_id column. The rollback is safe iff no application
--   code path is still passing p_client_message_id at the moment of
--   rollback.
--
-- Governance
--   AUTHORED, NOT APPLIED. Do not run against any database — including
--   the sandbox — without explicit owner approval. The 2027-01-01
--   seal authorises authoring only.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1. Column
-- ---------------------------------------------------------------------
alter table messages
  add column if not exists client_message_id text;

comment on column messages.client_message_id is
  'Client-supplied idempotency token (uuid-ish, <=128 chars) for POST '
  'retries. Unique per (conversation_id, sender_user_id) via the '
  'uq_messages_client_dedup partial index. NULL for historical rows '
  'and for any insert path that does not carry a client token (HQ '
  'impersonation, work-order openers, etc.).';

-- ---------------------------------------------------------------------
-- 2. Partial unique index (the durable dedup contract)
-- ---------------------------------------------------------------------
create unique index if not exists uq_messages_client_dedup
  on messages (conversation_id, sender_user_id, client_message_id)
  where client_message_id is not null;

comment on index uq_messages_client_dedup is
  'Friends-Chat M-6 dedup: enforces at the durable layer that a given '
  '(conversation, sender, clientMessageId) triple can produce at most '
  'one row. Partial on NOT NULL so historical and server-originated '
  'rows are not constrained.';

-- ---------------------------------------------------------------------
-- 3. insert_message — replace with dedup-aware body
-- ---------------------------------------------------------------------
-- A signature change (new trailing parameter) is not allowed by
-- CREATE OR REPLACE, so we drop the exact 0017 signature first.
drop function if exists insert_message(
  text,           -- p_conversation_id
  uuid,           -- p_sender_user_id
  text,           -- p_body
  text,           -- p_reply_to_message_id
  timestamptz     -- p_now
);

create function insert_message(
  p_conversation_id     text,
  p_sender_user_id      uuid,
  p_body                text,
  p_reply_to_message_id text,
  p_now                 timestamptz default now(),
  p_client_message_id   text        default null
)
returns messages
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row       messages%rowtype;
  v_candidate text := 'msg_' || encode(gen_random_bytes(12), 'hex');
  v_conv      conversations%rowtype;
begin
  -- Fast-path dedup: if the caller supplied a client idempotency token
  -- and a row for (conversation, sender, token) already exists, return
  -- it verbatim. This is the retry-safe path: the client can POST the
  -- same envelope any number of times and observe the same message id.
  if p_client_message_id is not null then
    select * into v_row
      from messages
     where conversation_id   = p_conversation_id
       and sender_user_id    = p_sender_user_id
       and client_message_id = p_client_message_id
     limit 1;
    if found then
      return v_row;
    end if;
  end if;

  -- Load conversation under row lock so we serialise concurrent
  -- last_message_at updates and verify participation.
  select * into v_conv
    from conversations where id = p_conversation_id for update;
  if not found then
    raise exception 'conversation_not_found' using errcode = 'P0001';
  end if;
  if p_sender_user_id <> v_conv.owner_user_id
     and p_sender_user_id <> v_conv.visitor_user_id then
    raise exception 'conversation_not_participant' using errcode = 'P0002';
  end if;

  -- Insert. If two retries race past the fast-path lookup and both
  -- attempt to insert with the same client token, the partial unique
  -- index uq_messages_client_dedup forces one of them into the
  -- ON CONFLICT branch, where we reload and return the winner.
  --
  -- Partial unique indexes are NOT addressable as constraints, so we
  -- must use the index-inference form. The WHERE predicate below is
  -- byte-identical to the predicate on uq_messages_client_dedup; any
  -- drift breaks inference and the statement fails at runtime.
  --
  -- When p_client_message_id is NULL (legacy callers), the inserted
  -- row has NULL client_message_id and is therefore excluded from the
  -- partial index, so no conflict is possible and DO NOTHING is a
  -- no-op — the INSERT succeeds unconditionally and RETURNING yields
  -- the new row. When p_client_message_id is NOT NULL, either the
  -- INSERT wins and RETURNING yields the new row, or it loses the
  -- race and we enter the reload branch below.
  insert into messages (
    id, conversation_id, sender_user_id, body,
    kind, reply_to_message_id,
    created_at,
    client_message_id
  ) values (
    v_candidate, p_conversation_id, p_sender_user_id, p_body,
    'text', p_reply_to_message_id,
    p_now,
    p_client_message_id
  )
  on conflict (conversation_id, sender_user_id, client_message_id)
    where client_message_id is not null
    do nothing
  returning * into v_row;

  if not found then
    -- Losing the race: reload the winner's row by the dedup triple.
    -- p_client_message_id is guaranteed non-null here because the
    -- partial index only fires on NOT NULL rows.
    select * into v_row
      from messages
     where conversation_id   = p_conversation_id
       and sender_user_id    = p_sender_user_id
       and client_message_id = p_client_message_id
     limit 1;
    if not found then
      raise exception 'insert_message_dedup_lost_row'
        using errcode = 'P0003';
    end if;
    return v_row;
  end if;

  update conversations
     set last_message_at = p_now,
         updated_at      = p_now
   where id = p_conversation_id;

  return v_row;
end;
$$;

comment on function insert_message is
  'Atomic insert of an ordinary chat message (kind=''text'') with '
  'optional client-idempotency dedup (M-6, 2027-01-01). If '
  'p_client_message_id is supplied, repeated invocations for the same '
  '(conversation, sender, token) triple return the original row. '
  'Opener-kind messages are not emittable through this function — '
  'they come from create_hire_enquiry() or activate_work_order() '
  'only.';

-- ---------------------------------------------------------------------
-- 4. Restore the 0044 privilege posture on the new signature.
-- ---------------------------------------------------------------------
-- DROP FUNCTION in step 3 destroyed the ACLs that 0044_privilege_
-- hardening.sql applied to the pre-0050 insert_message OID
-- (REVOKE from public/anon/authenticated, GRANT to service_role).
-- The newly created function otherwise starts with PostgreSQL's
-- default EXECUTE TO PUBLIC, which would regress the hardened
-- posture. The block below re-applies that posture against the new
-- six-argument signature exactly.
revoke execute on function insert_message(
  text,           -- p_conversation_id
  uuid,           -- p_sender_user_id
  text,           -- p_body
  text,           -- p_reply_to_message_id
  timestamptz,    -- p_now
  text            -- p_client_message_id
) from public;

revoke execute on function insert_message(
  text, uuid, text, text, timestamptz, text
) from anon;

revoke execute on function insert_message(
  text, uuid, text, text, timestamptz, text
) from authenticated;

grant execute on function insert_message(
  text, uuid, text, text, timestamptz, text
) to service_role;

commit;

-- =====================================================================
-- End of 0050_insert_message_dedup.sql
-- =====================================================================
