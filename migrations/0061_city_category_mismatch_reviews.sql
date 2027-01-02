-- ─────────────────────────────────────────────────────────────────────
-- Migration 0061 — NEX City category mismatch review queue (Option B)
--
-- STATUS: UNAPPLIED. Owner-gated per CLAUDE.md §8.d. Authored 2027-01-02.
-- Target project: yhjbhovxzjpfsdktqenb (NX canonical — see CLAUDE.md §8.a).
-- Apply-auth required: explicit owner instruction naming this file AND
-- project ref before any `psql -f` or `supabase db push`.
--
-- Scope (owner-sealed 2027-01-02):
--   Adds `city_category_mismatch_reviews` — an observational queue for
--   product publications whose sealed `department_id` / `category_id`
--   diverges from the merchant's approved `business_category`. The
--   review row is written AFTER the product persists; publication is
--   NEVER blocked. HQ uses the queue to review repeated or suspicious
--   cross-category listings. A product whose row stays `pending` is
--   NOT "HQ approved" — only an explicit `approved` row by HQ qualifies.
--
-- Depends on:
--   • 0052_city_environments.sql (`city_placements` exists)
--   • products table (authorised — referenced by `product_id`, but kept
--     as plain uuid without an FK so a later product hard-delete does
--     not break the audit trail; the table is intentionally forensic).
--
-- Rollback: 0061_city_category_mismatch_reviews_rollback.sql
--
-- Doctrine alignment:
--   • No badge, no rank, no derived "HQ approved" flag is ever computed
--     from `status = 'pending'`. The discovery surface may only treat
--     `status = 'approved'` or `status = 'flagged'` as HQ-reviewed.
--   • Snapshots (`merchant_business_category`, `product_department_id`,
--     `product_category_id`) preserve the sealed values at record time
--     so later edits to the product or placement cannot rewrite history.
--   • RLS (separate migration, not this one) will restrict reads to HQ
--     roles only; merchants see their own rows via a scoped view.
-- ─────────────────────────────────────────────────────────────────────

begin;

create table if not exists city_category_mismatch_reviews (
  id                         text primary key,
  business_id                uuid not null,
  product_id                 uuid not null,
  merchant_business_category text,
  product_department_id      text,
  product_category_id        text,
  level                      text not null,
  prior_count_for_business   integer not null default 0,
  created_at                 timestamptz not null default now(),
  status                     text not null default 'pending',
  reviewed_by                uuid,
  reviewed_at                timestamptz,
  reviewer_note              text,

  constraint city_category_mismatch_reviews_level_chk
    check (level in ('warn', 'review')),

  constraint city_category_mismatch_reviews_status_chk
    check (status in ('pending', 'approved', 'flagged')),

  constraint city_category_mismatch_reviews_review_fields_chk
    check (
      (status = 'pending' and reviewed_by is null and reviewed_at is null)
      or
      (status in ('approved', 'flagged') and reviewed_by is not null and reviewed_at is not null)
    )
);

-- Queue lookup — HQ reads pending first, newest at top.
create index if not exists city_category_mismatch_reviews_status_created_idx
  on city_category_mismatch_reviews (status, created_at desc);

-- Per-business aggregation — lets "this merchant has N mismatches"
-- queries stay O(log N) without scanning the whole table.
create index if not exists city_category_mismatch_reviews_business_idx
  on city_category_mismatch_reviews (business_id, created_at desc);

commit;
