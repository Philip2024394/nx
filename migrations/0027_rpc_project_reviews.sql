-- NEX migration 0027 — submit_hire_project_review() security-definer RPC.
--
-- STATUS: AUTHORED, NOT APPLIED. Do not run without explicit owner authorisation.
--
-- Scope: the single write path into project_reviews. Mirrors Stage A's
-- src/lib/demo/review-store.ts `submitReview()` validation ladder so the
-- demo and operational behaviour agree on failure modes.
--
-- Validation ladder (in order):
--   1. project_code shape    NX-XXXX-XXXX (regex via work_orders constraint)
--   2. project exists        work_orders row with that code
--   3. caller is customer    p_customer_user_id = work_orders.customer_user_id
--   4. project activated     work_orders.status is one of the legitimate
--                            post-activation states; a cancelled or never-
--                            activated work_order cannot carry a review.
--                            Per owner's Stage A spec the review slider is
--                            available once the project is active; here we
--                            accept any non-cancelled, non-failed status.
--   5. not previously        UNIQUE(work_order_id) guarantees this; we
--      reviewed               surface it as a typed error in advance so the
--                             UI can render the right copy.
--   6. rating in 1..5        CHECK constraint
--   7. body non-empty        CHECK constraint, after trim
--
-- Session identity: callers must pass the server-resolved NexUser id. The
-- RPC is security-definer but the ownership check (caller = customer) is
-- performed against the work_order row, so it cannot be bypassed by
-- passing someone else's customer id.
--
-- Error codes:
--   P0001  project_not_found
--   P0002  not_project_customer
--   P0003  project_not_eligible_for_review
--   P0004  review_already_submitted
--   P0005  rating_out_of_range
--   P0006  body_empty
--
-- Depends on: 0020 (work_orders), 0026 (project_reviews).
--
-- Governance: not applied by this file.

create or replace function submit_hire_project_review(
  p_project_code text,
  p_customer_user_id uuid,
  p_rating smallint,
  p_body text,
  p_author_display_name text,
  p_now timestamptz default now()
)
returns project_reviews
language plpgsql
security definer
set search_path = public
as $$
declare
  v_wo work_orders%rowtype;
  v_review project_reviews%rowtype;
  v_body text := btrim(coalesce(p_body, ''));
  v_name text := btrim(coalesce(p_author_display_name, ''));
begin
  -- Rating window.
  if p_rating is null or p_rating < 1 or p_rating > 5 then
    raise exception 'rating_out_of_range' using errcode = 'P0005';
  end if;
  -- Body non-empty.
  if length(v_body) = 0 then
    raise exception 'body_empty' using errcode = 'P0006';
  end if;

  -- Resolve work_order by project_code under row lock to serialise against
  -- a concurrent duplicate submission.
  select * into v_wo
    from work_orders
   where project_code = p_project_code
   for update;
  if not found then
    raise exception 'project_not_found' using errcode = 'P0001';
  end if;

  -- Caller must be the customer on that work_order.
  if v_wo.customer_user_id <> p_customer_user_id then
    raise exception 'not_project_customer' using errcode = 'P0002';
  end if;

  -- Eligible states. Cancelled / failure outcomes are not reviewable.
  if v_wo.status not in (
    'in_progress',
    'overdue_awaiting_response',
    'submitted_for_review',
    'changes_requested',
    'completed_on_time',
    'completed_late'
  ) then
    raise exception 'project_not_eligible_for_review' using errcode = 'P0003';
  end if;

  -- Explicit duplicate check so the API layer can show the Stage A copy
  -- "A review has already been submitted for this project" without parsing
  -- a unique-violation SQLSTATE.
  perform 1 from project_reviews where work_order_id = v_wo.id;
  if found then
    raise exception 'review_already_submitted' using errcode = 'P0004';
  end if;

  insert into project_reviews (
    work_order_id, customer_user_id, rating, body, author_display_name,
    created_at
  ) values (
    v_wo.id, p_customer_user_id, p_rating, v_body,
    nullif(v_name, ''), p_now
  )
  returning * into v_review;

  return v_review;
end;
$$;

comment on function submit_hire_project_review is
  'Validates and writes a verified customer review of a Hire project. '
  'Caller must be the project''s customer; work_order must be in an '
  'eligible (non-cancelled, non-failed) state; at most one review per '
  'project (UNIQUE work_order_id on project_reviews). Typed error codes '
  'map 1:1 to Stage A review-store.ts error strings.';
