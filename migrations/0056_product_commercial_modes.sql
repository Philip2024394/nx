-- ═══════════════════════════════════════════════════════════════════
-- 0056_product_commercial_modes.sql
-- NEX Master Commercial Discovery Build — owner-sealed 2027-01-01.
-- ═══════════════════════════════════════════════════════════════════
--
-- Adds the server-authoritative columns for the product commercial-modes
-- vector introduced in Phase 1:
--
--   • products.commercial_modes  jsonb  — the { retail, wholesale?,
--     dropship?, reseller?, privateLabel? } vector that feeds the
--     /nex-city/{retail,wholesale,source,find-local} destination pages.
--     Shape is validated at application level in
--     src/lib/commerce/commercial-modes.ts (sanitiseCommercialModes).
--
--   • businesses.commercial_capabilities  text[]  — multi-select of
--     ['retail_seller','wholesale_supplier','manufacturer','distributor',
--      'dropshipping_supplier','reseller','private_label_supplier',
--      'service_provider']. Used to adapt shop storefront tabs.
--
-- Safety / doctrine:
--   • ADDITIVE ONLY. Every new column is nullable with a safe default so
--     pre-existing rows keep behaving as retail-only.
--   • NOT APPLIED. This file is authored for owner review only. Live
--     production remains untouched until an explicit owner decision
--     lands under NX governance (see docs/nx-launch-readiness-register.md).
--   • RLS unchanged. The existing policies on `products` and
--     `businesses` cover the new columns without modification because
--     they are column-scoped reads/writes on rows the caller already
--     owns.
--   • Rollback at 0056_product_commercial_modes_rollback.sql.
-- ═══════════════════════════════════════════════════════════════════

begin;

-- ── products ────────────────────────────────────────────────────────
alter table public.products
  add column if not exists commercial_modes jsonb
    not null
    default jsonb_build_object('retail', jsonb_build_object('enabled', true));

comment on column public.products.commercial_modes is
  'Selling-capability vector (retail / wholesale / dropship / reseller / private_label). '
  'Shape: { retail: { enabled bool }, wholesale?: {...}, dropship?: {...}, '
  'reseller?: {...}, privateLabel?: {...} }. Sanitised at app layer. '
  'Default retail-only preserves pre-2027-01-01 behaviour.';

-- Discovery queries filter by top-level keys; a GIN index on the jsonb
-- document keeps /nex-city destination pages snappy as the catalogue
-- grows. path_ops keeps the index small since we only probe key paths.
create index if not exists products_commercial_modes_gin
  on public.products
  using gin (commercial_modes jsonb_path_ops);

-- ── businesses ──────────────────────────────────────────────────────
-- `businesses` is a separate workstream (not yet schema-introduced); the
-- table exists on some environments but not all. Guard the add-column +
-- constraint in a DO block so this migration is safe to apply anywhere.
-- When businesses is later introduced by its own migration, re-run this
-- migration (idempotent) to attach the column + constraint. (fix 2027-01-02)
do $$
begin
  if exists (
    select 1 from information_schema.tables
     where table_schema = 'public' and table_name = 'businesses'
  ) then
    execute $inner$
      alter table public.businesses
        add column if not exists commercial_capabilities text[]
          not null
          default array[]::text[]
    $inner$;
    execute $inner$
      comment on column public.businesses.commercial_capabilities is
        'Business-level capability labels (multi-select). Drives storefront tab adaptation and filters in the NX Directory. See COMMERCIAL_CAPABILITIES in src/lib/commerce/commercial-modes.ts.'
    $inner$;
    -- Only add constraint if missing.
    if not exists (
      select 1 from pg_constraint
       where conname = 'businesses_commercial_capabilities_valid'
    ) then
      execute $inner$
        alter table public.businesses
          add constraint businesses_commercial_capabilities_valid
          check (
            commercial_capabilities <@ array[
              'retail_seller',
              'wholesale_supplier',
              'manufacturer',
              'distributor',
              'dropshipping_supplier',
              'reseller',
              'private_label_supplier',
              'service_provider'
            ]::text[]
          )
      $inner$;
    end if;
  end if;
end$$;

commit;
