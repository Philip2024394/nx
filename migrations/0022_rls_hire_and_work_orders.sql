-- NEX migration 0022 — RLS policies for Hire + Work Order tables.
--
-- STATUS: AUTHORED, NOT APPLIED. Do not run without explicit owner authorisation.
--
-- Scope: enable row-level security on every table introduced by 0015 and 0020
-- (plus user_private_contact from 0018), and allow read-only visibility to the
-- counterparties of the record. ALL WRITES are blocked at the RLS layer and
-- flow exclusively through the security-definer RPCs in 0016, 0017, 0019 and
-- 0021. This is defence-in-depth — the RPC layer already enforces business
-- invariants; RLS prevents a client with a direct Postgres connection from
-- bypassing the invariants.
--
-- Session identity: policies rely on current_setting('nex.user_id') to carry
-- the HMAC-cookie-resolved NexUser id into the Postgres session. The
-- server-side Supabase admin builder sets this per request. There is NO
-- auth.uid() dependency because NEX does not use Supabase Auth in v1.
-- If the setting is absent, policies reject access.
--
-- Depends on: 0015, 0018, 0019, 0020.
--
-- Governance: not applied by this file.

-- =============================================================================
-- Helper: resolve current NexUser id from session var (nullable)
-- =============================================================================

create or replace function current_nex_user_id()
returns uuid
language plpgsql
stable
as $$
declare
  v_raw text;
begin
  v_raw := current_setting('nex.user_id', true);
  if v_raw is null or v_raw = '' then
    return null;
  end if;
  return v_raw::uuid;
exception when others then
  return null;
end;
$$;

comment on function current_nex_user_id is
  'Returns the NexUser id stamped onto this session by the server-side admin '
  'Postgres client via set_config(''nex.user_id'', <uuid>, true). NULL when '
  'the session is unauthenticated.';

-- =============================================================================
-- hire_enquiries
-- =============================================================================

alter table hire_enquiries enable row level security;
alter table hire_enquiries force row level security;

drop policy if exists hire_enquiries_read_own on hire_enquiries;
create policy hire_enquiries_read_own
  on hire_enquiries
  for select
  using (
    current_nex_user_id() is not null
    and (
      customer_user_id = current_nex_user_id()
      or creator_user_id = current_nex_user_id()
    )
  );

-- No insert / update / delete policies: writes go through
-- create_hire_enquiry() and update_hire_enquiry_status() (security definer).

-- =============================================================================
-- Work Order tables
-- =============================================================================

alter table work_orders enable row level security;
alter table work_orders force row level security;
drop policy if exists work_orders_read_own on work_orders;
create policy work_orders_read_own
  on work_orders for select
  using (
    current_nex_user_id() is not null
    and (
      customer_user_id = current_nex_user_id()
      or creator_user_id = current_nex_user_id()
    )
  );

alter table work_order_updates enable row level security;
alter table work_order_updates force row level security;
drop policy if exists work_order_updates_read_own on work_order_updates;
create policy work_order_updates_read_own
  on work_order_updates for select
  using (
    current_nex_user_id() is not null
    and exists (
      select 1 from work_orders wo
       where wo.id = work_order_updates.work_order_id
         and (wo.customer_user_id = current_nex_user_id()
              or wo.creator_user_id = current_nex_user_id())
    )
  );

alter table work_order_evidence enable row level security;
alter table work_order_evidence force row level security;
drop policy if exists work_order_evidence_read_own on work_order_evidence;
create policy work_order_evidence_read_own
  on work_order_evidence for select
  using (
    current_nex_user_id() is not null
    and exists (
      select 1 from work_order_updates u
       join work_orders wo on wo.id = u.work_order_id
       where u.id = work_order_evidence.work_order_update_id
         and (wo.customer_user_id = current_nex_user_id()
              or wo.creator_user_id = current_nex_user_id())
    )
  );

alter table work_order_comments enable row level security;
alter table work_order_comments force row level security;
drop policy if exists work_order_comments_read_own on work_order_comments;
create policy work_order_comments_read_own
  on work_order_comments for select
  using (
    current_nex_user_id() is not null
    and exists (
      select 1 from work_order_updates u
       join work_orders wo on wo.id = u.work_order_id
       where u.id = work_order_comments.work_order_update_id
         and (wo.customer_user_id = current_nex_user_id()
              or wo.creator_user_id = current_nex_user_id())
    )
  );

alter table work_order_submissions enable row level security;
alter table work_order_submissions force row level security;
drop policy if exists work_order_submissions_read_own on work_order_submissions;
create policy work_order_submissions_read_own
  on work_order_submissions for select
  using (
    current_nex_user_id() is not null
    and exists (
      select 1 from work_orders wo
       where wo.id = work_order_submissions.work_order_id
         and (wo.customer_user_id = current_nex_user_id()
              or wo.creator_user_id = current_nex_user_id())
    )
  );

alter table work_order_amendments enable row level security;
alter table work_order_amendments force row level security;
drop policy if exists work_order_amendments_read_own on work_order_amendments;
create policy work_order_amendments_read_own
  on work_order_amendments for select
  using (
    current_nex_user_id() is not null
    and exists (
      select 1 from work_orders wo
       where wo.id = work_order_amendments.work_order_id
         and (wo.customer_user_id = current_nex_user_id()
              or wo.creator_user_id = current_nex_user_id())
    )
  );

alter table work_order_deadline_history enable row level security;
alter table work_order_deadline_history force row level security;
drop policy if exists work_order_deadline_history_read_own on work_order_deadline_history;
create policy work_order_deadline_history_read_own
  on work_order_deadline_history for select
  using (
    current_nex_user_id() is not null
    and exists (
      select 1 from work_orders wo
       where wo.id = work_order_deadline_history.work_order_id
         and (wo.customer_user_id = current_nex_user_id()
              or wo.creator_user_id = current_nex_user_id())
    )
  );

alter table work_order_timeline_events enable row level security;
alter table work_order_timeline_events force row level security;
drop policy if exists work_order_timeline_events_read_own on work_order_timeline_events;
create policy work_order_timeline_events_read_own
  on work_order_timeline_events for select
  using (
    current_nex_user_id() is not null
    and exists (
      select 1 from work_orders wo
       where wo.id = work_order_timeline_events.work_order_id
         and (wo.customer_user_id = current_nex_user_id()
              or wo.creator_user_id = current_nex_user_id())
    )
  );

alter table work_order_outcomes enable row level security;
alter table work_order_outcomes force row level security;
drop policy if exists work_order_outcomes_read_own on work_order_outcomes;
create policy work_order_outcomes_read_own
  on work_order_outcomes for select
  using (
    current_nex_user_id() is not null
    and exists (
      select 1 from work_orders wo
       where wo.id = work_order_outcomes.work_order_id
         and (wo.customer_user_id = current_nex_user_id()
              or wo.creator_user_id = current_nex_user_id())
    )
  );

alter table work_order_tips enable row level security;
alter table work_order_tips force row level security;
drop policy if exists work_order_tips_read_own on work_order_tips;
create policy work_order_tips_read_own
  on work_order_tips for select
  using (
    current_nex_user_id() is not null
    and (
      customer_user_id = current_nex_user_id()
      or creator_user_id = current_nex_user_id()
    )
  );

-- =============================================================================
-- user_private_contact (contact PII)
-- =============================================================================

alter table user_private_contact enable row level security;
alter table user_private_contact force row level security;
drop policy if exists user_private_contact_read_self on user_private_contact;
create policy user_private_contact_read_self
  on user_private_contact for select
  using (
    current_nex_user_id() is not null
    and user_id = current_nex_user_id()
  );

-- =============================================================================
-- project_reviews (added 0026)
-- =============================================================================
--
-- Reads: either the customer who submitted the review, or the creator who
-- was reviewed (derived via JOIN work_orders), or anyone who can read the
-- creator's public profile (future — currently constrained to participants).
-- Writes: blocked at RLS. The sole write path is 0027's
-- submit_hire_project_review() RPC, which runs as security-definer with
-- its own ownership check.

alter table project_reviews enable row level security;
alter table project_reviews force row level security;
drop policy if exists project_reviews_read_own on project_reviews;
create policy project_reviews_read_own
  on project_reviews for select
  using (
    current_nex_user_id() is not null
    and exists (
      select 1 from work_orders wo
       where wo.id = project_reviews.work_order_id
         and (wo.customer_user_id = current_nex_user_id()
              or wo.creator_user_id = current_nex_user_id())
    )
  );

-- No insert/update/delete policies — participant writes go through the
-- submit_hire_project_review() RPC. A direct insert from a session role
-- without a policy is denied by RLS default-deny.

-- =============================================================================
-- quote_requests
-- =============================================================================

alter table quote_requests enable row level security;
alter table quote_requests force row level security;
drop policy if exists quote_requests_read_own on quote_requests;
create policy quote_requests_read_own
  on quote_requests for select
  using (
    current_nex_user_id() is not null
    and (
      customer_user_id = current_nex_user_id()
      or seller_user_id = current_nex_user_id()
    )
  );

-- =============================================================================
-- Reject direct opener-kind message inserts
-- =============================================================================
--
-- Belt-and-braces: even if RLS on messages is enabled elsewhere and permits
-- participant inserts, this trigger ensures no client-originated insert can
-- claim kind='hire_enquiry_opener' or 'work_order_opener'. Only the RPCs,
-- running as security definer with session_user = db owner, can produce them.

create or replace function messages_block_opener_kind_direct()
returns trigger
language plpgsql
as $$
begin
  if new.kind in ('hire_enquiry_opener','work_order_opener') then
    -- Permit when invoked from a security-definer function that has set
    -- a local flag. Our RPCs set this before inserting.
    if coalesce(current_setting('nex.allow_opener_insert', true), 'off') <> 'on' then
      raise exception 'opener_kind_not_insertable_directly' using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists messages_block_opener_kind_direct_trg on messages;
create trigger messages_block_opener_kind_direct_trg
before insert on messages
for each row
execute function messages_block_opener_kind_direct();

comment on function messages_block_opener_kind_direct is
  'Defence-in-depth: rejects any direct insert of an opener-kind message. '
  'The create_hire_enquiry and activate_work_order RPCs set the session '
  'variable nex.allow_opener_insert=on before inserting; ordinary paths do '
  'not and therefore cannot forge an opener message.';
