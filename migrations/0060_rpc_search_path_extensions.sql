-- NEX migration 0060 — RPC search_path includes `extensions`.
--
-- STATUS: AUTHORED 2027-01-02, applied to SANDBOX only. Do NOT run
-- against production without explicit owner authorisation.
--
-- Scope: five SECURITY DEFINER RPCs were authored with
-- `SET search_path TO 'public'`. They call pgcrypto's
-- `gen_random_bytes(int)` to mint opaque ids. On Supabase, pgcrypto is
-- installed into the `extensions` schema, not `public`. With
-- search_path pinned to public-only, the call resolves to nothing and
-- the RPC fails with `function gen_random_bytes(integer) does not exist`.
-- This was surfaced by the 2027-01-02 sandbox smoke (docs/artefacts/
-- sandbox-smoke-*.json) against the local Supabase stack.
--
-- Affected RPCs (inherited from 0016, 0017, 0019, 0043, 0050):
--
--   • find_or_create_conversation(uuid, uuid, text, timestamptz)
--   • insert_message(text, uuid, text, text, jsonb, text)
--   • activate_work_order(uuid, ...)
--   • create_quote_request(uuid, uuid, ...)
--   • hq_send_as_managed(uuid, uuid, text, text)
--
-- Fix: widen search_path to `public, extensions` on each function.
-- Does NOT change any function body. SET only.
--
-- Safety: ALTER FUNCTION ... SET is metadata-only, no row rewrite, no
-- lock beyond a brief catalog update. Idempotent.
--
-- Rollback: see 0060_rpc_search_path_extensions_rollback.sql — restores
-- the original `public`-only search_path.
--
-- Depends on: 0016, 0017, 0019, 0043, 0050 (the affected RPCs) +
-- pgcrypto installed in `extensions` schema (the Supabase default).

begin;

alter function public.find_or_create_conversation(uuid, uuid, text, timestamptz)
  set search_path = public, extensions;

-- Match by name; signatures vary across migration history. DO loop
-- issues ALTER FUNCTION with the resolved regprocedure for each overload.
do $$
declare
  r record;
begin
  for r in
    select oid::regprocedure as sig
      from pg_proc
     where proname in (
             'insert_message',
             'activate_work_order',
             'create_quote_request',
             'hq_send_as_managed'
           )
       and pronamespace = 'public'::regnamespace
  loop
    execute format('alter function %s set search_path = public, extensions', r.sig);
  end loop;
end$$;

commit;
