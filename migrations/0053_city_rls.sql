-- 0053_city_rls.sql
--
-- NEX City RLS. Companion to 0052_city_environments.sql.
--
-- STATUS: AUTHORED, UNAPPLIED. Do NOT run against production without
-- explicit owner apply-auth.
--
-- Doctrine contract in SQL form:
--   • Public reads on city_environments: only when is_published = true.
--   • Public reads on city_placements: only when approved_by is NOT NULL.
--   • ALL writes: must be an HQ admin. Businesses can never insert here.
--   • city_assets: HQ-only read/write (assets are curation metadata).
--
-- Depends on an `is_hq_admin(uuid)` helper that already exists in the
-- NX Supabase project (`yhjbhovxzjpfsdktqenb`), used by the HQ
-- managed-accounts RLS. If missing locally, author it before apply.

-- is_hq_admin(uuid): returns true when the given user uuid maps to a
-- non-revoked admin/super_admin grant in hq_role_grants (0008 schema).
-- Previously assumed present in prod — committed into migration history
-- 2027-01-02 so new environments build the same contract.
create or replace function public.is_hq_admin(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
      from hq_role_grants g
      join users u on u.nex_id = g.grantee_nex_id
     where u.id = p_user_id
       and g.role in ('admin','super_admin')
       and g.revoked_at is null
  );
$$;

alter table city_environments enable row level security;
alter table city_assets       enable row level security;
alter table city_placements   enable row level security;

/* ───────────── city_environments ───────────── */

drop policy if exists city_environments_public_read  on city_environments;
drop policy if exists city_environments_hq_read_all  on city_environments;
drop policy if exists city_environments_hq_insert    on city_environments;
drop policy if exists city_environments_hq_update    on city_environments;
drop policy if exists city_environments_hq_delete    on city_environments;

create policy city_environments_public_read on city_environments
  for select
  using (is_published = true);

create policy city_environments_hq_read_all on city_environments
  for select to authenticated
  using (is_hq_admin(auth.uid()));

create policy city_environments_hq_insert on city_environments
  for insert to authenticated
  with check (is_hq_admin(auth.uid()));

create policy city_environments_hq_update on city_environments
  for update to authenticated
  using (is_hq_admin(auth.uid()))
  with check (is_hq_admin(auth.uid()));

create policy city_environments_hq_delete on city_environments
  for delete to authenticated
  using (is_hq_admin(auth.uid()));

/* ───────────── city_assets ───────────── */

-- Assets are HQ-internal curation records. Not publicly readable —
-- the URL itself (hosted in a public bucket) is what's visible to
-- end users via the environment's hero_asset_id / background_asset_id.
create policy city_assets_hq_read on city_assets
  for select to authenticated
  using (is_hq_admin(auth.uid()));

create policy city_assets_hq_insert on city_assets
  for insert to authenticated
  with check (is_hq_admin(auth.uid()));

create policy city_assets_hq_update on city_assets
  for update to authenticated
  using (is_hq_admin(auth.uid()))
  with check (is_hq_admin(auth.uid()));

create policy city_assets_hq_delete on city_assets
  for delete to authenticated
  using (is_hq_admin(auth.uid()));

/* ───────────── city_placements ───────────── */

-- Public sees ONLY approved placements (approved_by IS NOT NULL) AND
-- only when their environment is published.
create policy city_placements_public_read on city_placements
  for select
  using (
    approved_by is not null
    and exists (
      select 1 from city_environments e
      where e.id = city_placements.environment_id
        and e.is_published = true
    )
  );

create policy city_placements_hq_read_all on city_placements
  for select to authenticated
  using (is_hq_admin(auth.uid()));

create policy city_placements_hq_insert on city_placements
  for insert to authenticated
  with check (is_hq_admin(auth.uid()));

create policy city_placements_hq_update on city_placements
  for update to authenticated
  using (is_hq_admin(auth.uid()))
  with check (is_hq_admin(auth.uid()));

create policy city_placements_hq_delete on city_placements
  for delete to authenticated
  using (is_hq_admin(auth.uid()));

/* ───────────── no business-owned write path ─────────────
 * There is intentionally NO policy that allows a business to insert
 * or update a row in any of these three tables. Business surfaces
 * (Sample 2, /me/shop, etc.) write to the business's own rows only.
 */
