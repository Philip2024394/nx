-- =====================================================================
-- Migration 0050 — rollback
-- =====================================================================
-- Status: AUTHORED, NOT APPLIED. Owner approval required before apply.
--
-- Target project: yhjbhovxzjpfsdktqenb (canonical NX Supabase).
-- Author:   Claude Code, Friends-Chat M-6 preparation step.
-- Date:     2027-01-01
-- Directive: project_nx_m1_authorisation_2027-01-01.
--
-- Scope
--   Reverses 0050_insert_message_dedup.sql exactly:
--
--     1. Drop the dedup-aware insert_message(…, p_client_message_id)
--        signature.
--     2. Re-create the pre-0050 insert_message signature/body from
--        0017_chat_transactional.sql byte-for-byte (same security-
--        definer, same search_path pin, same comment).
--     3. Drop the partial unique index uq_messages_client_dedup.
--     4. Drop the client_message_id column from `messages`.
--
-- Safety
--   This rollback is safe ONLY when no live application code path is
--   passing p_client_message_id to insert_message at the moment of
--   rollback. Messages already written with a non-NULL
--   client_message_id will lose that metadata when step 4 drops the
--   column; this is accepted because clientMessageId has no read-side
--   consumer outside the dedup contract itself.
--
-- Governance
--   AUTHORED, NOT APPLIED. Do not run against any database — including
--   the sandbox — without explicit owner approval.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1. Drop the M-6 insert_message signature.
-- ---------------------------------------------------------------------
drop function if exists insert_message(
  text,           -- p_conversation_id
  uuid,           -- p_sender_user_id
  text,           -- p_body
  text,           -- p_reply_to_message_id
  timestamptz,    -- p_now
  text            -- p_client_message_id
);

-- ---------------------------------------------------------------------
-- 2. Restore the 0017 insert_message definition byte-for-byte.
-- ---------------------------------------------------------------------
create or replace function insert_message(
  p_conversation_id text,
  p_sender_user_id uuid,
  p_body text,
  p_reply_to_message_id text,
  p_now timestamptz default now()
)
returns messages
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row messages%rowtype;
  v_candidate text := 'msg_' || encode(gen_random_bytes(12), 'hex');
  v_conv conversations%rowtype;
begin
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

  insert into messages (
    id, conversation_id, sender_user_id, body,
    kind, reply_to_message_id,
    created_at
  ) values (
    v_candidate, p_conversation_id, p_sender_user_id, p_body,
    'text', p_reply_to_message_id,
    p_now
  )
  returning * into v_row;

  update conversations
     set last_message_at = p_now,
         updated_at = p_now
   where id = p_conversation_id;

  return v_row;
end;
$$;

comment on function insert_message is
  'Atomic insert of an ordinary chat message (kind=''text'') and bump of '
  'conversations.last_message_at. Opener-kind messages are not emittable '
  'through this function — they come from create_hire_enquiry() or '
  'activate_work_order() only.';

-- ---------------------------------------------------------------------
-- 2b. Restore the 0044 privilege posture on the restored signature.
-- ---------------------------------------------------------------------
-- The DROP in step 1 destroyed the ACLs on the M-6 OID. The CREATE in
-- step 2 otherwise leaves the restored function with the PostgreSQL
-- default EXECUTE TO PUBLIC, which would be a post-rollback privilege
-- regression against 0044. Re-apply the hardened posture against the
-- restored five-argument signature exactly.
revoke execute on function insert_message(
  text,           -- p_conversation_id
  uuid,           -- p_sender_user_id
  text,           -- p_body
  text,           -- p_reply_to_message_id
  timestamptz     -- p_now
) from public;

revoke execute on function insert_message(
  text, uuid, text, text, timestamptz
) from anon;

revoke execute on function insert_message(
  text, uuid, text, text, timestamptz
) from authenticated;

grant execute on function insert_message(
  text, uuid, text, text, timestamptz
) to service_role;

-- ---------------------------------------------------------------------
-- 3. Drop the partial unique dedup index.
-- ---------------------------------------------------------------------
drop index if exists uq_messages_client_dedup;

-- ---------------------------------------------------------------------
-- 4. Drop the client_message_id column.
-- ---------------------------------------------------------------------
alter table messages
  drop column if exists client_message_id;

commit;

-- =====================================================================
-- End of 0050_insert_message_dedup_rollback.sql
-- =====================================================================
