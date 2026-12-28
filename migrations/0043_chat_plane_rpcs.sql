-- =====================================================================
-- Migration 0043 — Chat-plane RPCs (conversation + message mutations)
-- =====================================================================
-- Status: REVIEW ONLY. NOT APPLIED to any Supabase project.
--
-- Target project: yhjbhovxzjpfsdktqenb (canonical NX Supabase).
-- Depends on: 0001 (users, conversations, messages), 0014 (messages
--             kind + reactions table), 0017 (insert_message +
--             find_or_create_conversation).
--
-- Purpose
--   The chat plane currently has two Supabase RPCs (insert_message +
--   find_or_create_conversation, migration 0017). Other chat
--   mutations — mark-read, status change, reactions — write directly
--   to data/store.json through the application layer. When Supabase
--   is the authoritative backend this produces split-persistence
--   (some chat state in SQL, some in JSON). This migration adds the
--   missing server-side RPCs so EVERY chat mutation has a transactional
--   counterpart available to the transactional.ts dispatcher.
--
-- All functions here are SECURITY DEFINER with explicit grants so
-- anon and authenticated clients cannot invoke them directly.
-- Caller-identity remains enforced by the application layer; these
-- RPCs validate the supplied participant uuid against the conversation
-- as a defence-in-depth belt — NOT as the authorisation boundary.
--
-- Not applied by this file.
-- =====================================================================

begin;

-- =====================================================================
-- mark_conversation_read — flip read_at on every unread incoming
-- message for the given participant. Returns the affected count.
-- =====================================================================

-- REVIEW ONLY — do not apply without owner authorisation naming this file.
create or replace function mark_conversation_read(
  p_conversation_id text,
  p_actor_user_id   uuid,
  p_now             timestamptz default now()
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_conv conversations%rowtype;
  v_affected integer;
begin
  select * into v_conv from conversations where id = p_conversation_id for update;
  if not found then
    raise exception 'conversation_not_found' using errcode = 'P0001';
  end if;
  if p_actor_user_id <> v_conv.owner_user_id
     and p_actor_user_id <> v_conv.visitor_user_id then
    raise exception 'conversation_not_participant' using errcode = 'P0002';
  end if;

  update messages
     set read_at = p_now
   where conversation_id = p_conversation_id
     and sender_user_id <> p_actor_user_id
     and read_at is null;

  get diagnostics v_affected = row_count;
  return v_affected;
end;
$$;

comment on function mark_conversation_read is
  'Mark every unread incoming message in a conversation as read for '
  'the given participant. Returns affected row count.';

revoke execute on function mark_conversation_read(text, uuid, timestamptz) from public;
revoke execute on function mark_conversation_read(text, uuid, timestamptz) from anon;
revoke execute on function mark_conversation_read(text, uuid, timestamptz) from authenticated;
grant  execute on function mark_conversation_read(text, uuid, timestamptz) to   service_role;

-- =====================================================================
-- update_conversation_status — pending/accepted/declined/blocked.
-- =====================================================================

-- REVIEW ONLY — do not apply without owner authorisation naming this file.
create or replace function update_conversation_status(
  p_conversation_id text,
  p_actor_user_id   uuid,
  p_status          text,
  p_now             timestamptz default now()
)
returns conversations
language plpgsql
security definer
set search_path = public
as $$
declare
  v_conv conversations%rowtype;
begin
  if p_status not in ('pending','accepted','declined','blocked') then
    raise exception 'status_invalid' using errcode = 'P0001';
  end if;

  select * into v_conv from conversations where id = p_conversation_id for update;
  if not found then
    raise exception 'conversation_not_found' using errcode = 'P0001';
  end if;
  if p_actor_user_id <> v_conv.owner_user_id
     and p_actor_user_id <> v_conv.visitor_user_id then
    raise exception 'conversation_not_participant' using errcode = 'P0002';
  end if;

  update conversations
     set status = p_status,
         updated_at = p_now
   where id = p_conversation_id
   returning * into v_conv;

  return v_conv;
end;
$$;

comment on function update_conversation_status is
  'Set conversation status. Participant check enforced; application '
  'layer owns authorisation.';

revoke execute on function update_conversation_status(text, uuid, text, timestamptz) from public;
revoke execute on function update_conversation_status(text, uuid, text, timestamptz) from anon;
revoke execute on function update_conversation_status(text, uuid, text, timestamptz) from authenticated;
grant  execute on function update_conversation_status(text, uuid, text, timestamptz) to   service_role;

-- =====================================================================
-- add_message_reaction — idempotent (message_id, emoji, user_id) PK
-- allows re-call without error; ON CONFLICT DO NOTHING keeps it that
-- way. Participant check uses the conversation of the message.
-- =====================================================================

-- REVIEW ONLY — do not apply without owner authorisation naming this file.
create or replace function add_message_reaction(
  p_message_id    text,
  p_actor_user_id uuid,
  p_emoji         text,
  p_now           timestamptz default now()
)
returns message_reactions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_msg messages%rowtype;
  v_conv conversations%rowtype;
  v_row message_reactions%rowtype;
begin
  if p_emoji is null or length(p_emoji) = 0 or length(p_emoji) > 32 then
    raise exception 'emoji_malformed' using errcode = 'P0001';
  end if;

  select * into v_msg from messages where id = p_message_id;
  if not found then
    raise exception 'message_not_found' using errcode = 'P0001';
  end if;
  if v_msg.deleted_at is not null then
    raise exception 'message_deleted' using errcode = 'P0001';
  end if;

  select * into v_conv from conversations where id = v_msg.conversation_id;
  if not found then
    raise exception 'conversation_not_found' using errcode = 'P0001';
  end if;
  if p_actor_user_id <> v_conv.owner_user_id
     and p_actor_user_id <> v_conv.visitor_user_id then
    raise exception 'conversation_not_participant' using errcode = 'P0002';
  end if;
  -- Blocked-conversation guard: consistent with 0042 send-as policy.
  -- Claude B Stage 1 finding #5, owner correction pass 2026-12-28.
  if v_conv.status = 'blocked' then
    raise exception 'conversation_blocked' using errcode = 'P0001';
  end if;

  insert into message_reactions (message_id, emoji, user_id, created_at)
    values (p_message_id, p_emoji, p_actor_user_id, p_now)
    on conflict (message_id, emoji, user_id) do update
      set created_at = message_reactions.created_at -- no-op touch to return the row
    returning * into v_row;

  return v_row;
end;
$$;

comment on function add_message_reaction is
  'Idempotent add of a (message, emoji, user) reaction. Participant '
  'check enforced.';

revoke execute on function add_message_reaction(text, uuid, text, timestamptz) from public;
revoke execute on function add_message_reaction(text, uuid, text, timestamptz) from anon;
revoke execute on function add_message_reaction(text, uuid, text, timestamptz) from authenticated;
grant  execute on function add_message_reaction(text, uuid, text, timestamptz) to   service_role;

-- =====================================================================
-- remove_message_reaction — delete-if-exists; returns affected count.
-- Enforces the same participant check as add_message_reaction
-- (Claude B Stage 1 finding #4, owner correction pass 2026-12-28).
-- The delete predicate already pins user_id so a caller can only
-- remove its own reaction, but the participant check is required as
-- defence-in-depth so that even a bug in the service-role caller
-- cannot invoke this across unrelated conversations.
-- =====================================================================

-- REVIEW ONLY — do not apply without owner authorisation naming this file.
create or replace function remove_message_reaction(
  p_message_id    text,
  p_actor_user_id uuid,
  p_emoji         text
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_msg messages%rowtype;
  v_conv conversations%rowtype;
  v_affected integer;
begin
  select * into v_msg from messages where id = p_message_id;
  if not found then
    raise exception 'message_not_found' using errcode = 'P0001';
  end if;

  select * into v_conv from conversations where id = v_msg.conversation_id;
  if not found then
    raise exception 'conversation_not_found' using errcode = 'P0001';
  end if;
  if p_actor_user_id <> v_conv.owner_user_id
     and p_actor_user_id <> v_conv.visitor_user_id then
    raise exception 'conversation_not_participant' using errcode = 'P0002';
  end if;

  delete from message_reactions
   where message_id = p_message_id
     and user_id = p_actor_user_id
     and emoji = p_emoji;
  get diagnostics v_affected = row_count;
  return v_affected;
end;
$$;

comment on function remove_message_reaction is
  'Delete-if-exists reaction. Participant check enforced. '
  'Returns 0 if not present, 1 if removed.';

revoke execute on function remove_message_reaction(text, uuid, text) from public;
revoke execute on function remove_message_reaction(text, uuid, text) from anon;
revoke execute on function remove_message_reaction(text, uuid, text) from authenticated;
grant  execute on function remove_message_reaction(text, uuid, text) to   service_role;

commit;

-- END OF 0043_chat_plane_rpcs.sql
