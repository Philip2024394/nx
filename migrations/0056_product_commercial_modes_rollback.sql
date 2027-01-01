-- Rollback for 0056_product_commercial_modes.sql
-- NOT APPLIED. Authored alongside the forward migration so owner can
-- review both directions before authorising production apply.
begin;

alter table public.businesses
  drop constraint if exists businesses_commercial_capabilities_valid;

alter table public.businesses
  drop column if exists commercial_capabilities;

drop index if exists public.products_commercial_modes_gin;

alter table public.products
  drop column if exists commercial_modes;

commit;
