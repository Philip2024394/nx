-- =====================================================================
-- Migration 0042 — HQ send-as RPC (atomic op + message + completed audit)
-- =====================================================================
-- Status: REVIEW ONLY. NOT APPLIED to any Supabase project.
--
-- Target project: yhjbhovxzjpfsdktqenb (canonical NX Supabase).
-- Depends on: 0001 (users, conversations, messages), 0008
--             (hq_audit_events), 0014 (messages.kind + reply),
--             0040 (users.managed_by_hq, account_owner), 0041
--             (hq_operations).
--
-- Purpose
--   hq_send_as_managed() — the ONLY path by which an HQ operator may
--   produce a message that appears to come from a managed account.
--   Preserves insert_message() semantics while adding:
--     • idempotent ledger-anchored replay semantics,
--     • durable completion audit atomic with the message insert,
--     • managed-target enforcement (managed_by_hq=true, account_owner='hq'),
--     • a defence-in-depth role-claim check for direct DB access.
--
-- SECURITY DEFINER caller-role note (owner-sealed 2026-12-28)
--   Inside a SECURITY DEFINER function, `current_user` becomes the
--   function owner — it CANNOT be used to identify the invoking role.
--   The authoritative barrier is the EXPLICIT grant/revoke set below:
--     REVOKE EXECUTE … FROM PUBLIC, anon, authenticated;
--     GRANT  EXECUTE … TO   service_role;
--   A supplementary check against the JWT role claim that PostgREST
--   sets in request.jwt.claims is included as defence in depth. Both
--   are required.
--
--   The parameter p_actor_nex_id is AUDIT information, NOT
--   authorisation. The NX server MUST perform requireHqPermission +
--   elevation + managed-target validation BEFORE invoking this RPC.
--
-- Not applied by this file. Prepared for owner-authorised apply only.
-- =====================================================================

begin;

-- REVIEW ONLY — do not apply without owner authorisation naming this file.
create or replace function hq_send_as_managed(
  p_operation_id         text,
  p_actor_nex_id         text,
  p_actor_role           text,
  p_elevation_id         uuid,
  p_conversation_id      text,
  p_sender_user_id       uuid,
  p_body                 text,
  p_reply_to_message_id  text,
  p_payload_fingerprint  text,
  p_ip_hash              text,
  p_ua_hash              text,
  p_now                  timestamptz default now()
)
returns hq_operations
language plpgsql
security definer
set search_path = public
as $$
declare
  v_op       hq_operations%rowtype;
  v_existing hq_operations%rowtype;
  v_conv     conversations%rowtype;
  v_user     users%rowtype;
  v_msg      messages%rowtype;
  v_audit_id uuid := gen_random_uuid();
  v_msg_id   text := 'msg_' || encode(gen_random_bytes(12), 'hex');
  v_claim_role text;
begin
  -- -----------------------------------------------------------------
  -- Defence-in-depth role-claim check. Authoritative control is the
  -- explicit EXECUTE grant below; this is belt-and-braces for callers
  -- that reach the function via unexpected paths.
  -- -----------------------------------------------------------------
  begin
    v_claim_role := (current_setting('request.jwt.claims', true)::jsonb ->> 'role');
  exception when others then
    v_claim_role := null;
  end;
  if v_claim_role is not null and v_claim_role is distinct from 'service_role' then
    raise exception 'not_service_role: jwt.role=%', v_claim_role using errcode = 'P0001';
  end if;

  -- -----------------------------------------------------------------
  -- Shape checks on arguments. These are cheap belts beyond the
  -- column-level CHECK constraints — they produce clear errors.
  -- -----------------------------------------------------------------
  if p_operation_id is null or length(p_operation_id) < 8 then
    raise exception 'operation_id_malformed' using errcode = 'P0001';
  end if;
  if p_payload_fingerprint is null or length(p_payload_fingerprint) <> 64 then
    raise exception 'payload_fingerprint_malformed' using errcode = 'P0001';
  end if;
  if p_actor_role not in ('super_admin','admin','support') then
    raise exception 'actor_role_malformed' using errcode = 'P0001';
  end if;
  if p_body is null or length(p_body) = 0 then
    raise exception 'body_empty' using errcode = 'P0001';
  end if;
  if length(p_body) > 4000 then
    raise exception 'body_too_long' using errcode = 'P0001';
  end if;

  -- -----------------------------------------------------------------
  -- Idempotency branch. If an operation_id already exists we do not
  -- insert a second row — we return the prior terminal state, or
  -- raise with a clear error.
  --
  -- A committed 'pending' row implies a prior partial write that
  -- crashed with its transaction mid-flight. Under the atomic model
  -- that shouldn't happen; if it does, surface it loudly.
  -- -----------------------------------------------------------------
  select * into v_existing from hq_operations
    where operation_id = p_operation_id for update;
  if found then
    if v_existing.payload_fingerprint is distinct from p_payload_fingerprint then
      raise exception 'operation_payload_mismatch: operation_id=%', p_operation_id
        using errcode = 'P0001';
    end if;
    if v_existing.state = 'succeeded' then
      return v_existing;
    elsif v_existing.state = 'failed' then
      raise exception 'operation_failed_retry_with_new_id: operation_id=%', p_operation_id
        using errcode = 'P0001';
    else
      -- state = 'pending' and committed → design violation
      raise exception 'operation_in_flight: operation_id=%', p_operation_id
        using errcode = 'P0001';
    end if;
  end if;

  -- -----------------------------------------------------------------
  -- Target enforcement — represented sender MUST be an HQ-managed
  -- NexUser. Row lock so suspend/restore cannot race us.
  -- -----------------------------------------------------------------
  select * into v_user from users where id = p_sender_user_id for update;
  if not found then
    raise exception 'sender_not_found' using errcode = 'P0001';
  end if;
  if v_user.managed_by_hq is not true or v_user.account_owner is distinct from 'hq' then
    raise exception 'sender_not_hq_managed' using errcode = 'P0001';
  end if;
  if v_user.hq_suspended_at is not null then
    raise exception 'sender_suspended' using errcode = 'P0001';
  end if;

  -- -----------------------------------------------------------------
  -- Conversation lock + participant + status check. Mirrors the
  -- existing insert_message() semantics (0017).
  -- -----------------------------------------------------------------
  select * into v_conv from conversations where id = p_conversation_id for update;
  if not found then
    raise exception 'conversation_not_found' using errcode = 'P0001';
  end if;
  if v_conv.status = 'blocked' then
    raise exception 'conversation_blocked' using errcode = 'P0001';
  end if;
  if p_sender_user_id <> v_conv.owner_user_id
     and p_sender_user_id <> v_conv.visitor_user_id then
    raise exception 'conversation_not_participant' using errcode = 'P0002';
  end if;

  -- -----------------------------------------------------------------
  -- Step 1 — insert pending ledger row.
  -- -----------------------------------------------------------------
  insert into hq_operations (
    operation_id, actor_nex_id, actor_role_at_time, elevation_id,
    account_user_id, conversation_id, payload_fingerprint, state,
    started_at, ip_hash, ua_hash
  ) values (
    p_operation_id, p_actor_nex_id, p_actor_role, p_elevation_id,
    p_sender_user_id, p_conversation_id, p_payload_fingerprint, 'pending',
    p_now, p_ip_hash, p_ua_hash
  ) returning * into v_op;

  -- -----------------------------------------------------------------
  -- Step 2 — insert the message. Mirrors insert_message() in 0017
  -- but stamps the HQ-managed sender identity. kind='text' hard-coded.
  -- Opener kinds are not reachable through this RPC.
  -- -----------------------------------------------------------------
  insert into messages (
    id, conversation_id, sender_user_id, body,
    kind, reply_to_message_id, created_at
  ) values (
    v_msg_id, p_conversation_id, p_sender_user_id, p_body,
    'text', p_reply_to_message_id, p_now
  ) returning * into v_msg;

  update conversations
     set last_message_at = p_now,
         updated_at = p_now
   where id = p_conversation_id;

  -- -----------------------------------------------------------------
  -- Step 3 — completion audit event, atomic with the message insert.
  -- The action name matches src/lib/hq/audit/events.ts allowlist.
  -- -----------------------------------------------------------------
  insert into hq_audit_events (
    id, at, actor_nex_id, actor_role_at_time, action,
    target_table, target_id, before_hash, after_hash,
    ip_hash, ua_hash, elevation_id, details
  ) values (
    v_audit_id, p_now, p_actor_nex_id, p_actor_role,
    'message.send_as_completed_by_hq',
    'messages', v_msg.id, null, null,
    p_ip_hash, p_ua_hash, p_elevation_id,
    jsonb_build_object(
      'operation_id', p_operation_id,
      'account_user_id', p_sender_user_id::text,
      'conversation_id', p_conversation_id,
      'body_length', length(p_body),
      'payload_fingerprint', p_payload_fingerprint
    )
  );

  -- -----------------------------------------------------------------
  -- Step 4 — mark ledger row succeeded. All four writes commit
  -- together or none does.
  -- -----------------------------------------------------------------
  update hq_operations
     set state = 'succeeded',
         completed_at = p_now,
         message_id = v_msg.id,
         last_event_id = v_audit_id
   where operation_id = p_operation_id
   returning * into v_op;

  return v_op;
end;
$$;

comment on function hq_send_as_managed is
  'HQ-authorised send-as for a managed account. Atomic: hq_operations '
  '(pending→succeeded), messages insert, conversations bump, and a '
  'send_as_completed_by_hq audit row commit in one transaction. '
  'Idempotent by (operation_id, payload_fingerprint).';

-- REVIEW ONLY — do not apply without owner authorisation naming this file.
-- Authoritative access boundary. Default EXECUTE on a Postgres
-- function is granted to PUBLIC. Revoke that and grant only to
-- service_role — the role PostgREST uses when authenticated with the
-- Supabase service key. anon and authenticated roles cannot reach
-- this function via PostgREST.
revoke execute on function hq_send_as_managed(
  text, text, text, uuid, text, uuid, text, text, text, text, text, timestamptz
) from public;
revoke execute on function hq_send_as_managed(
  text, text, text, uuid, text, uuid, text, text, text, text, text, timestamptz
) from anon;
revoke execute on function hq_send_as_managed(
  text, text, text, uuid, text, uuid, text, text, text, text, text, timestamptz
) from authenticated;
grant execute on function hq_send_as_managed(
  text, text, text, uuid, text, uuid, text, text, text, text, text, timestamptz
) to service_role;

commit;

-- =====================================================================
-- Post-apply verification (operator responsibility):
--
--   1. SELECT proname, pg_get_functiondef(oid) FROM pg_proc
--      WHERE proname = 'hq_send_as_managed';
--   2. SELECT has_function_privilege('anon', 'hq_send_as_managed(...)',
--                                     'EXECUTE');        -- expect false
--      SELECT has_function_privilege('authenticated', '...', 'EXECUTE');
--                                                        -- expect false
--      SELECT has_function_privilege('service_role',  '...', 'EXECUTE');
--                                                        -- expect true
--   3. Scratch-project invocation matrix (see operator runbook):
--      a. anon JWT      → 42501 permission denied
--      b. auth JWT      → 42501 permission denied
--      c. service_role, wrong-role claim → not_service_role
--      d. service_role, correct claim → succeeds end-to-end
-- =====================================================================

-- END OF 0042_hq_send_as_managed.sql
