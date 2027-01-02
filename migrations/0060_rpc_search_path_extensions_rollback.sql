-- Rollback for 0060 — restore search_path to public-only.
-- DESTRUCTIVE in sandbox: re-applying will re-break gen_random_bytes
-- resolution in the five affected RPCs. Intended only for use if
-- downstream surface tests reveal that the wider search_path introduced
-- a collision, which does not apply today.

begin;

alter function public.find_or_create_conversation(uuid, uuid, text, timestamptz)
  set search_path = public;

alter function public.insert_message(text, uuid, text, text, jsonb, text)
  set search_path = public;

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
    execute format('alter function %s set search_path = public', r.sig);
  end loop;
end$$;

commit;
