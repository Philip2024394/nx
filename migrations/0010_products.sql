-- NEX migration 0010 — Products: enrich schema for full product-system port.
--
-- STATUS: AUTHORED, NOT APPLIED. Do not run without explicit owner authorisation.
--
-- Scope: extend the minimal `products` table declared in 0001_init.sql with the
-- fields required by the ported product system (department/category, JSONB
-- spec substrate, variant linkage, stock status, dispatch SLAs, tags, soft-
-- delete timestamps for the two-stage reversible-undo delete). Introduce a
-- new `product_variants` child table for typed variants.
--
-- FK target verification note (per Stage-1 owner decision Q1 — verify-before-
-- assume): this migration references `users(id)` as declared in 0001_init.sql.
-- The applied schema on Supabase project `yhjbhovxzjpfsdktqenb` does NOT yet
-- have a `users` table. Before applying 0010, the chain 0001 → 0010 must be
-- validated end-to-end, OR the FK target must be redirected to the confirmed
-- canonical NEX user table at application time. Do not alter this file to
-- assume a different target without explicit owner instruction.
--
-- Transition plan: per PRODUCTS-PERSISTENCE-DESIGN.md §2.2, the application
-- continues to persist via the interim JSON store (store.json) during Stage 2.
-- This migration is authored for review only so the end-state shape is
-- reviewable alongside the interim architecture. No code path writes to
-- `products` or `product_variants` yet.
--
-- Rollback: `0010_products_rollback.sql` is NOT bundled; a rollback must be
-- authored and reviewed separately before 0010 is ever applied to any live
-- database.

-- =============================================================================
-- Products — enrich the existing table
-- =============================================================================

alter table if exists products
  add column if not exists department_id text,
  add column if not exists category_id text,
  add column if not exists spec jsonb not null default '{}'::jsonb,
  add column if not exists stock_status text
    check (stock_status in ('in_stock','low_stock','made_to_order','sold_out')),
  add column if not exists dispatch_time text,
  add column if not exists sample_request_time text,
  add column if not exists tags text[] not null default '{}',
  add column if not exists soft_deleted_at timestamptz,
  add column if not exists purged_at timestamptz;

-- Index for seller-dashboard listing (shop + published + recency).
create index if not exists idx_products_shop_pub_updated
  on products (shop_user_id, published, updated_at desc);

-- Index for public department/category browse.
create index if not exists idx_products_dept_cat_pub
  on products (department_id, category_id, published)
  where soft_deleted_at is null;

-- Partial index for soft-deleted recovery (Undo window queries).
create index if not exists idx_products_soft_deleted
  on products (shop_user_id, soft_deleted_at)
  where soft_deleted_at is not null and purged_at is null;

-- =============================================================================
-- Product variants — new child table
-- =============================================================================
--
-- Typed variants per Stage-1 decision D6: ten attribute axes with per-variant
-- price + stock overrides. Variant-specific images are deferred.

create table if not exists product_variants (
  id text primary key,
  product_id text not null references products(id) on delete cascade,
  axis text not null check (axis in (
    'size','colour','material','package','duration',
    'style','finish','fit','pack_size','other'
  )),
  label text not null,
  value text not null,
  price_minor_override integer,
  stock_override integer,
  stock_status_override text
    check (stock_status_override in ('in_stock','low_stock','made_to_order','sold_out')),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_product_variants_product
  on product_variants (product_id, axis, sort_order);

-- =============================================================================
-- Spec substrate — comment-only documentation
-- =============================================================================
--
-- The `products.spec` jsonb column follows the seven reserved substrate keys
-- documented in Stage-1 decision D5:
--   __market, __delivery, __identity, __wholesale, __returns, __colors,
--   __cover_video
-- Admin-only substrates (__wholesale, competitor-research, landed-cost, x-rated
-- flags) MUST be scrubbed by the application layer before any public response.
-- No CHECK constraint is applied at the database level per decision D4
-- (TypeScript source is the authoritative taxonomy).
