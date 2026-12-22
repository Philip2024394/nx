-- NEX migration 0011 — Products: SECURITY DEFINER create-cap gate.
--
-- STATUS: AUTHORED, NOT APPLIED. Do not run without explicit owner authorisation.
--
-- Scope: install a TOCTOU-safe PL/pgSQL function that enforces the free-plan
-- 5-product cap at the database boundary, as the final backstop behind the
-- application-level entitlement check. Uses pg_advisory_xact_lock to serialise
-- concurrent create attempts by the same owner, preventing races where two
-- simultaneous POSTs each see count=4 and both succeed.
--
-- Depends on: 0001_init.sql (users + products), 0010_products.sql (spec/tags/
-- soft_deleted_at). Apply AFTER both.
--
-- Transition plan: per PRODUCTS-PERSISTENCE-DESIGN.md §2.3, the cap is
-- enforced at the application layer (entitlement-resolver) during the interim
-- JSON phase. This function becomes authoritative only when the application
-- migrates from the JSON store to Supabase persistence. No code path invokes
-- `nex_create_product()` yet.
--
-- Rollback: `drop function if exists nex_create_product(...);` — document in
-- a separate 0011_rollback.sql before applying 0011.

-- =============================================================================
-- Create-cap gate
-- =============================================================================

create or replace function nex_create_product(
  p_id text,
  p_shop_user_id uuid,
  p_name text,
  p_description text,
  p_price_minor integer,
  p_currency text,
  p_images text[],
  p_published boolean,
  p_department_id text,
  p_category_id text,
  p_spec jsonb,
  p_stock_status text,
  p_dispatch_time text,
  p_sample_request_time text,
  p_tags text[],
  p_free_cap integer
) returns products
language plpgsql
security definer
set search_path = public
as $$
declare
  v_lock_key bigint;
  v_existing_count integer;
  v_row products%rowtype;
begin
  -- Per-owner advisory lock. hashtextextended → bigint keeps the key stable
  -- and collision-resistant across arbitrary uuid inputs. Transaction-scoped
  -- so it auto-releases on commit/rollback.
  v_lock_key := hashtextextended(p_shop_user_id::text, 0);
  perform pg_advisory_xact_lock(v_lock_key);

  -- Count non-deleted products for this owner. soft_deleted_at IS NOT NULL
  -- rows are excluded — an undone delete restores quota immediately.
  select count(*) into v_existing_count
    from products
    where shop_user_id = p_shop_user_id
      and soft_deleted_at is null;

  if v_existing_count >= p_free_cap then
    raise exception 'nex_create_product: free-plan cap of % products reached', p_free_cap
      using errcode = 'P0001',
            hint   = 'Upgrade required or delete an existing product.';
  end if;

  insert into products (
    id, shop_user_id, name, description, price_minor, currency, images,
    published, department_id, category_id, spec, stock_status,
    dispatch_time, sample_request_time, tags,
    created_at, updated_at
  ) values (
    p_id, p_shop_user_id, p_name, p_description, p_price_minor, p_currency,
    coalesce(p_images, '{}'), coalesce(p_published, false),
    p_department_id, p_category_id, coalesce(p_spec, '{}'::jsonb),
    p_stock_status, p_dispatch_time, p_sample_request_time,
    coalesce(p_tags, '{}'),
    now(), now()
  )
  returning * into v_row;

  return v_row;
end;
$$;

comment on function nex_create_product(
  text, uuid, text, text, integer, text, text[], boolean,
  text, text, jsonb, text, text, text, text[], integer
) is
  'TOCTOU-safe product create with per-owner advisory lock and free-cap check. '
  'Called by the server-side API only (SECURITY DEFINER). Application layer '
  'must still perform CSRF, ownership, Zod validation, and image scrubbing '
  'before invoking this function.';

-- =============================================================================
-- Two-stage reversible delete — companion function
-- =============================================================================
--
-- Per Stage-1 owner decision Q5, deletes are reversible during an Undo window.
-- Soft-delete marks `soft_deleted_at`; a separate purge job (not in this
-- migration) sets `purged_at` and physically removes rows after the window.

create or replace function nex_soft_delete_product(
  p_id text,
  p_shop_user_id uuid
) returns products
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row products%rowtype;
begin
  update products
     set soft_deleted_at = now(),
         updated_at      = now()
   where id = p_id
     and shop_user_id = p_shop_user_id
     and soft_deleted_at is null
  returning * into v_row;

  if not found then
    raise exception 'nex_soft_delete_product: product % not found for owner %', p_id, p_shop_user_id
      using errcode = 'P0002';
  end if;

  return v_row;
end;
$$;

create or replace function nex_undo_delete_product(
  p_id text,
  p_shop_user_id uuid
) returns products
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row products%rowtype;
begin
  update products
     set soft_deleted_at = null,
         updated_at      = now()
   where id = p_id
     and shop_user_id = p_shop_user_id
     and soft_deleted_at is not null
     and purged_at is null
  returning * into v_row;

  if not found then
    raise exception 'nex_undo_delete_product: product % not undoable for owner %', p_id, p_shop_user_id
      using errcode = 'P0003';
  end if;

  return v_row;
end;
$$;

comment on function nex_soft_delete_product(text, uuid) is
  'Stage 1 of the two-stage reversible delete. Marks soft_deleted_at; row '
  'remains in the table and recoverable via nex_undo_delete_product until '
  'the purge job runs after the Undo window.';

comment on function nex_undo_delete_product(text, uuid) is
  'Reverses a soft-delete within the Undo window. Fails after purged_at is '
  'set — permanent deletion is irreversible by design.';
