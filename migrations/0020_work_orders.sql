-- NEX migration 0020 — Work Order 10-table schema.
--
-- STATUS: AUTHORED, NOT APPLIED. Do not run without explicit owner authorisation.
--
-- Scope: materialise the Work Order data model documented in
-- WORK-ORDER-SYSTEM.md §5. Ten tables, immutable snapshot and append-only
-- timeline invariants, plus the FK binding on messages.work_order_id.
--
-- Depends on: 0015 (hire_enquiries), 0001_init.sql (users, conversations,
-- messages), 0014 (messages.kind + deleted_at).
--
-- Governance: not applied by this file.

create extension if not exists pgcrypto;

-- =============================================================================
-- work_orders
-- =============================================================================

create table if not exists work_orders (
  id uuid primary key default gen_random_uuid(),
  -- Public-facing project code in the format 'NX-XXXX-XXXX'. The code is
  -- minted by activate_work_order() using an ambiguity-safe alphabet
  -- (no I/O/0/1) so the owner and customer can read it aloud or paste
  -- it between devices without confusion.
  project_code text unique not null check (project_code ~ '^NX-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$'),
  hire_enquiry_id uuid not null references hire_enquiries(id) on delete restrict,
  conversation_id text not null references conversations(id) on delete restrict,
  customer_user_id uuid not null references users(id) on delete restrict,
  creator_user_id uuid not null references users(id) on delete restrict,

  -- Immutable snapshot of agreed work.
  scope_description_snapshot text not null,
  deliverables_snapshot jsonb not null,
  price_minor_snapshot bigint not null,
  currency_snapshot text not null,
  milestones_snapshot jsonb,

  -- Mutable deadline (changes via amendments only; original preserved).
  deadline_at timestamptz not null,
  deadline_original timestamptz not null,

  -- Dual confirmation gate.
  creator_confirmed_at timestamptz not null,
  customer_confirmed_at timestamptz not null,

  status text not null default 'in_progress' check (status in (
    'in_progress',
    'overdue_awaiting_response',
    'submitted_for_review',
    'changes_requested',
    'completed_on_time',
    'completed_late',
    'cancelled_by_customer',
    'cancelled_by_creator',
    'cancelled_mutual',
    'failed_review'
  )),

  final_submission_id uuid,   -- FK added later this file

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  client_request_id text not null,
  unique (customer_user_id, creator_user_id, hire_enquiry_id),
  check (customer_user_id <> creator_user_id)
);

create index if not exists idx_work_orders_creator_status
  on work_orders (creator_user_id, status);
create index if not exists idx_work_orders_customer_status
  on work_orders (customer_user_id, status);
create index if not exists idx_work_orders_deadline_pending
  on work_orders (deadline_at)
  where status = 'in_progress';

-- =============================================================================
-- work_order_updates — creator-authored progress posts
-- =============================================================================

create table if not exists work_order_updates (
  id uuid primary key default gen_random_uuid(),
  work_order_id uuid not null references work_orders(id) on delete restrict,
  author_user_id uuid not null references users(id) on delete restrict,
  description text not null,
  is_final_submission_marker boolean not null default false,
  created_at timestamptz not null default now(),
  soft_deleted_at timestamptz,
  client_request_id text not null,
  unique (work_order_id, client_request_id)
);

create index if not exists idx_work_order_updates_wo_time
  on work_order_updates (work_order_id, created_at)
  where soft_deleted_at is null;

-- =============================================================================
-- work_order_evidence — references to Storage objects
-- =============================================================================

create table if not exists work_order_evidence (
  id uuid primary key default gen_random_uuid(),
  work_order_update_id uuid not null references work_order_updates(id) on delete restrict,
  storage_bucket text not null default 'work-order-evidence',
  storage_path text not null,
  file_name text not null,
  content_type text not null,
  size_bytes bigint not null check (size_bytes > 0),
  sha256 text,
  uploaded_at timestamptz not null default now(),
  soft_deleted_at timestamptz,
  unique (storage_bucket, storage_path)
);

create index if not exists idx_work_order_evidence_update
  on work_order_evidence (work_order_update_id)
  where soft_deleted_at is null;

-- =============================================================================
-- work_order_comments — structured customer remarks + creator replies per update
-- =============================================================================

create table if not exists work_order_comments (
  id uuid primary key default gen_random_uuid(),
  work_order_update_id uuid not null references work_order_updates(id) on delete restrict,
  parent_comment_id uuid references work_order_comments(id) on delete restrict,
  author_user_id uuid not null references users(id) on delete restrict,
  body text not null,
  created_at timestamptz not null default now(),
  soft_deleted_at timestamptz,
  client_request_id text not null,
  unique (work_order_update_id, author_user_id, client_request_id)
);

create index if not exists idx_work_order_comments_update
  on work_order_comments (work_order_update_id, created_at)
  where soft_deleted_at is null;

-- =============================================================================
-- work_order_submissions — final submission(s); customer review
-- =============================================================================

create table if not exists work_order_submissions (
  id uuid primary key default gen_random_uuid(),
  work_order_id uuid not null references work_orders(id) on delete restrict,
  submission_update_id uuid not null references work_order_updates(id) on delete restrict,
  description text not null,
  submitted_at timestamptz not null default now(),
  submission_type text not null check (submission_type in ('initial','resubmission')),

  -- On-time flag is computed INSIDE submit_final_work() against the then
  -- current work_orders.deadline_at. Immutable thereafter.
  server_on_time_flag boolean not null,

  customer_action text check (customer_action in ('accepted','changes_requested')),
  customer_action_at timestamptz,
  customer_feedback text,

  soft_deleted_at timestamptz
);

create index if not exists idx_work_order_submissions_wo
  on work_order_submissions (work_order_id, submitted_at desc);

-- Now add the forward FK on work_orders.final_submission_id.
alter table if exists work_orders
  drop constraint if exists work_orders_final_submission_id_fkey;
alter table if exists work_orders
  add constraint work_orders_final_submission_id_fkey
    foreign key (final_submission_id)
    references work_order_submissions(id)
    on delete restrict;

-- =============================================================================
-- work_order_amendments — scope/deadline change proposals
-- =============================================================================

create table if not exists work_order_amendments (
  id uuid primary key default gen_random_uuid(),
  work_order_id uuid not null references work_orders(id) on delete restrict,
  proposer_user_id uuid not null references users(id) on delete restrict,
  kind text not null check (kind in ('scope','deadline','both')),
  proposed_deadline timestamptz,
  proposed_scope_description text,
  proposed_deliverables jsonb,
  proposed_price_minor bigint,
  proposed_currency text,
  status text not null default 'pending' check (status in (
    'pending','accepted','rejected','withdrawn'
  )),
  responded_user_id uuid references users(id) on delete restrict,
  responded_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_work_order_amendments_wo_status
  on work_order_amendments (work_order_id, status);

-- =============================================================================
-- work_order_deadline_history — append-only deadline change log
-- =============================================================================

create table if not exists work_order_deadline_history (
  id uuid primary key default gen_random_uuid(),
  work_order_id uuid not null references work_orders(id) on delete restrict,
  from_deadline timestamptz not null,
  to_deadline timestamptz not null,
  amendment_id uuid not null references work_order_amendments(id) on delete restrict,
  changed_at timestamptz not null default now()
);

create index if not exists idx_work_order_deadline_history_wo
  on work_order_deadline_history (work_order_id, changed_at);

-- =============================================================================
-- work_order_timeline_events — durable append-only event log
-- =============================================================================

create table if not exists work_order_timeline_events (
  id uuid primary key default gen_random_uuid(),
  work_order_id uuid not null references work_orders(id) on delete restrict,
  event_type text not null check (event_type in (
    'work_order_created',
    'customer_confirmed_scope',
    'creator_confirmed_scope',
    'amendment_proposed',
    'amendment_accepted',
    'amendment_rejected',
    'amendment_withdrawn',
    'deadline_changed',
    'creator_posted_update',
    'evidence_uploaded',
    'comment_posted',
    'reply_posted',
    'deadline_passed',
    'final_work_submitted',
    'submission_accepted',
    'changes_requested',
    'submission_resubmitted',
    'work_order_completed',
    'cancelled',
    'failure_recorded',
    'appeal_outcome_recorded',
    'tip_intent_recorded'
  )),
  actor_user_id uuid references users(id) on delete restrict,
  related_update_id uuid references work_order_updates(id) on delete restrict,
  related_comment_id uuid references work_order_comments(id) on delete restrict,
  related_submission_id uuid references work_order_submissions(id) on delete restrict,
  related_amendment_id uuid references work_order_amendments(id) on delete restrict,
  related_evidence_id uuid references work_order_evidence(id) on delete restrict,
  payload jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_work_order_timeline_events_wo
  on work_order_timeline_events (work_order_id, created_at);

-- =============================================================================
-- work_order_outcomes — terminal state record
-- =============================================================================

create table if not exists work_order_outcomes (
  work_order_id uuid primary key references work_orders(id) on delete restrict,
  outcome text not null check (outcome in (
    'completed_on_time',
    'completed_late',
    'cancelled_by_customer',
    'cancelled_by_creator',
    'cancelled_mutual',
    'failed_to_complete_reason_unknown',
    'failed_customer_prevented',
    'failed_technical',
    'other_documented'
  )),
  outcome_notes text,
  reviewer_user_id uuid references users(id) on delete restrict,
  decided_at timestamptz not null default now()
);

-- =============================================================================
-- work_order_tips — intent-only; NEVER a 'paid' status
-- =============================================================================

create table if not exists work_order_tips (
  id uuid primary key default gen_random_uuid(),
  work_order_id uuid not null references work_orders(id) on delete restrict,
  customer_user_id uuid not null references users(id) on delete restrict,
  creator_user_id uuid not null references users(id) on delete restrict,
  intent text not null check (intent in (
    'customer_reported_tipped_externally',
    'customer_declined',
    'customer_selected_option_no_followup'
  )),
  amount_declared_minor bigint,
  amount_currency text,
  created_at timestamptz not null default now(),
  check (
    intent <> 'customer_reported_tipped_externally'
    or (amount_declared_minor is not null and amount_currency is not null)
  )
);

comment on table work_order_tips is
  'INTENT-ONLY record of tip-related customer actions. NEX does not process, '
  'verify, custody, or hold any Hire-related payment, including tips. A row '
  'in this table is a user-reported event, NOT a verified payment. There is '
  'no ''paid'' value in the intent check and there must never be one.';

-- =============================================================================
-- FK on messages.work_order_id now that work_orders exists
-- =============================================================================

alter table if exists messages
  drop constraint if exists messages_work_order_id_fkey;
alter table if exists messages
  add constraint messages_work_order_id_fkey
    foreign key (work_order_id)
    references work_orders(id)
    on delete restrict;

-- =============================================================================
-- Snapshot-immutability trigger on work_orders
-- =============================================================================

create or replace function work_orders_block_snapshot_updates()
returns trigger
language plpgsql
as $$
begin
  if (new.scope_description_snapshot is distinct from old.scope_description_snapshot)
     or (new.deliverables_snapshot is distinct from old.deliverables_snapshot)
     or (new.price_minor_snapshot is distinct from old.price_minor_snapshot)
     or (new.currency_snapshot is distinct from old.currency_snapshot)
     or (new.milestones_snapshot is distinct from old.milestones_snapshot)
     or (new.hire_enquiry_id is distinct from old.hire_enquiry_id)
     or (new.conversation_id is distinct from old.conversation_id)
     or (new.customer_user_id is distinct from old.customer_user_id)
     or (new.creator_user_id is distinct from old.creator_user_id)
     or (new.creator_confirmed_at is distinct from old.creator_confirmed_at)
     or (new.customer_confirmed_at is distinct from old.customer_confirmed_at)
     or (new.deadline_original is distinct from old.deadline_original)
     or (new.project_code is distinct from old.project_code)
     or (new.client_request_id is distinct from old.client_request_id)
  then
    raise exception 'work_order_snapshot_immutable' using errcode = 'P0001';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists work_orders_block_snapshot_updates_trg on work_orders;
create trigger work_orders_block_snapshot_updates_trg
before update on work_orders
for each row
execute function work_orders_block_snapshot_updates();
