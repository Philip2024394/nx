-- NEX migration 0023 — Work Order evidence Storage bucket + RLS.
--
-- STATUS: AUTHORED, NOT APPLIED. Do not run without explicit owner authorisation.
--
-- Scope: provision the Supabase Storage bucket for Work Order evidence and
-- lock its RLS down to the participants of the host Work Order.
--
-- Operational pattern mirrors the Vault bucket pattern already used by
-- src/app/api/vault/items/route.ts (BUCKET='vault-media'). Clients receive
-- short-lived signed URLs from the server after the server verifies
-- participation; raw storage access is otherwise denied.
--
-- The bucket is NOT public. All reads go through signed URLs issued from
-- the server after authorisation. All uploads are presign-then-commit:
--   1. Client requests an upload URL from the server.
--   2. Server verifies (a) the authenticated NexUser is the creator on the
--      target work_order, and (b) the Work Order is in a state that accepts
--      evidence; then issues a short-lived signed upload URL.
--   3. Client uploads directly to Storage.
--   4. Client calls commit_work_order_evidence() (defined below) to insert
--      the metadata row. An orphan sweeper deletes Storage objects that
--      never have a committed row after N hours.
--
-- Depends on: 0020 (work_order_evidence), 0022 (current_nex_user_id).
--
-- Governance: not applied by this file.

-- =============================================================================
-- Bucket provisioning
-- =============================================================================
-- Guarded: on Supabase projects the storage schema exists. On a bare Postgres
-- instance it does not — this migration no-ops the storage bits in that case.

do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    perform 1 from storage.buckets where id = 'work-order-evidence';
    if not found then
      insert into storage.buckets (id, name, public)
      values ('work-order-evidence', 'work-order-evidence', false);
    end if;
  end if;
end $$;

-- =============================================================================
-- RLS on storage.objects for this bucket
-- =============================================================================

do $$
begin
  if not exists (select 1 from pg_namespace where nspname = 'storage') then
    return;
  end if;

  -- On Supabase, storage.objects is owned by supabase_storage_admin and
  -- already has RLS enabled by default; ALTER TABLE ... ENABLE ROW LEVEL
  -- SECURITY issued by the migration role fails with "must be owner of
  -- table objects". The policies below are sufficient. (fix 2027-01-02)
  begin
    execute 'alter table storage.objects enable row level security';
  exception when insufficient_privilege then
    -- RLS is already enabled by Supabase; the role can still add policies.
    null;
  end;

  execute 'drop policy if exists work_order_evidence_read_participants on storage.objects';
  execute $p$
    create policy work_order_evidence_read_participants
      on storage.objects for select
      using (
        bucket_id = 'work-order-evidence'
        and current_nex_user_id() is not null
        and exists (
          select 1
            from work_order_evidence ev
            join work_order_updates u on u.id = ev.work_order_update_id
            join work_orders wo on wo.id = u.work_order_id
           where ev.storage_bucket = 'work-order-evidence'
             and ev.storage_path = storage.objects.name
             and (wo.customer_user_id = current_nex_user_id()
                  or wo.creator_user_id = current_nex_user_id())
        )
      )
  $p$;

  -- No INSERT policy at the RLS layer for ordinary users. Uploads go via
  -- server-issued signed URLs (service-role key). Clients therefore cannot
  -- write directly even with a leaked anon key.
end $$;

-- =============================================================================
-- commit_work_order_evidence RPC
-- =============================================================================
-- Called by the server after Storage upload completes. Verifies that the
-- caller (the creator on the host work order) is uploading against an update
-- they authored, then writes the evidence row. If this RPC is never called,
-- the orphan sweeper removes the Storage object.

create or replace function commit_work_order_evidence(
  p_work_order_update_id uuid,
  p_uploader_user_id uuid,
  p_storage_path text,
  p_file_name text,
  p_content_type text,
  p_size_bytes bigint,
  p_sha256 text,
  p_now timestamptz default now()
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_update work_order_updates%rowtype;
  v_wo work_orders%rowtype;
  v_evidence_id uuid := gen_random_uuid();
begin
  if p_size_bytes is null or p_size_bytes <= 0 then
    raise exception 'invalid_size_bytes' using errcode = 'P0001';
  end if;

  select * into v_update from work_order_updates
    where id = p_work_order_update_id for update;
  if not found then
    raise exception 'work_order_update_not_found' using errcode = 'P0002';
  end if;
  if v_update.soft_deleted_at is not null then
    raise exception 'work_order_update_deleted' using errcode = 'P0003';
  end if;
  if v_update.author_user_id <> p_uploader_user_id then
    raise exception 'only_update_author_may_upload_evidence' using errcode = 'P0004';
  end if;

  select * into v_wo from work_orders where id = v_update.work_order_id;
  if v_wo.creator_user_id <> p_uploader_user_id then
    raise exception 'only_creator_may_upload_evidence' using errcode = 'P0005';
  end if;

  insert into work_order_evidence (
    id, work_order_update_id, storage_bucket, storage_path,
    file_name, content_type, size_bytes, sha256, uploaded_at
  ) values (
    v_evidence_id, v_update.id, 'work-order-evidence', p_storage_path,
    p_file_name, p_content_type, p_size_bytes, p_sha256, p_now
  );

  perform _wo_emit_event(v_wo.id, 'evidence_uploaded',
    p_uploader_user_id, v_update.id, null, null, null, v_evidence_id,
    jsonb_build_object(
      'file_name', p_file_name,
      'content_type', p_content_type,
      'size_bytes', p_size_bytes
    ));

  return v_evidence_id;
end;
$$;

comment on function commit_work_order_evidence is
  'Commits an uploaded Storage object into work_order_evidence after '
  'participation checks. If this is not called, the orphan sweeper deletes '
  'the dangling Storage object.';
