-- ─────────────────────────────────────────────────────────────────────
-- Migration 0061 rollback — drop NEX City category mismatch review queue.
--
-- STATUS: UNAPPLIED. Owner-gated per CLAUDE.md §8.d.
-- Target project: yhjbhovxzjpfsdktqenb.
--
-- Drops `city_category_mismatch_reviews` and its indices. Rows are
-- forensic — coordinate with HQ before running this. Pair with
-- 0061_city_category_mismatch_reviews.sql.
-- ─────────────────────────────────────────────────────────────────────

begin;

drop index if exists city_category_mismatch_reviews_business_idx;
drop index if exists city_category_mismatch_reviews_status_created_idx;

drop table if exists city_category_mismatch_reviews;

commit;
