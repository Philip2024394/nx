-- NEX migration 0017 — Chat transactional RPCs.
--
-- STATUS: AUTHORED, NOT APPLIED. Do not run without explicit owner authorisation.
--
-- Scope: replace the non-transactional JS-side findOrCreateConversation() +
-- addMessage() pair (src/lib/data/store.ts:1395-1462) with two Postgres
-- RPCs that provide real transaction boundaries. Required so that any
-- follow-up Chat write after a Hire opener (0016) or a Work Order opener
-- (0021) is itself transactional — otherwise a half-written conversation
-- state defeats the atomic opener write.
--
-- Scope is narrow: only the writes the current JSON store performs on
-- conversations + messages. Not a schema redesign.
--
-- Depends on: 0001_init.sql (users, conversations, messages),
-- 0014 (messages.kind + deleted_at columns).
--
-- Governance: not applied by this file.

-- =============================================================================
-- find_or_create_conversation
-- =============================================================================

create or replace function find_or_create_conversation(
  p_owner_user_id uuid,          -- creator / recipient
  p_visitor_user_id uuid,        -- customer / sender initiator
  p_first_message_preview text,
  p_now timestamptz default now()
)
returns conversations
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row conversations%rowtype;
  v_candidate text := 'cnv_' || encode(gen_random_bytes(12), 'hex');
begin
  if p_owner_user_id = p_visitor_user_id then
    raise exception 'self_conversation_forbidden' using errcode = 'P0001';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended(
      p_owner_user_id::text || ':' || p_visitor_user_id::text, 0
    )
  );

  insert into conversations (
    id, owner_user_id, visitor_user_id, status,
    first_message_preview, created_at, updated_at, last_message_at
  ) values (
    v_candidate,
    p_owner_user_id, p_visitor_user_id, 'pending',
    left(p_first_message_preview, 120), p_now, p_now, p_now
  )
  on conflict (owner_user_id, visitor_user_id) do update
    set last_message_at = p_now, updated_at = p_now
  returning * into v_row;

  return v_row;
end;
$$;

comment on function find_or_create_conversation is
  'Idempotent find-or-create for conversations, serialised with an advisory '
  'lock on the (owner, visitor) pair.';

-- =============================================================================
-- insert_message — atomic insert + conversation.last_message_at update
-- =============================================================================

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

-- =============================================================================
-- soft_delete_message
-- =============================================================================

create or replace function soft_delete_message(
  p_message_id text,
  p_actor_user_id uuid,
  p_now timestamptz default now()
)
returns messages
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row messages%rowtype;
begin
  select * into v_row from messages where id = p_message_id for update;
  if not found then
    raise exception 'message_not_found' using errcode = 'P0001';
  end if;
  if p_actor_user_id <> v_row.sender_user_id then
    raise exception 'only_sender_may_delete' using errcode = 'P0002';
  end if;
  if v_row.kind in ('hire_enquiry_opener','work_order_opener') then
    raise exception 'opener_message_not_deletable' using errcode = 'P0003';
  end if;

  update messages
     set deleted_at = p_now,
         deleted_by_user_id = p_actor_user_id
   where id = p_message_id
   returning * into v_row;

  return v_row;
end;
$$;

comment on function soft_delete_message is
  'Soft-delete an ordinary text message by its sender. Opener-kind messages '
  'that anchor a HireEnquiry or Work Order cannot be deleted; they remain '
  'as audit entries.';
