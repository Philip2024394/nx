-- NEX migration 0026 — project_reviews table.
--
-- STATUS: AUTHORED, NOT APPLIED. Do not run without explicit owner authorisation.
--
-- Scope: the server-side home for verified customer reviews of a completed
-- (or in-flight, per owner's Stage A rule) Hire project. Each review is
-- pinned to a project_code via the work_orders FK. The demo in Stage A
-- stores an equivalent record in sessionStorage under `nex:demo:reviews`;
-- this table is its operational replacement.
--
-- Column contract (mirrors the server docstring in src/lib/demo/review-store.ts
-- so the demo and the operational store agree on shape):
--
--   • id            uuid primary key — stable identifier
--   • work_order_id uuid FK → work_orders(id) ON DELETE RESTRICT
--                   A work_order holding a review cannot be hard-deleted;
--                   audit history is preserved.
--   • UNIQUE(work_order_id) — one review per project. The Stage A spec
--     reads "A review has already been submitted for this project"; this
--     constraint is the database-level guarantee behind that copy.
--   • customer_user_id uuid FK → users(id) ON DELETE RESTRICT
--                   The authenticated submitter. Writes are only legal
--                   when the caller equals work_orders.customer_user_id
--                   (enforced by 0027's RPC, not this file).
--   • rating        smallint CHECK (1..5) — star rating
--   • body          text NOT NULL, non-empty after trim
--   • author_display_name text — denormalised display name at submit time
--                   so a later rename does not retroactively alter the
--                   review byline the creator originally received
--   • created_at    timestamptz NOT NULL default now()
--
-- This table does NOT carry the creator_user_id directly; the creator is
-- always derivable via JOIN work_orders. Denormalising creator_user_id
-- here would permit a future bug to desync the two.
--
-- Depends on: 0020 (work_orders), 0001_init.sql (users).
--
-- Governance: not applied by this file.

create extension if not exists pgcrypto;

create table if not exists project_reviews (
  id uuid primary key default gen_random_uuid(),
  work_order_id uuid not null references work_orders(id) on delete restrict,
  customer_user_id uuid not null references users(id) on delete restrict,
  rating smallint not null check (rating between 1 and 5),
  body text not null check (length(btrim(body)) > 0),
  author_display_name text,
  created_at timestamptz not null default now(),
  unique (work_order_id)
);

-- Lookup pattern: creator-profile reviews page lists every review for a
-- given creator by joining through work_orders. An index on work_order_id
-- is already implied by the UNIQUE, but a lookup index on customer_user_id
-- is useful for the "my submitted reviews" admin view.
create index if not exists idx_project_reviews_customer
  on project_reviews (customer_user_id, created_at desc);

comment on table project_reviews is
  'Verified customer review of a Hire project. One row per work_order (UNIQUE). '
  'All writes flow through submit_hire_project_review() in 0027; direct '
  'inserts are rejected by RLS in 0022. The creator being reviewed is '
  'derived via JOIN work_orders.creator_user_id — do not denormalise.';
