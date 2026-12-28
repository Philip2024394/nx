-- NEX migration 0014 — product_kind, variant turnaround/description,
--                       message discriminator + reactions normalisation.
--
-- STATUS: AUTHORED, NOT APPLIED. Do not run without explicit owner authorisation.
--
-- Scope:
--   * products: add `product_kind` discriminator ('good'|'creator_service'),
--     default 'good' so existing rows retain their meaning.
--   * products: clarify soft-delete naming — the TypeScript surface uses
--     `softDeletedAt` / `purgedAt`; 0010 already added `soft_deleted_at` and
--     `purged_at` columns. No rename here.
--   * product_variants: add `description` (per-variant blurb for service
--     packages) and `turnaround` (indicative time-to-delivery label).
--   * product_variants: add `deleted_at timestamptz` for independent variant
--     soft-delete.
--   * messages: add `kind` discriminator covering 'text' (existing default),
--     'hire_enquiry_opener', 'work_order_opener'. Direct inserts of the latter
--     two kinds are forbidden by RLS; only security-definer RPCs may emit them.
--   * messages: add `hire_enquiry_id`, `work_order_id`, `reply_to_message_id`,
--     `deleted_at`, `deleted_by_user_id`. All on delete restrict for the
--     cross-aggregate FKs so an opener cannot be deleted while the parent
--     Hire/Work Order references it.
--   * message_reactions: new normalised child table replacing the TypeScript
--     `Message.reactions: Record<emoji, userId[]>` field, which does not
--     translate cleanly to JSONB under concurrency (see
--     SUPABASE-MIGRATION-READINESS §2.4).
--
-- Depends on: 0001_init.sql (users, products, messages), 0010_products.sql
-- (soft_deleted_at), 0013_live_feed.sql (precedent for discriminator columns).
--
-- Governance: no production apply by this file. Owner reviews + applies to
-- `yhjbhovxzjpfsdktqenb` (canonical NX Supabase per CLAUDE.md § 8.a,
-- sealed 2026-12-26) manually. The ref `ijvqdvsvwtwxzcqmoqit` is
-- nexapp's production project and is BLOCKED for NX.
--
-- Rollback: `0014_rollback.sql` is NOT bundled. A rollback must be authored
-- against the then-current state before any apply.

-- =============================================================================
-- Products — productKind discriminator + spec jsonb (if not already present)
-- =============================================================================

alter table if exists products
  add column if not exists product_kind text not null default 'good'
    check (product_kind in ('good','creator_service'));

create index if not exists idx_products_kind
  on products (product_kind, published)
  where soft_deleted_at is null;

-- =============================================================================
-- Product variants — service-package metadata
-- =============================================================================

alter table if exists product_variants
  add column if not exists description text,
  add column if not exists turnaround text,
  add column if not exists deleted_at timestamptz;

create index if not exists idx_product_variants_active
  on product_variants (product_id)
  where deleted_at is null;

-- =============================================================================
-- Messages — kind discriminator + cross-aggregate FK references
-- =============================================================================

alter table if exists messages
  add column if not exists kind text not null default 'text'
    check (kind in ('text','hire_enquiry_opener','work_order_opener')),
  add column if not exists hire_enquiry_id uuid,
  add column if not exists work_order_id uuid,
  add column if not exists reply_to_message_id text
    references messages(id) on delete set null,
  add column if not exists deleted_at timestamptz,
  add column if not exists deleted_by_user_id uuid references users(id) on delete set null;

-- The FK on `hire_enquiry_id` is added in 0015 (after hire_enquiries exists).
-- The FK on `work_order_id` is added in 0020 (after work_orders exists).

create index if not exists idx_messages_hire_enquiry
  on messages (hire_enquiry_id)
  where hire_enquiry_id is not null;

create index if not exists idx_messages_work_order
  on messages (work_order_id)
  where work_order_id is not null;

create index if not exists idx_messages_not_deleted
  on messages (conversation_id, created_at)
  where deleted_at is null;

-- =============================================================================
-- Message reactions — normalised from Record<emoji, userId[]>
-- =============================================================================

create table if not exists message_reactions (
  message_id text not null references messages(id) on delete cascade,
  emoji text not null,
  user_id uuid not null references users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (message_id, emoji, user_id)
);

create index if not exists idx_message_reactions_message
  on message_reactions (message_id);

-- =============================================================================
-- Comments
-- =============================================================================

-- The `kind` check constraint on messages controls which rows an ordinary
-- user-facing message write (POST /api/messages → insert_message()) may
-- produce. RLS in 0022 enforces that direct inserts from a non-service-role
-- client always carry kind='text'. The opener kinds are only emittable from
-- the security-definer RPCs create_hire_enquiry() and activate_work_order().
