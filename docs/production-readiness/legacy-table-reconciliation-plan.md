# Legacy-table reconciliation plan — canonical NX prod — 2027-01-02

**Scope:** NX application at `D:\nx`. Not nexapp. Not any other project.
**Canonical prod Supabase project ref:** `yhjbhovxzjpfsdktqenb` (sealed
owner decision 2026-12-26).
**Owner decision in force:** Decision 1 = **B (conditional)**. No
automatic drop of legacy originals; snapshot-and-verify first;
subscriptions + billing history preserved. See
`docs/production-readiness/CONSOLIDATED-REPORT-2027-01-02.md` §
"Decision 1". This document is the non-destructive protocol that
operationalises that choice.
**Mode:** PLAN. This file is not an apply authority.

---

## 0. What this document is and is not

This document is:

- A four-phase protocol for (i) re-gaining observability on the 12
  legacy tables currently exposed in canonical prod, (ii) producing a
  shape diff vs the NX migrations, (iii) selecting a per-table
  preservation strategy, and (iv) describing what an owner-authorised
  apply window would look like.
- A list of the SQL queries required to produce the per-table
  inventory, laid out so that the owner (or an owner-authorised
  session) can execute them in Phase 1 without further drafting.
- A list of owner decisions that must be resolved before Phase 1 can
  even begin.

This document is not:

- Authorisation to run any SQL against production.
- Authorisation to modify production schema, rows, grants, policies or
  storage.
- Authorisation to apply any migration to production.
- Authorisation to change the sealed `42501` / service_role-revoked
  posture (owner's D5-C is preserved).
- Authorisation to drop, truncate or data-migrate anything.

All SQL below is to be read as a query specification, not as an
executable instruction to this session.

---

## 1. Baseline — what prod currently exposes

Per `docs/artefacts/production-readiness/prod-probe.json` (captured
2027-01-02T06:14:14Z) and
`docs/production-readiness/baseline-2027-01-02.md`, canonical prod
(`yhjbhovxzjpfsdktqenb`) exposes via PostgREST:

### Twelve legacy tables

| # | Table | Migration of record | Probe result |
|---|-------|---------------------|--------------|
| 1 | `billing_events` | 0003 | `42501` — permission denied for table |
| 2 | `customers` | 0004 | `42501` |
| 3 | `door_knocker_campaigns` | 0005 | `42501` |
| 4 | `door_knocker_deliveries` | 0005 | `42501` |
| 5 | `entitlement_grants` | 0004 | `42501` |
| 6 | `entitlements` | 0003 | `42501` |
| 7 | `policy_acceptances` | 0004 | `42501` |
| 8 | `purchases` | 0004 | `42501` |
| 9 | `subscriptions` | 0003 (0003-shape) | `42501` |
| 10 | `vault_auth` | 0003 | `42501` |
| 11 | `vault_items` | 0003 | `42501` |
| 12 | `vault_quotas` | 0003 | `42501` |

### One RPC

- `public.derive_entitlement_for_owner(p_owner text)` — see §4.

### Not present in prod

`users`, `sessions`, `messages`, `conversations`, `products`,
`link_pages`, `work_orders`, all `hq_*`, all `city_*`, all `live_*`,
all `nex_social_*`, `nex_registrations`, `nex_migration_log`. Per
`prod-probe.json` every such probe returned `PGRST205 Could not find
the table 'public.X' in the schema cache`.

### Storage buckets in prod

`images` (private), `vault-media` (private), `link-page-library`
(public). Prod is missing `work-order-evidence` (authored by 0023).

---

## 2. The observability problem

**service_role SELECT has been revoked on all 12 legacy tables in
prod.** Every HEAD probe in `prod-probe.json` returned

```
{"code":"42501","message":"permission denied for table <name>",
 "hint":"Grant the required privileges to the current role with:
         GRANT SELECT ON public.<name> TO service_role;"}
```

This means:

- A service-role-keyed `SELECT count(*) FROM <table>` via PostgREST
  fails.
- A service-role-keyed column introspection via PostgREST-exposed
  functions fails.
- We cannot establish row counts, even read-only.
- We cannot verify whether `subscriptions` actually has zero rows (the
  0003-sealed "no live subscriptions until Stripe wired" assumption
  remains unverified — see
  `docs/production-readiness/schema-diff-2027-01-02.md` §3 "What rows
  are at risk").

Under D1-B the owner has committed to "snapshot and verify every
legacy table, its dependencies, grants and row counts". Honouring
that commitment requires an observability window: **we cannot
snapshot-and-verify tables we cannot even SELECT**.

This is the first owner decision that must be taken.

### Observability options (owner decision O-LEG-1)

| ID | Option | Mechanism | Reversibility |
|----|--------|-----------|---------------|
| O-LEG-1-A | Owner runs `GRANT SELECT` manually via Supabase SQL editor | Owner opens https://supabase.com/dashboard, logs into project `yhjbhovxzjpfsdktqenb`, runs the 12 `GRANT SELECT` statements in §3.1 in the SQL editor. No code path needed. Owner reads results, then runs the paired `REVOKE` at window close. | Fully reversible with the paired `REVOKE SELECT ... FROM service_role` statements. |
| O-LEG-1-B | Time-boxed service-role grant via authorised maintenance window | Same 12 grants, but executed via an owner-authorised maintenance window with a scheduled end time (e.g. 60 minutes). At end-of-window the paired `REVOKE` is run automatically. | Reversible; self-terminating. |
| O-LEG-1-C | Supabase Postgres direct connection (`pg_dump --schema-only --no-owner --no-privileges`) | Bypass PostgREST entirely; use the Postgres superuser credentials on the project's database URL (not the service-role key) to run `pg_dump --schema-only`. Reveals column/constraint/index/policy/trigger structure but does **not** give row counts (which need DML SELECT). | No grant change required at all; read-only meta-introspection only. But: does not answer "how many rows in `subscriptions`". |
| O-LEG-1-D | Defer — accept zero observability | Do not run Phase 1; do not touch grants; leave the 12 tables invisible to this workstream. D1-B is effectively unsatisfiable. The only forward path is then D2-C (document "the legacy tables may stay forever without reconciliation") or D1-C (stand up a new project, conflicting with the sealed canonical-ref rule). | No risk, zero progress. |

**Recommended combined posture (owner confirms):** O-LEG-1-C first
(gives all schema/index/policy/FK evidence without any grant change),
followed by either O-LEG-1-A or O-LEG-1-B if row counts or data
shape are actually needed. `pg_dump --schema-only --no-owner
--no-privileges` against the Postgres connection string is the minimum
safe observation action. It does not change any grant, does not expose
rows, and directly answers most of Phase 1's questions.

**Scope explicitly excluded from this document:** `REVOKE` undo-steps
must be executed by the owner (or an owner-authorised follow-on
session). This plan does not propose running any `GRANT` or `REVOKE`
against prod.

---

## 3. Phase 1 — Observability (read-only)

**Authority required before starting:** owner selects O-LEG-1.
**This phase executes SQL against prod.** It is read-only (SELECT
and meta-SELECT only) but it is not a no-op. It must be owner-gated.
**Deliverable:** a per-table inventory covering row count, columns,
FKs (both directions), indexes, policies, triggers, referring views,
referring RPCs.

### 3.1 If O-LEG-1-A or O-LEG-1-B is chosen: the grant + revoke pair

Exactly 12 GRANTs followed by the exact 12 paired REVOKEs. **Owner
runs these. This document does not.**

```sql
-- Open observability window
grant select on public.billing_events          to service_role;
grant select on public.customers               to service_role;
grant select on public.door_knocker_campaigns  to service_role;
grant select on public.door_knocker_deliveries to service_role;
grant select on public.entitlement_grants      to service_role;
grant select on public.entitlements            to service_role;
grant select on public.policy_acceptances      to service_role;
grant select on public.purchases               to service_role;
grant select on public.subscriptions           to service_role;
grant select on public.vault_auth              to service_role;
grant select on public.vault_items             to service_role;
grant select on public.vault_quotas            to service_role;

-- ...run the Phase 1 inventory queries below...

-- Close observability window (MUST be run before owner walks away)
revoke select on public.billing_events          from service_role;
revoke select on public.customers               from service_role;
revoke select on public.door_knocker_campaigns  from service_role;
revoke select on public.door_knocker_deliveries from service_role;
revoke select on public.entitlement_grants      from service_role;
revoke select on public.entitlements            from service_role;
revoke select on public.policy_acceptances      from service_role;
revoke select on public.purchases               from service_role;
revoke select on public.subscriptions           from service_role;
revoke select on public.vault_auth              from service_role;
revoke select on public.vault_items             from service_role;
revoke select on public.vault_quotas            from service_role;
```

After the REVOKE pair, re-run `scripts/production-readiness/prod-probe.mjs`
to confirm every probe returns to `42501`. The D5-C revoked posture
must be restored before the window is considered closed.

### 3.2 If O-LEG-1-C is chosen: the schema-only dump

One command, requires the Postgres connection string from the Supabase
dashboard (NOT the PostgREST service-role key). Owner runs:

```bash
pg_dump \
  --schema-only \
  --no-owner \
  --no-privileges \
  --schema=public \
  --table='public.billing_events' \
  --table='public.customers' \
  --table='public.door_knocker_campaigns' \
  --table='public.door_knocker_deliveries' \
  --table='public.entitlement_grants' \
  --table='public.entitlements' \
  --table='public.policy_acceptances' \
  --table='public.purchases' \
  --table='public.subscriptions' \
  --table='public.vault_auth' \
  --table='public.vault_items' \
  --table='public.vault_quotas' \
  "<owner-supplied postgres connection string>" \
  > docs/artefacts/production-readiness/prod-legacy-schema.sql
```

Result is a single `prod-legacy-schema.sql` artefact containing
CREATE TABLE, CREATE INDEX, ALTER TABLE ADD CONSTRAINT, COMMENT, and
some `CREATE POLICY` for each of the 12 tables. This answers Phase
1's structural questions (§3.3.2 – §3.3.6) without touching grants
or rows.

### 3.3 Phase 1 inventory queries

The following eight query groups produce the D1-B inventory. They
are to be executed either in the SQL editor (O-LEG-1-A / O-LEG-1-B
window) or — where possible — read off the `prod-legacy-schema.sql`
produced by O-LEG-1-C. Row counts (§3.3.1) require an actual SELECT
grant; everything else can be read off schema metadata.

The 12-table list is bound once at the top of the script and reused
below.

```sql
-- Bind the legacy-table list once.
with legacy(table_name) as (
  values
    ('billing_events'),
    ('customers'),
    ('door_knocker_campaigns'),
    ('door_knocker_deliveries'),
    ('entitlement_grants'),
    ('entitlements'),
    ('policy_acceptances'),
    ('purchases'),
    ('subscriptions'),
    ('vault_auth'),
    ('vault_items'),
    ('vault_quotas')
)
select * from legacy;
```

#### 3.3.1 Row counts (requires SELECT grant — O-LEG-1-A or -B only)

```sql
-- One row per legacy table. Cast to text for easy copy/paste capture.
select 'billing_events'          as t, count(*)::text as n from public.billing_events
union all select 'customers',               count(*)::text from public.customers
union all select 'door_knocker_campaigns',  count(*)::text from public.door_knocker_campaigns
union all select 'door_knocker_deliveries', count(*)::text from public.door_knocker_deliveries
union all select 'entitlement_grants',      count(*)::text from public.entitlement_grants
union all select 'entitlements',            count(*)::text from public.entitlements
union all select 'policy_acceptances',      count(*)::text from public.policy_acceptances
union all select 'purchases',               count(*)::text from public.purchases
union all select 'subscriptions',           count(*)::text from public.subscriptions
union all select 'vault_auth',              count(*)::text from public.vault_auth
union all select 'vault_items',             count(*)::text from public.vault_items
union all select 'vault_quotas',            count(*)::text from public.vault_quotas;
```

#### 3.3.2 Full column list + types per table

```sql
select
  c.table_name,
  c.ordinal_position,
  c.column_name,
  c.data_type,
  c.udt_name,
  c.is_nullable,
  c.column_default,
  c.character_maximum_length,
  c.numeric_precision,
  c.numeric_scale
from information_schema.columns c
where c.table_schema = 'public'
  and c.table_name in (
    'billing_events','customers','door_knocker_campaigns',
    'door_knocker_deliveries','entitlement_grants','entitlements',
    'policy_acceptances','purchases','subscriptions','vault_auth',
    'vault_items','vault_quotas'
  )
order by c.table_name, c.ordinal_position;
```

Result must be cross-referenced against the sandbox `information_schema`
output and against the shapes declared in `migrations/0003_vault.sql`,
`migrations/0004_universal_billing.sql`, `migrations/0005_door_knocker_campaigns.sql`.
Phase 2 formalises this comparison.

#### 3.3.3 Foreign keys ORIGINATING from the 12 tables

```sql
select
  tc.table_name    as from_table,
  kcu.column_name  as from_column,
  ccu.table_schema as to_schema,
  ccu.table_name   as to_table,
  ccu.column_name  as to_column,
  tc.constraint_name
from information_schema.table_constraints tc
join information_schema.key_column_usage kcu
  on  kcu.constraint_name = tc.constraint_name
  and kcu.table_schema    = tc.table_schema
join information_schema.constraint_column_usage ccu
  on  ccu.constraint_name = tc.constraint_name
  and ccu.table_schema    = tc.table_schema
where tc.constraint_type = 'FOREIGN KEY'
  and tc.table_schema    = 'public'
  and tc.table_name in (
    'billing_events','customers','door_knocker_campaigns',
    'door_knocker_deliveries','entitlement_grants','entitlements',
    'policy_acceptances','purchases','subscriptions','vault_auth',
    'vault_items','vault_quotas'
  )
order by tc.table_name, kcu.ordinal_position;
```

This asks: do any of the 12 tables reference any other prod object?
Per `prod-probe.json` the referenced target must exist in prod; if a
FK points at a target that is not in prod (e.g. at `public.users`),
it is either dead or orphaned and must be flagged for Phase 3.

#### 3.3.4 Foreign keys POINTING TO the 12 tables

```sql
select
  tc.table_schema  as from_schema,
  tc.table_name    as from_table,
  kcu.column_name  as from_column,
  ccu.table_name   as to_table,
  ccu.column_name  as to_column,
  tc.constraint_name
from information_schema.table_constraints tc
join information_schema.key_column_usage kcu
  on  kcu.constraint_name = tc.constraint_name
  and kcu.table_schema    = tc.table_schema
join information_schema.constraint_column_usage ccu
  on  ccu.constraint_name = tc.constraint_name
  and ccu.table_schema    = tc.table_schema
where tc.constraint_type = 'FOREIGN KEY'
  and ccu.table_schema    = 'public'
  and ccu.table_name in (
    'billing_events','customers','door_knocker_campaigns',
    'door_knocker_deliveries','entitlement_grants','entitlements',
    'policy_acceptances','purchases','subscriptions','vault_auth',
    'vault_items','vault_quotas'
  )
order by ccu.table_name, tc.table_name;
```

This is the critical query for the reconciliation decision:
**which other prod objects depend on the 12 tables?** If the answer
is "none" (likely, per
`docs/production-readiness/schema-diff-2027-01-02.md` §3 "What
CASCADE drops"), then any per-table strategy in Phase 3 is safe from
downstream FK breakage. If the answer is non-empty, every such FK
must be documented and addressed in Phase 3.

#### 3.3.5 Indexes attached to the 12 tables

```sql
select
  t.relname as table_name,
  i.relname as index_name,
  ix.indisunique,
  ix.indisprimary,
  pg_get_indexdef(ix.indexrelid) as index_def
from pg_index ix
join pg_class t on t.oid = ix.indrelid
join pg_class i on i.oid = ix.indexrelid
join pg_namespace n on n.oid = t.relnamespace
where n.nspname = 'public'
  and t.relname in (
    'billing_events','customers','door_knocker_campaigns',
    'door_knocker_deliveries','entitlement_grants','entitlements',
    'policy_acceptances','purchases','subscriptions','vault_auth',
    'vault_items','vault_quotas'
  )
order by t.relname, i.relname;
```

#### 3.3.6 Policies attached to the 12 tables

```sql
select
  schemaname,
  tablename,
  policyname,
  permissive,
  roles,
  cmd,
  qual,
  with_check
from pg_policies
where schemaname = 'public'
  and tablename in (
    'billing_events','customers','door_knocker_campaigns',
    'door_knocker_deliveries','entitlement_grants','entitlements',
    'policy_acceptances','purchases','subscriptions','vault_auth',
    'vault_items','vault_quotas'
  )
order by tablename, policyname;
```

The policies defined by `0003_vault.sql` lines 165-196 + 208, `0004_universal_billing.sql`
lines 111-129, and `0005_door_knocker_campaigns.sql` must be compared
to the actual prod output here. Any additional owner-authored policy
not in the 0003/0004/0005 source is a reconciliation hazard: Phase 3
strategies must preserve it.

#### 3.3.7 Triggers attached to the 12 tables

```sql
select
  event_object_schema as schema,
  event_object_table  as table_name,
  trigger_name,
  event_manipulation,
  action_timing,
  action_statement
from information_schema.triggers
where event_object_schema = 'public'
  and event_object_table in (
    'billing_events','customers','door_knocker_campaigns',
    'door_knocker_deliveries','entitlement_grants','entitlements',
    'policy_acceptances','purchases','subscriptions','vault_auth',
    'vault_items','vault_quotas'
  )
order by event_object_table, trigger_name;
```

One trigger is known from `0003_vault.sql:290`:
`subscriptions_derive_entitlement` on `public.subscriptions` calling
`derive_entitlement_for_owner`. Any trigger returned by this query
that is NOT `subscriptions_derive_entitlement` is an unknown
owner-authored trigger and must be flagged.

#### 3.3.8 Views / materialised views referencing the 12 tables

```sql
select distinct
  dependent_view.relname    as view_name,
  dependent_view.relkind    as kind, -- 'v' view, 'm' matview
  source_table.relname      as referenced_table
from pg_depend
join pg_rewrite on pg_rewrite.oid = pg_depend.objid
join pg_class as dependent_view on dependent_view.oid = pg_rewrite.ev_class
join pg_class as source_table   on source_table.oid   = pg_depend.refobjid
join pg_namespace as src_ns on src_ns.oid = source_table.relnamespace
where dependent_view.relkind in ('v','m')
  and src_ns.nspname = 'public'
  and source_table.relname in (
    'billing_events','customers','door_knocker_campaigns',
    'door_knocker_deliveries','entitlement_grants','entitlements',
    'policy_acceptances','purchases','subscriptions','vault_auth',
    'vault_items','vault_quotas'
  )
  and dependent_view.relname <> source_table.relname;
```

#### 3.3.9 RPCs / functions that read or write the 12 tables

```sql
select
  n.nspname              as schema,
  p.proname              as function_name,
  pg_get_function_identity_arguments(p.oid) as args,
  case when p.prosecdef then 'DEFINER' else 'INVOKER' end as security
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and (
       pg_get_functiondef(p.oid) ilike '%public.billing_events%'
    or pg_get_functiondef(p.oid) ilike '%public.customers%'
    or pg_get_functiondef(p.oid) ilike '%public.door_knocker_campaigns%'
    or pg_get_functiondef(p.oid) ilike '%public.door_knocker_deliveries%'
    or pg_get_functiondef(p.oid) ilike '%public.entitlement_grants%'
    or pg_get_functiondef(p.oid) ilike '%public.entitlements%'
    or pg_get_functiondef(p.oid) ilike '%public.policy_acceptances%'
    or pg_get_functiondef(p.oid) ilike '%public.purchases%'
    or pg_get_functiondef(p.oid) ilike '%public.subscriptions%'
    or pg_get_functiondef(p.oid) ilike '%public.vault_auth%'
    or pg_get_functiondef(p.oid) ilike '%public.vault_items%'
    or pg_get_functiondef(p.oid) ilike '%public.vault_quotas%'
    -- catch unqualified references too
    or pg_get_functiondef(p.oid) ~* '\ysubscriptions\y'
    or pg_get_functiondef(p.oid) ~* '\yentitlements\y'
  );
```

Expected result in prod: **at least one row**, namely
`derive_entitlement_for_owner` (confirmed from sandbox source — see
§4). Any other function returned by this query is unknown
owner-authored logic that depends on one of the 12 legacy tables and
must be incorporated into the Phase 3 per-table strategy.

### 3.4 Phase 1 exit gate

Phase 1 is complete when all nine queries above have been executed
(or, for O-LEG-1-C, the equivalent information has been extracted
from `prod-legacy-schema.sql`) and the results have been captured
into `docs/artefacts/production-readiness/prod-legacy-inventory.json`.
Phase 2 is blocked until that artefact exists.

If O-LEG-1-A or O-LEG-1-B was the chosen option, the paired REVOKE
statements MUST have been executed and a follow-up probe MUST confirm
every table returns to `42501` before Phase 1 is declared complete.

---

## 4. Dependency on `public.derive_entitlement_for_owner`

This RPC is live in prod (`prod-probe.json` — it is the single RPC
listed). It has been inspected directly from the sandbox (authored by
`migrations/0003_vault.sql`, patched by
`migrations/0060_rpc_search_path_extensions.sql`). Its body:

```sql
create or replace function public.derive_entitlement_for_owner(p_owner text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  rec           record;
  v_tier        text   := 'free';
  v_state       text   := 'active';
  v_grace_until timestamptz;
begin
  select status, current_period_end, expired_at
    into rec
    from subscriptions
   where owner_id = p_owner
   order by updated_at desc
   limit 1;

  -- ... tier/state derivation by window ...

  insert into entitlements (owner_id, tier, state, grace_until, updated_at)
       values (p_owner, v_tier, v_state, v_grace_until, now())
  on conflict (owner_id) do update
     set tier        = excluded.tier,
         state       = excluded.state,
         grace_until = excluded.grace_until,
         updated_at  = now();
end;
$function$
```

### 4.1 Which of the 12 legacy tables this RPC touches

- **READS** `public.subscriptions` (by `owner_id`, ordered by `updated_at`).
- **WRITES** `public.entitlements` (upsert on `owner_id`).

It does not touch the other 10 legacy tables.

### 4.2 Atomicity consequence

Any Phase 3 strategy that renames or rebuilds `public.subscriptions`
OR `public.entitlements` **must update `derive_entitlement_for_owner`
in the same transaction**. The function must not be left pointing at
a renamed or dropped table for any observable window. Concretely:

- If `subscriptions` is renamed to `legacy_subscriptions`, the
  `from subscriptions` line of the function body must become
  `from legacy_subscriptions` in the same transaction as the rename.
  Otherwise the function will fail at first call with `42P01 relation
  "subscriptions" does not exist`.
- If `entitlements` is renamed, the `insert into entitlements` line
  breaks identically.
- The `subscriptions_derive_entitlement` trigger on `subscriptions`
  (`0003_vault.sql:290`) also requires atomic treatment — if
  `subscriptions` is renamed, the trigger must be recreated on the
  new relation in the same transaction, or any insert into the new
  table will silently bypass entitlement derivation.

This forces the Phase 3 per-table decisions for `subscriptions` and
`entitlements` to be **applied atomically together with a
`CREATE OR REPLACE FUNCTION public.derive_entitlement_for_owner`**
and a `CREATE TRIGGER subscriptions_derive_entitlement` reattachment,
in a single transaction. This is called out as the **atomicity
requirement** below.

---

## 5. Phase 2 — Shape diff (read-only, sandbox-side)

**Authority required before starting:** Phase 1 exit artefact exists.
**Where it runs:** sandbox-side comparison against the Phase 1
inventory. No prod connection.
**Deliverable:** a per-table delta summary, augmenting
`docs/production-readiness/schema-diff-2027-01-02.md` §4 with the
verified prod column list from §3.3.2.

### 5.1 Inputs

- Phase 1 artefact: `prod-legacy-inventory.json` or
  `prod-legacy-schema.sql`.
- Sandbox: 56 migrations applied (per
  `docs/production-readiness/baseline-2027-01-02.md` § "Sandbox state").
- Existing analysis in `docs/production-readiness/schema-diff-2027-01-02.md` §4.
- `docs/artefacts/production-readiness/openapi-diff.json` (already
  confirms 5 tables have column-diff entries, **0 columns-only-in-prod,
  0 columns-only-in-sandbox**, all diffs are PostgREST format-tag
  cosmetics — `int32`/`int64` vs `integer`/`bigint`).

### 5.2 Expected output per table

For each of the 12 tables, produce a row with:

- Exact prod column set (from §3.3.2).
- Exact sandbox column set (from sandbox `information_schema.columns`).
- Deltas: columns-only-in-prod, columns-only-in-sandbox,
  type-incompatible columns, constraint-only-in-prod,
  constraint-only-in-sandbox.
- Policy deltas: policies-only-in-prod vs policies-only-in-sandbox vs
  policy-body-diffs.
- Trigger deltas: triggers-only-in-prod (should be 0 in the expected
  case; non-zero means owner-authored).

### 5.3 Expected result

Per `openapi-diff.json` and `schema-diff-2027-01-02.md` §4: the 12
prod tables are **shape-identical** to the sandbox, with only
PostgREST format-tag cosmetics. The expected Phase 2 result is
therefore:

- `subscriptions`: 0-column structural diff. Prod holds the
  **0003-shape** (`id uuid PK + owner_id text + provider text + …`).
  Migration 0001's `CREATE TABLE IF NOT EXISTS subscriptions` with the
  legacy shape (`user_id uuid PK + plan_id enum`) is a **silent
  no-op** because of IF NOT EXISTS — the prod 0003-shape is preserved.
  **But:** defect D-PR-SCHEMA-3 in
  `docs/production-readiness/CONSOLIDATED-REPORT-2027-01-02.md`
  warns that any downstream code relying on the legacy shape becomes
  a runtime landmine. This hazard is orthogonal to the reconciliation
  — it is an application-layer defect that Phase 3's strategy for
  `subscriptions` must not worsen.
- The other 11 tables: 0-column structural diff. Cosmetic-only
  format-tag diffs.

If Phase 1 reports ANY columns-only-in-prod, the reconciliation plan
in Phase 3 must be re-drafted to preserve those columns. Under D1-B
they may not be silently dropped.

---

## 6. Phase 3 — Per-table preservation strategy (plan only)

**Authority required before starting:** Phase 2 deliverable exists.
**Deliverable:** a per-table strategy choice (by the owner), plus a
draft reconciliation migration that is **not applied** until Phase 4.

### 6.1 Strategy options

The four options defined by the owner:

- **Preserve as-is.** Do not touch the prod table. NX source uses a
  different name for its equivalent (e.g. `nx_subscriptions`) or the
  NX migration is marked "declared applied" without re-running the
  DDL. Zero-risk; requires the NX source to not collide with the
  legacy name. Migration 0001's `create table if not exists
  subscriptions` (D-PR-SCHEMA-3 hazard) must be explicitly addressed
  in the NX source layer — the simplest path is to change 0001 to
  not create `subscriptions` at all, since 0003 does the real create.
- **Rename before migrate.** `ALTER TABLE <t> RENAME TO legacy_<t>`.
  Atomicity requirement: the rename must be paired with a
  `CREATE OR REPLACE FUNCTION public.derive_entitlement_for_owner`
  and a `CREATE TRIGGER subscriptions_derive_entitlement` reattach in
  the SAME transaction if the renamed table is `subscriptions` or
  `entitlements` — see §4.2.
- **Copy-then-rebuild.** `CREATE SCHEMA IF NOT EXISTS legacy;
  CREATE TABLE legacy.<t> AS SELECT * FROM public.<t>;` and then the
  NX migration can drop the original at a later, separately
  authorised window. Preserves every row in a clearly labelled
  schema. Highest overhead but also the most historically faithful.
- **Deliberately destructive.** Explicit data loss with owner
  acknowledgement. **NOT authorised under D1-B. Not recommended
  anywhere in this plan.**

### 6.2 Per-table recommendation

Ordered by reconciliation risk, highest first.

| # | Table | Recommended strategy | Reasoning |
|---|-------|----------------------|-----------|
| 1 | `subscriptions` | **Copy-then-rebuild** (to `legacy.subscriptions`) + preserve current prod table as-is for the initial window | This table is the single highest-risk object in the reconciliation. It is read by `derive_entitlement_for_owner` (§4.1). It is the target of `DROP TABLE IF EXISTS subscriptions CASCADE` in `0003_vault.sql:98` — `schema-diff-2027-01-02.md` §3 flags this as the one load-bearing destructive statement. Copy-to-`legacy.subscriptions` preserves row history behind a clearly separate name; the original stays in place under D1-B. If the owner later chooses to rename the original, the atomicity requirement in §4.2 kicks in. |
| 2 | `entitlements` | **Copy-then-rebuild** (to `legacy.entitlements`) + preserve current prod table as-is | Written by `derive_entitlement_for_owner` (§4.1). Holds derived state — in principle regenerable from `subscriptions`, but regeneration is an irreversible cutover that D1-B does not authorise. Copy-to-legacy preserves the derivation history. |
| 3 | `purchases` | **Copy-then-rebuild** (to `legacy.purchases`) + preserve original | "Preserve subscriptions and billing history" in D1-B explicitly covers `purchases` (the row-level ledger of money-in events, per `0004_universal_billing.sql:42-66`). Copy-to-legacy is the only option that cannot lose a receipt row. |
| 4 | `billing_events` | **Copy-then-rebuild** (to `legacy.billing_events`) + preserve original | Same reasoning as `purchases`; this is the raw provider-event stream (`0003_vault.sql:120`). History must not be lost. |
| 5 | `entitlement_grants` | **Copy-then-rebuild** (to `legacy.entitlement_grants`) + preserve original | Links purchases → entitlements (`0004_universal_billing.sql:86`). Losing it breaks the audit trail from money-in to access-granted. Copy-to-legacy is the correct strategy. |
| 6 | `customers` | **Preserve as-is** | `0004:25`. The NX source layer does not clash (no post-0004 migration drops or renames `customers`). No downstream logic reads the NX-application flow from this table yet. Low risk to leave untouched. |
| 7 | `policy_acceptances` | **Preserve as-is** | Legal-consent log (`0004:67`). Shape-identical to sandbox; no NX migration rewrites it. Preserve intact. |
| 8 | `vault_items` | **Preserve as-is** | `0003:38`. No NX migration rewrites it. Vault media is referenced by the `vault-media` storage bucket, which is itself preserved. No rename gain. |
| 9 | `vault_auth` | **Preserve as-is** | `0003:60`. PIN / recovery material. Must not be rebuilt or renamed unless the NX app source is also refactored to read the new name — out of scope for reconciliation. |
| 10 | `vault_quotas` | **Preserve as-is** | `0003:81`. Per-user counts; regenerable in principle but D1-B forbids automatic drop. Preserve. |
| 11 | `door_knocker_campaigns` | **Preserve as-is** | `0005:47`. Door-knocker feature; no NX migration modifies. Preserve. |
| 12 | `door_knocker_deliveries` | **Preserve as-is** | `0005:113`. Same. Preserve. |

**Summary counts (deliverable item b):**

- Preserve as-is: **7** (`customers`, `policy_acceptances`,
  `vault_items`, `vault_auth`, `vault_quotas`, `door_knocker_campaigns`,
  `door_knocker_deliveries`).
- Rename: **0**. The rename strategy is not recommended for any of the
  12 tables in the initial reconciliation window. Rename would force
  an atomic RPC + trigger rewrite (§4.2) without yielding any data
  safety advantage over copy-to-legacy.
- Copy-and-rebuild (preserve original + copy snapshot to
  `legacy.*` schema): **5** (`subscriptions`, `entitlements`,
  `purchases`, `billing_events`, `entitlement_grants`).
- Deliberately destructive: **0** (explicitly not recommended
  anywhere, per D1-B).

Note: "copy-and-rebuild" under D1-B's conditional phrasing means
"copy to `legacy.*` while leaving the original in place for the
initial window". The subsequent drop of the original is a separate
Phase 4 owner decision and is not authorised by this plan.

### 6.3 Single highest-risk table to get wrong

**`public.subscriptions`.** Reasoning (deliverable item c):

1. It is the one prod table that migration 0003 explicitly
   `DROP TABLE IF EXISTS … CASCADE`s (`0003_vault.sql:98`;
   `schema-diff-2027-01-02.md` §3). Any reconciliation mis-step here
   has the largest blast radius of any single statement in the 0001-0060
   series.
2. It is read by the one live prod RPC
   `derive_entitlement_for_owner` (§4). A rename or drop without the
   atomicity guarantee in §4.2 breaks entitlement derivation
   instantly.
3. It carries the `subscriptions_derive_entitlement` trigger
   (`0003_vault.sql:290`), which regenerates `entitlements` on every
   row change. A rename without reattaching the trigger silently
   breaks the business-plan gating.
4. Its row count is currently **unknown** (`42501` under the revoked
   posture). The 0003-sealed "no live subscriptions until Stripe
   wired" assumption has never been verified against prod data. A
   wrong assumption here is the difference between "no rows lost" and
   "every paying customer's subscription row dropped".
5. Migration 0001 also tries to create a `subscriptions` table with
   the **incompatible legacy shape** (D-PR-SCHEMA-3). Even the
   preserve-as-is strategy must navigate the 0001 ↔ 0003 contradiction
   at the NX-source layer.

### 6.4 Sketch of the reconciliation migration (not applied)

The following is a shape-sketch for a future
`migrations/00XX_reconciliation.sql`. **It is not authored as a real
file by this plan, and is not applied.**

```sql
-- NON-AUTHORITATIVE SKETCH. DO NOT APPLY.
-- Intended effect: snapshot five history tables to legacy.* while
-- leaving the originals intact. Leaves derive_entitlement_for_owner
-- untouched. Idempotent. Does not modify grants.

begin;

create schema if not exists legacy;

-- Five copy-then-preserve statements.
create table if not exists legacy.subscriptions      as select * from public.subscriptions      with no data;
create table if not exists legacy.entitlements       as select * from public.entitlements       with no data;
create table if not exists legacy.purchases          as select * from public.purchases          with no data;
create table if not exists legacy.billing_events     as select * from public.billing_events     with no data;
create table if not exists legacy.entitlement_grants as select * from public.entitlement_grants with no data;

-- Now actually load the rows (separate step so the structure can be
-- verified before any row movement).
insert into legacy.subscriptions      select * from public.subscriptions      on conflict do nothing;
insert into legacy.entitlements       select * from public.entitlements       on conflict do nothing;
insert into legacy.purchases          select * from public.purchases          on conflict do nothing;
insert into legacy.billing_events     select * from public.billing_events     on conflict do nothing;
insert into legacy.entitlement_grants select * from public.entitlement_grants on conflict do nothing;

-- Verify equal row counts before commit.
do $$
declare
  n_public  bigint;
  n_legacy  bigint;
begin
  foreach t in array array['subscriptions','entitlements','purchases',
                            'billing_events','entitlement_grants']
  loop
    execute format('select count(*) from public.%I', t) into n_public;
    execute format('select count(*) from legacy.%I', t) into n_legacy;
    if n_public <> n_legacy then
      raise exception 'Row count mismatch on %: public=% legacy=%',
        t, n_public, n_legacy;
    end if;
  end loop;
end $$;

commit;
```

This sketch has **no DROP statements**, **no GRANT/REVOKE
statements**, **no changes to `derive_entitlement_for_owner`**, and
**no changes to the trigger**. It is the minimal interpretation of
D1-B's snapshot requirement. Drafting a real `00XX_reconciliation.sql`
from this sketch is a Phase 3 deliverable, owner-gated. Applying it
is a Phase 4 deliverable, separately owner-gated.

---

## 7. Phase 4 — Authorised apply (blocked)

**Authority required before starting:** explicit owner authorisation
after Phase 3 completes. Phase 4 is BLOCKED by this plan.

### 7.1 Mandatory pre-apply steps

1. **Supabase PITR snapshot.** The Supabase project
   `yhjbhovxzjpfsdktqenb` must have point-in-time recovery enabled.
   The snapshot must be captured within 30 minutes of the apply
   window. If PITR is not on the active plan at that time, Phase 4 is
   blocked until it is.
2. **Phase 1 re-verification of row counts.** The numbers captured in
   Phase 1 must be re-run within 30 minutes of the apply window. Any
   mismatch against the original Phase 1 numbers means the database
   has drifted and the apply is aborted.
3. **Sandbox dry-run on identical data.** The reconciliation migration
   (authored in Phase 3) must first have been applied against a
   sandbox image rehydrated from the Phase 1 row dumps. Zero errors.
4. **Grant-posture verification.** The paired REVOKE from Phase 1 (if
   O-LEG-1-A or -B was used) must be confirmed still in effect.
5. **Atomicity confirmation.** If Phase 3 chose any rename strategy,
   §4.2's atomicity requirement must be explicitly acknowledged by
   the owner in writing.

### 7.2 The apply window

- Owner executes the Phase 3 reconciliation migration against
  `yhjbhovxzjpfsdktqenb` via the Supabase SQL editor.
- Every statement is executed inside a single explicit transaction.
- Immediately after COMMIT: run the Phase 1 inventory queries again
  against both `public.*` and `legacy.*` schemas. Expected result:
  `public.*` row counts unchanged; `legacy.*` row counts match
  `public.*`.
- If mismatch: ROLLBACK is not available post-COMMIT, so the only
  recovery is Supabase PITR to the pre-apply snapshot.

### 7.3 Rollback window + trigger criteria

- **Rollback window:** 60 minutes after COMMIT.
- **Rollback trigger criteria (any of):**
  - `legacy.*` row count differs from `public.*` row count for any of
    the 5 copied tables.
  - `derive_entitlement_for_owner` returns `42P01 relation does not
    exist` on any call.
  - `subscriptions_derive_entitlement` trigger silently fails to fire
    on an INSERT into `public.subscriptions`.
  - Any user-facing surface that depends on `entitlements` returns
    stale or empty tier data.
- **Rollback mechanism:** Supabase PITR to the pre-apply snapshot.
  There is no DDL-level rollback because the reconciliation sketch
  contains no destructive statement — under the recommended plan, the
  "rollback" is to leave `public.*` alone and DROP the
  `legacy.*` snapshot tables with `DROP SCHEMA legacy CASCADE`.

### 7.4 Phase 4 authorisation

**BLOCKED. Phase 4 requires a separate, explicit owner authorisation
post-Phase-3. This plan does not authorise Phase 4.**

---

## 8. Owner decisions surfaced by this plan

Exactly three decisions are blocking.

| ID | Decision | Default | Options |
|----|----------|---------|---------|
| O-LEG-1 | Restore observability on the 12 legacy tables in prod | None; currently blocked by the `42501` revoke | A: Owner runs `GRANT SELECT` manually via Supabase SQL editor, then paired `REVOKE`. B: Time-boxed maintenance window with automatic `REVOKE`. C: `pg_dump --schema-only --no-owner --no-privileges` via Postgres direct connection — no grant change, answers §3.3.2-§3.3.9 but not row counts. D: Defer — accept zero observability, leaving D1-B unsatisfiable. |
| O-LEG-2 | Whether to preserve legacy `subscriptions` as a separate table or rename it | Preserve-as-is + copy-to-`legacy.subscriptions` (per §6.2) | A: Preserve-as-is + copy-to-`legacy.subscriptions` (recommended). B: Rename `public.subscriptions → public.legacy_subscriptions`, reattach `derive_entitlement_for_owner` + `subscriptions_derive_entitlement` trigger atomically (forced by §4.2). C: Copy-to-`legacy.subscriptions` + rename `public.subscriptions → public.legacy_subscriptions` in the same transaction (most ambitious; also forces §4.2 atomicity). D: Do nothing, leave `subscriptions` permanently in public — implies D2-C (the legacy tables stay forever). |
| O-LEG-3 | Whether a reconciliation window is planned at all | Undecided | A: Yes — schedule Phase 4. B: No — adopt D2-C permanently; the 12 legacy tables stay in place forever, new NX product surfaces live alongside them with different names. C: Defer indefinitely — revisit at next readiness review. |

---

## 9. What this plan does NOT do

Restated because D1-B makes the negative space important:

- **No prod write.** No `GRANT`, `REVOKE`, `CREATE`, `ALTER`, `DROP`,
  `INSERT`, `UPDATE`, `DELETE`, `TRUNCATE`, `COMMENT` against prod.
- **No migration applied.** Not 0001-0060, not a new 00XX. Migration
  authoring itself (Phase 3) is gated on Phase 2 output and owner
  approval of the per-table strategies in §6.2.
- **No change to the revoked-grant posture.** The owner's D5-C
  ("service_role remains revoked") is preserved by this plan. Any
  temporary window for Phase 1 observability is opened and closed by
  the owner within the same session.
- **No destructive step anywhere.** No `DROP TABLE`, no `TRUNCATE`,
  no `DELETE` of production rows. The recommended Phase 3 sketch
  contains only `CREATE SCHEMA`, `CREATE TABLE`, `INSERT`, and
  row-count assertions.
- **No recommendation of the "deliberately destructive" option for
  any of the 12 tables.**
- **No "apply" trigger.** Phase 4 is explicitly blocked by this
  document. Phase 4 requires a separate owner authorisation after
  Phase 3 is complete.
- **No production migration ledger change.** This plan does not
  "declare" any migration as applied or not applied against prod.
  `nex_migration_log` is still absent in prod and this plan does not
  propose creating it.

## 10. Sealed stops preserved

Per `D:/nx/CLAUDE.md` and
`C:/Users/Victus/.claude/CLAUDE.md` § canonical NX repository rule:

- Production migration apply: **owner-authorised only.**
- Production schema / record / grant / policy / function change:
  **owner-authorised only.**
- Deploy, commit, push, enable paid services, change prod storage:
  **owner-authorised only.**
- Canonical prod Supabase project ref remains
  `yhjbhovxzjpfsdktqenb` (sealed 2026-12-26). No new project is
  proposed.

---

## 11. Cross-references

- `docs/artefacts/production-readiness/prod-probe.json` — the
  primary evidence that the 12 tables are present and all 12 return
  `42501`.
- `docs/artefacts/production-readiness/openapi-diff.json` — confirms
  the 12 tables are shape-identical to sandbox except for PostgREST
  format-tag cosmetics.
- `docs/production-readiness/baseline-2027-01-02.md` — session
  baseline.
- `docs/production-readiness/schema-diff-2027-01-02.md` — the
  per-migration classification and §3 deep-dive on 0003's DROP
  CASCADE.
- `docs/production-readiness/CONSOLIDATED-REPORT-2027-01-02.md` —
  Decision 1 = B framing, defects D-PR-SCHEMA-1/2/3/4, D-PR-GRANT-1.
- `docs/production-readiness/rpc-security-review-2027-01-02.md` —
  risk profile of `derive_entitlement_for_owner` (RISK-MEDIUM).
- `migrations/0001_init.sql:66` — legacy `subscriptions` shape.
- `migrations/0003_vault.sql:98` — `DROP TABLE IF EXISTS subscriptions
  CASCADE`, the single load-bearing destructive statement.
- `migrations/0003_vault.sql:290` — `subscriptions_derive_entitlement`
  trigger (atomicity concern).
- `migrations/0004_universal_billing.sql:42-66` — `purchases` shape.
- `migrations/0005_door_knocker_campaigns.sql` — door-knocker tables.
- `migrations/0045_grant_fix.sql` — the migration whose purpose is to
  re-GRANT service_role; NOT proposed by this plan for apply (see
  Decision 5 in CONSOLIDATED-REPORT-2027-01-02.md).
- `migrations/0060_rpc_search_path_extensions.sql` — sandbox patch
  for the RPC's search_path.

---

*End of plan. Next step: owner selects O-LEG-1 (observability
method). Phase 1 cannot begin until O-LEG-1 is resolved.*
