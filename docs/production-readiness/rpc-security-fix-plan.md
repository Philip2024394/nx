# NX RPC security fix plan — the two RISK-MEDIUM RPCs

Companion to `docs/production-readiness/rpc-security-review-2027-01-02.md`.

- Date: 2027-01-02
- Scope: the two RISK-MEDIUM RPCs flagged in §1 of the review.
  - `derive_entitlement_for_owner(p_owner text)` — LIVE in prod
    (`yhjbhovxzjpfsdktqenb`).
  - `mark_overdue_work_orders(p_now timestamptz)` — sandbox only;
    becomes reachable the moment 0021 is applied to prod.
- Mode: read-only planning. No database state was mutated. No
  migration file was authored under `migrations/`. No commit.
- Outcome: this document is a patch SKETCH plus a coordinated-change
  analysis. Production apply remains owner-authorised only.

---

## 0. Executive summary

| RPC | Fix in isolation? | Why |
|-----|-------------------|-----|
| `derive_entitlement_for_owner(text)` | **YES** — non-breaking server-side hardening only | No NX `src/` caller exists today. The only in-database caller is the `trg_subscriptions_derive` trigger that passes `new.owner_id` (0003:284). An Option-B REVOKE belt + an Option-A clamp added via an *overloaded* signature (`text` kept, new `uuid` variant preferred) are both transparent to the one trigger call and to the one prod service-role surface. |
| `mark_overdue_work_orders(timestamptz)` | **YES** — non-breaking server-side hardening only | Zero callers in `src/`, `scripts/`, or any in-database trigger. The RPC is documented as a scheduled sweep but the scheduler is not yet wired (no pg_cron entry, no `/api/cron/...` route). Clamp + role-belt + REVOKE have no consumer to break. |

Neither fix requires a coordinated NX app change. Both can ship as a
single additive migration with a paired rollback.

One additional RPC noticed during this review that the original report
did **not** flag as RISK-MEDIUM but arguably should be reconsidered:
`trg_subscriptions_derive()` (0003:279-287). See §7.

---

## 1. `derive_entitlement_for_owner(p_owner text)`

### 1.1 Current definition — verbatim

Sandbox (`supabase_db_nx`) deployed definition, fetched via
`pg_get_functiondef()`:

```
CREATE OR REPLACE FUNCTION public.derive_entitlement_for_owner(p_owner text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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

  if rec is null then
    v_tier  := 'free';
    v_state := 'active';
  elsif rec.status in ('active', 'trialing')
        and rec.current_period_end is not null
        and rec.current_period_end > now() then
    v_tier  := 'business';
    v_state := 'active';
  elsif rec.expired_at is not null
        and now() - rec.expired_at < interval '30 days' then
    v_tier        := 'business';
    v_state       := 'grace';
    v_grace_until := rec.expired_at + interval '30 days';
  elsif rec.expired_at is not null
        and now() - rec.expired_at >= interval '30 days' then
    v_tier  := 'business';
    v_state := 'locked';
  else
    v_tier  := 'free';
    v_state := 'active';
  end if;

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

Source migration: `D:\nx\migrations\0003_vault.sql:228-277`.

### 1.2 Intended behaviour

Derives the current entitlement state (`free|business` × `active|
grace|locked`) from the latest `subscriptions` row for one owner and
UPSERTs it into `entitlements`. Intended use:

1. **Trigger-driven** (primary path, wired today): the AFTER INSERT OR
   UPDATE trigger `subscriptions_derive_entitlement` on `subscriptions`
   fires `trg_subscriptions_derive()` which calls
   `derive_entitlement_for_owner(new.owner_id)`
   (`D:\nx\migrations\0003_vault.sql:279-292`). `new.owner_id` is
   whoever owns the subscription row that was just written — by
   construction it is the same owner whose entitlement is being
   derived, so no caller-identity spoofing is possible via the
   trigger.
2. **Direct RPC** (secondary path, not wired today): the NX server
   could invoke the RPC directly under `service_role` to force a
   recomputation. `docs/artefacts/production-readiness/prod-probe.json`
   confirms the function name appears in the prod PostgREST schema
   cache (probe line 265-267 — returns PGRST202 for the default
   empty-body invocation, but the endpoint IS advertised in the
   OpenAPI document).

### 1.3 Current grant state (sandbox evidence)

```
SELECT proname, has_function_privilege('anon', oid, 'EXECUTE') anon,
       has_function_privilege('authenticated', oid, 'EXECUTE') auth,
       has_function_privilege('service_role', oid, 'EXECUTE') svc,
       has_function_privilege('public', oid, 'EXECUTE') pub
  FROM pg_proc WHERE proname='derive_entitlement_for_owner';
-- derive_entitlement_for_owner | f | f | t | f
```

```
SELECT grantee, privilege_type FROM information_schema.routine_privileges
 WHERE routine_name='derive_entitlement_for_owner';
-- postgres     | EXECUTE
-- service_role | EXECUTE
```

Posture after 0044:

- PUBLIC / anon / authenticated EXECUTE revoked
  (`D:\nx\migrations\0044_privilege_hardening.sql:46-49`).
- `service_role` is the sole client-reachable grantee.

### 1.4 Threat model

What the attacker controls:

- **Over the wire** — nothing, post-0044. Anon and authenticated keys
  cannot invoke this RPC. Layer-1 privilege-denied fires before RLS.
- **Over the service-role boundary** — the `p_owner` string
  unconditionally. The NX server is the only principal with the key,
  so the threat is **server-bug or compromised server secret**, not a
  client-directly-callable vulnerability.

What the attacker wants:

- Flip the entitlement row of owner `X` (a different owner than the
  attacker controls) from `business/active` to `free/active`,
  `business/grace`, or `business/locked`, depending on what
  subscriptions row currently exists for `X`. This is a
  **denial-of-service primitive** (the victim temporarily loses
  paid-tier access until the next subscriptions-row write refires
  the derivation trigger and self-heals).

What the RPC lets them do today:

- If a server bug ever routes an unauthenticated / wrong-session
  `p_owner` into this RPC, the victim's entitlement is overwritten
  with whatever that victim's latest `subscriptions` row implies. It
  is NOT an escalation primitive (the function recomputes from the
  victim's own history, not the attacker's).
- Pre-0044, when default EXECUTE was PUBLIC, this was directly
  callable from an anon key — a plain `POST
  /rest/v1/rpc/derive_entitlement_for_owner` with any `p_owner`
  would have been accepted. 0044 closed that hole at the privilege
  layer, not at the function-body layer. The function body still
  trusts its argument.

Prod-specific nuance (2027-01-02):

- `docs/production-readiness/rpc-security-review-2027-01-02.md:286-310`
  confirms prod has the 0044 privilege hardening; the anon probe in
  `prod-probe.json:265-267` fails with PGRST202 (signature mismatch)
  rather than 401/403, which means the function IS listed in the
  OpenAPI but the anon role cannot EXECUTE it. That is the desired
  end state. The defence-in-depth fix below closes the argument-trust
  gap that would re-open the risk if anon/authenticated EXECUTE were
  ever re-granted by mistake.

### 1.5 Proposed fix

Belt + braces — Option C from the brief.

**Braces (function-body clamp)** — add a new overload
`derive_entitlement_for_owner(p_owner_user_id uuid)` that resolves
`p_owner` from `current_nex_user_id()` AND asserts
`p_owner_user_id = current_nex_user_id()`. The text-keyed legacy
variant stays for the trigger path and gains an explicit `service_role`
role-belt check. This is additive: existing callers keep working.

**Belt (grant lockdown)** — re-assert REVOKE on PUBLIC, anon,
authenticated for both overloads, and explicitly REVOKE from
`PUBLIC` at creation time inside the migration. 0044 already does
this for the existing text signature; the new uuid overload needs
its own REVOKE row.

Sketch — NOT to be applied by this document:

```sql
-- NEW uuid overload — preferred entry point for any future direct
-- invocation from the NX server. Not called by the trigger.
create or replace function derive_entitlement_for_owner(
  p_owner_user_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_claim_role text := coalesce(
    current_setting('request.jwt.claims', true)::jsonb ->> 'role',
    'postgres'
  );
  v_session_uid uuid := current_nex_user_id();
  v_owner_text text;
begin
  -- Role belt: only service_role or postgres may invoke the uuid
  -- form. `postgres` is retained so the trigger path continues to
  -- work if a future refactor routes through this overload.
  if v_claim_role not in ('service_role', 'postgres') then
    raise exception 'forbidden_role'
      using errcode = '42501', hint = 'service_role required';
  end if;

  -- Identity clamp: if the request carries a NexUser session, the
  -- argument MUST match it. service_role bypasses this check because
  -- the server has already resolved identity; it passes through the
  -- resolved uuid in p_owner_user_id.
  if v_session_uid is not null
     and v_session_uid <> p_owner_user_id then
    raise exception 'owner_mismatch'
      using errcode = '42501',
            hint = 'p_owner_user_id must equal session nex.user_id';
  end if;

  v_owner_text := p_owner_user_id::text;
  perform derive_entitlement_for_owner(v_owner_text);
end;
$$;

-- LEGACY text signature — KEPT for trigger compatibility, hardened
-- with an explicit service_role/postgres role belt at entry.
create or replace function derive_entitlement_for_owner(
  p_owner text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_claim_role text := coalesce(
    current_setting('request.jwt.claims', true)::jsonb ->> 'role',
    'postgres'
  );
  rec           record;
  v_tier        text := 'free';
  v_state       text := 'active';
  v_grace_until timestamptz;
begin
  if v_claim_role not in ('service_role', 'postgres') then
    raise exception 'forbidden_role'
      using errcode = '42501', hint = 'service_role required';
  end if;

  -- body verbatim from 0003:240-276 — unchanged.
  select status, current_period_end, expired_at
    into rec
    from subscriptions
   where owner_id = p_owner
   order by updated_at desc
   limit 1;

  if rec is null then
    v_tier  := 'free'; v_state := 'active';
  elsif rec.status in ('active','trialing')
        and rec.current_period_end is not null
        and rec.current_period_end > now() then
    v_tier  := 'business'; v_state := 'active';
  elsif rec.expired_at is not null
        and now() - rec.expired_at < interval '30 days' then
    v_tier        := 'business'; v_state := 'grace';
    v_grace_until := rec.expired_at + interval '30 days';
  elsif rec.expired_at is not null
        and now() - rec.expired_at >= interval '30 days' then
    v_tier  := 'business'; v_state := 'locked';
  else
    v_tier  := 'free'; v_state := 'active';
  end if;

  insert into entitlements
         (owner_id, tier, state, grace_until, updated_at)
    values (p_owner, v_tier, v_state, v_grace_until, now())
    on conflict (owner_id) do update
       set tier=excluded.tier, state=excluded.state,
           grace_until=excluded.grace_until, updated_at=now();
end;
$$;

revoke execute on function
  derive_entitlement_for_owner(uuid) from public, anon, authenticated;
grant  execute on function
  derive_entitlement_for_owner(uuid) to   service_role;

revoke execute on function
  derive_entitlement_for_owner(text) from public, anon, authenticated;
grant  execute on function
  derive_entitlement_for_owner(text) to   service_role;
```

Why this shape:

- **Role belt** using `request.jwt.claims->>'role'` copies the
  defence-in-depth pattern from `hq_send_as_managed`
  (`D:\nx\migrations\0042_hq_send_as_managed.sql:70-82`). This raises
  inside the function even if a future regression re-grants EXECUTE
  to authenticated by mistake.
- **Identity clamp** uses `current_nex_user_id()` (the same helper
  that all NX RLS policies trust — `0022_rls_hire_and_work_orders.sql
  :27-43`). This means the clamp fires only when the NX server has
  stamped a NexUser session on the connection; it does NOT break the
  trigger-fed legacy call path, which runs without a NexUser session.
- **Text overload kept** because `trg_subscriptions_derive` passes
  `new.owner_id` which is typed `text` on the `subscriptions` table
  (per 0003). Changing the trigger's argument type would require
  editing 0003 — out of scope for an additive security fix.

### 1.6 Migration file sketch

Proposed filename: `migrations/0062_rpc_security_fixes.sql` (0061 is
already taken by `0061_city_category_mismatch_reviews.sql`).

Proposed rollback filename: `migrations/0062_rpc_security_fixes_rollback.sql`.

Structure of `0062_rpc_security_fixes.sql`:

1. Header block (purpose, authorisation, ADR link if applicable).
2. `create or replace function derive_entitlement_for_owner(uuid)` —
   verbatim from §1.5 sketch.
3. `create or replace function derive_entitlement_for_owner(text)` —
   verbatim from §1.5 sketch (body unchanged from 0003 except for
   role-belt prologue).
4. `revoke ... grant ...` rows for both overloads (4 revoke + 2 grant).
5. `create or replace function mark_overdue_work_orders(timestamptz)`
   — see §2.5.
6. `revoke ... grant ...` rows for that RPC.
7. `comment on function ...` blocks documenting the role belts.

Rollback `0062_rpc_security_fixes_rollback.sql`:

1. `drop function if exists derive_entitlement_for_owner(uuid);` — the
   uuid overload did not exist pre-0062.
2. `create or replace function derive_entitlement_for_owner(text)` —
   restores the pre-0062 body (i.e. the `0003_vault.sql:228-277`
   version verbatim, without the role-belt prologue).
3. `create or replace function mark_overdue_work_orders(timestamptz)`
   — restores the pre-0062 body (i.e. the `0021_rpc_work_orders.sql
   :789-820` version verbatim).
4. Re-REVOKE / re-GRANT rows identical to 0044.

The rollback must not drop the text overload — doing so would break
the `trg_subscriptions_derive` trigger that has been in prod since 0003.

### 1.7 Production-apply caveat

**This RPC is LIVE in prod today** (`yhjbhovxzjpfsdktqenb`). Any change
to its `text` signature is observable in prod. The specific
compatibility ledger:

- **In-database caller**: `trg_subscriptions_derive()` at
  `D:\nx\migrations\0003_vault.sql:284` passes
  `new.owner_id text` — the proposed §1.5 text body accepts the same
  argument and returns the same `void` type. The role belt accepts
  `postgres` (trigger runs as owner `postgres` per 0003:231 `SECURITY
  DEFINER`). **Trigger continues to work.**
- **NX `src/` callers**: `grep -rn "derive_entitlement" D:\nx\src` —
  **zero matches**. Verified 2027-01-02. The NX app does not invoke
  this RPC directly; all entitlement writes flow through the trigger.
- **Script callers**: `scripts/production-readiness/prod-probe.mjs
  :100` names the RPC in the enumeration list for the prod-OpenAPI
  probe. It does not functionally invoke it — it just confirms the
  name appears in `?select=...` responses. **No impact from fix.**
- **Other app layers**: none found. Documentation references in
  `docs/` are descriptive, not programmatic.

Conclusion: **safe to apply in isolation, no coordinated NX `src/`
change required.** The fix is additive (new uuid overload) and
behaviour-preserving for the existing text path (same body + stricter
role check). Worst case at apply time: if a caller with a non-
service_role / non-postgres JWT ever hit this RPC — which the 0044
grant matrix already forbids — the fix would surface a `forbidden_role`
error instead of silently running. That is the intended behaviour.

### 1.8 Testing plan

Mirror the `rls-harness.mjs` style
(`D:\nx\scripts\production-readiness\rls-harness.mjs:36-60`) — probe
the RPC under each role in a transaction that rolls back, never touches
prod. Proposed test file: `scripts/production-readiness/rpc-security-harness.mjs`.

| Test | Setup | Expectation |
|------|-------|-------------|
| T1 | `set local role service_role;` + `rpc derive_entitlement_for_owner('owner-a')` | SUCCESS — entitlement row for `owner-a` upserted. |
| T2 | `set local role anon;` + `rpc derive_entitlement_for_owner('owner-a')` | FAIL with `42501` at the GRANT layer (anon has no EXECUTE). |
| T3 | `set local role authenticated;` + `rpc derive_entitlement_for_owner('owner-a')` | FAIL with `42501` at the GRANT layer (authenticated has no EXECUTE). |
| T4 | `begin; grant execute on function ...(text) to authenticated; set local role authenticated; rpc ...` | FAIL with `forbidden_role` at the role-belt layer. Proves the belt catches the hole if 0044 ever regresses. `rollback;` reverts the grant. |
| T5 | `set local role service_role;` + `rpc derive_entitlement_for_owner('<uuid-b>'::uuid)` with `set local "nex.user_id" = '<uuid-a>'` | FAIL with `owner_mismatch` — identity clamp fires because the session NexUser does NOT match the argument. |
| T6 | `set local role service_role;` + `rpc derive_entitlement_for_owner('<uuid-a>'::uuid)` with `set local "nex.user_id" = '<uuid-a>'` | SUCCESS — identity clamp satisfied. |
| T7 | `insert into subscriptions (owner_id, status, current_period_end) values ('owner-a','active', now() + '1 day')` | Trigger `subscriptions_derive_entitlement` fires. Assert `select tier,state from entitlements where owner_id='owner-a'` returns `business,active`. Proves the trigger path still works after the role belt is added. |

All seven assertions must pass before `0062` is proposed for prod
apply.

---

## 2. `mark_overdue_work_orders(p_now timestamptz)`

### 2.1 Current definition — verbatim

Sandbox deployed definition:

```
CREATE OR REPLACE FUNCTION public.mark_overdue_work_orders(
    p_now timestamp with time zone DEFAULT now())
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_count int := 0;
  r record;
begin
  for r in
    select id, creator_user_id
      from work_orders
     where status = 'in_progress'
       and deadline_at < p_now
     for update skip locked
  loop
    update work_orders
       set status = 'overdue_awaiting_response'
     where id = r.id;

    perform _wo_emit_event(r.id, 'deadline_passed',
      null, null, null, null, null, null,
      jsonb_build_object('observed_at', p_now));

    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$function$
```

Source migration: `D:\nx\migrations\0021_rpc_work_orders.sql:789-820`.

### 2.2 Intended behaviour

Scheduled sweep that transitions every `in_progress` work-order past
its `deadline_at` into `overdue_awaiting_response`, and emits a
`deadline_passed` timeline event per row via `_wo_emit_event`
(`0021:812-814`). `for update skip locked` (0021:806) ensures the
sweep is concurrency-safe. Idempotent: rows already promoted out of
`in_progress` are not re-swept.

`WORK-ORDER-SYSTEM.md:578-627` documents the design intent: run on
a schedule (pg_cron preferred, on-demand at page-read acceptable in
v1), always under a server role.

### 2.3 Current grant + caller state

```
SELECT proname, has_function_privilege('anon', oid, 'EXECUTE') anon,
       has_function_privilege('authenticated', oid, 'EXECUTE') auth,
       has_function_privilege('service_role', oid, 'EXECUTE') svc,
       has_function_privilege('public', oid, 'EXECUTE') pub
  FROM pg_proc WHERE proname='mark_overdue_work_orders';
-- mark_overdue_work_orders | f | f | t | f
```

```
SELECT grantee, privilege_type FROM information_schema.routine_privileges
 WHERE routine_name='mark_overdue_work_orders';
-- postgres     | EXECUTE
-- service_role | EXECUTE
```

Posture after 0044: PUBLIC / anon / authenticated EXECUTE revoked
(`D:\nx\migrations\0044_privilege_hardening.sql:88`).
Current prod state: not yet applied (0021 has not shipped to prod per
`docs/production-readiness/baseline-2027-01-02.md:29` — prod has only
`derive_entitlement_for_owner`).

Caller enumeration:

- `grep -rn "mark_overdue_work_orders\|markOverdue" D:\nx\src` — zero
  matches.
- `grep -rn "mark_overdue_work_orders\|markOverdue" D:\nx\scripts` —
  zero matches.
- No pg_cron entry: `0021_rpc_work_orders.sql` and all other 00NN
  migrations grep clean for `cron.schedule`.
- No HTTP route: no `app/api/**/overdue` or `app/api/cron/**` path
  exists under `D:\nx\src`.
- No in-database trigger references this RPC.

**Today there is no caller at all.** The RPC is inert machinery
awaiting a scheduler wiring.

### 2.4 Threat model

What the attacker controls:

- **Over the wire** — nothing, post-0044. anon/authenticated cannot
  EXECUTE.
- **Over a future HTTP endpoint** — if an NX route is ever wired as
  `GET /api/cron/work-orders-overdue?p_now=...` and either (a)
  forwards the `p_now` query param verbatim into the RPC, or (b)
  authenticates via a weak cron secret that leaks, the attacker could
  supply `p_now = 'infinity'::timestamptz` or any far-future value.

What the attacker wants:

- Flip every currently-`in_progress` work-order to
  `overdue_awaiting_response` in a single call, regardless of its real
  deadline. For each flipped row a `deadline_passed` timeline event
  is inserted. Downstream UI and the NX creator/customer state
  machines treat `overdue_awaiting_response` as a termination-track
  status — the victim creators lose their SLA window without actually
  breaching it.

What the RPC lets them do today:

- If the theoretical HTTP endpoint above exists and accepts an
  unclamped `p_now`, yes — they sweep the whole `in_progress`
  population in one call. The RPC does not cross-check `p_now`
  against `now()`.
- Today, no such endpoint exists, so the risk is purely latent.

### 2.5 Proposed fix

Three layers — no breaking change.

1. **Clamp `p_now` inside the function**: `p_now := least(p_now,
   now())`. This eliminates the "race the clock forward" primitive
   at the function-body layer regardless of what any future route
   does with client input. `now()` is transaction time, not wall
   clock, which is the semantically correct upper bound.
2. **Role belt**: same
   `current_setting('request.jwt.claims', true)::jsonb ->> 'role'`
   check used in §1.5 and in `hq_send_as_managed`. Accept only
   `service_role` and `postgres`.
3. **Re-assert REVOKE / GRANT**: the row is already in
   `0044:88`, but re-asserting in 0062 makes the fix audit-complete.

Sketch — NOT to be applied by this document:

```sql
create or replace function mark_overdue_work_orders(
  p_now timestamptz default now()
)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_claim_role text := coalesce(
    current_setting('request.jwt.claims', true)::jsonb ->> 'role',
    'postgres'
  );
  v_count int := 0;
  r record;
  v_now   timestamptz;
begin
  if v_claim_role not in ('service_role', 'postgres') then
    raise exception 'forbidden_role'
      using errcode = '42501', hint = 'service_role required';
  end if;

  -- Clamp: never trust the argument above transaction time.
  v_now := least(p_now, now());

  for r in
    select id, creator_user_id
      from work_orders
     where status = 'in_progress'
       and deadline_at < v_now
     for update skip locked
  loop
    update work_orders
       set status = 'overdue_awaiting_response'
     where id = r.id;

    perform _wo_emit_event(r.id, 'deadline_passed',
      null, null, null, null, null, null,
      jsonb_build_object('observed_at', v_now));

    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

revoke execute on function
  mark_overdue_work_orders(timestamptz) from public, anon, authenticated;
grant  execute on function
  mark_overdue_work_orders(timestamptz) to   service_role;
```

Semantic nuance: the clamp uses `least(p_now, now())`, NOT
`greatest`. The intent of the argument is "treat now as this
timestamp for testing" or "pass the scheduler's tick time". In either
case the argument is meaningful only when it is ≤ real `now()` (past-
or-present). Future timestamps are only ever hostile input.

A scheduler that wants to replay a missed tick still works — replay
is always in the past, so `least` leaves the argument alone.

### 2.6 Migration file sketch

Included in the same `0062_rpc_security_fixes.sql` as §1.6 —
co-locating both RISK-MEDIUM fixes keeps the apply/rollback coordinated
and matches the pattern established by `0044_privilege_hardening.sql`
which batches all function-privilege changes in one file.

### 2.7 Production-apply caveat

**Not yet live in prod.** 0021 ships the RPC and has not been applied
to prod (baseline-2027-01-02.md:29 — prod exposes only
`derive_entitlement_for_owner`). Therefore:

- No live-behaviour change to coordinate.
- The fix can ship as part of the 0001..0060 forward-apply sequence
  with 0062 appended, or as a standalone 0062 applied after the main
  series depending on the owner-authorised apply plan.
- Zero `src/` callers, zero `scripts/` callers, zero pg_cron entries
  means the fix is **safe to apply in isolation, no coordinated NX
  `src/` change required**.
- Before wiring a scheduler (pg_cron or HTTP cron route) the owner
  MUST be shown the two acceptance gates on 2.5: (a) the scheduler
  invokes with a `service_role` credential; (b) the scheduler does
  NOT forward untrusted input into `p_now`. Those are commercial-
  policy decisions, not in this document's scope.

### 2.8 Testing plan

Same harness as §1.8 (`scripts/production-readiness/rpc-security-harness.mjs`).

| Test | Setup | Expectation |
|------|-------|-------------|
| T8 | `set local role service_role;` + `rpc mark_overdue_work_orders(now())` | SUCCESS — returns `int` count of rows transitioned. |
| T9 | `set local role anon;` + `rpc mark_overdue_work_orders(now())` | FAIL at GRANT layer (`42501`). |
| T10 | `set local role authenticated;` + `rpc mark_overdue_work_orders(now())` | FAIL at GRANT layer. |
| T11 | `begin; grant execute on function ...(timestamptz) to authenticated; set local role authenticated; rpc ...` | FAIL with `forbidden_role` at the role-belt layer. `rollback;` reverts the grant. |
| T12 | Seed a `work_orders` row with `status='in_progress'`, `deadline_at = now() + '1 year'`. Call `mark_overdue_work_orders('infinity'::timestamptz)` under service_role. | SUCCESS but returns `0` (not 1). The clamp collapses `infinity` to `now()`, which is before the row's deadline, so the sweep does not touch it. Proves the clamp works. |
| T13 | Seed a `work_orders` row with `status='in_progress'`, `deadline_at = now() - '1 hour'`. Call `mark_overdue_work_orders(now())` under service_role. | SUCCESS, returns `1`. Row now `overdue_awaiting_response`. Proves the legitimate sweep path is unchanged. |
| T14 | Call `mark_overdue_work_orders(now() - '5 minutes')` under service_role. | SUCCESS. Clamp leaves past-timestamped argument alone. Proves replay-a-past-tick still works. |

All seven assertions must pass before `0062` is proposed for prod
apply.

---

## 3. Proposed migration file — summary

| File | Size (approx) | Purpose |
|------|---------------|---------|
| `migrations/0062_rpc_security_fixes.sql` | ~180 lines | Adds the uuid overload + role belts + clamp; re-asserts REVOKE / GRANT for both RPCs. |
| `migrations/0062_rpc_security_fixes_rollback.sql` | ~90 lines | Drops the uuid overload; restores the 0003 text body; restores the 0021 mark_overdue body; re-asserts 0044 grants. |
| `scripts/production-readiness/rpc-security-harness.mjs` | ~250 lines | 14-test harness in the `rls-harness.mjs` shape. Sandbox-only; never touches prod. |

None of these files are authored by this document. This is a plan.
Owner authorisation is required to convert the sketches to files and
to apply 0062 to any database.

---

## 4. Apply-order considerations

The owner-authorised prod apply plan (per
`docs/production-readiness/CONSOLIDATED-REPORT-2027-01-02.md`) is still
open. Two possible orderings for 0062:

- **Option 1 — bundle into the initial 0001..0060 forward apply.**
  0062 appends cleanly. Prod gains both RPCs simultaneously with
  belt + braces from day one. Preferred.
- **Option 2 — apply 0062 as an independent fix after the main
  series.** Acceptable if apply-window sequencing requires it.
  Between "main series applied" and "0062 applied" there is a
  ~minutes-to-hours window in which prod exposes the unhardened text
  signature of `derive_entitlement_for_owner` and the unclamped
  `mark_overdue_work_orders`. 0044's grant REVOKE keeps the risk
  within the "server bug or compromised service-role key" envelope
  the whole time, so the window is tolerable — but Option 1 is
  simpler.

---

## 5. Non-goals of this fix

- Not changing the `owner_id` column type on `subscriptions` /
  `entitlements` from `text` to `uuid`. That is a larger data-model
  change that would touch every entitlement read path. Out of scope.
- Not wiring the `mark_overdue_work_orders` scheduler. That is an
  owner decision (pg_cron vs HTTP cron vs on-demand) with commercial
  and operational implications. Out of scope.
- Not introducing `pg_temp` as the last search-path entry. §7.1 of
  the review flags this as a defensive-improvement candidate; it
  belongs in a separate themed migration, not here.

---

## 6. Evidence index

- Sandbox functiondefs — `docker exec supabase_db_nx psql -U postgres
  -d postgres -At -c "SELECT pg_get_functiondef(...)"` for both RPCs,
  as transcribed in §1.1 and §2.1.
- Grant matrix — `has_function_privilege()` and
  `information_schema.routine_privileges` queries, results inline in
  §1.3 and §2.3.
- Source migrations —
  `D:\nx\migrations\0003_vault.sql:228-292` (derive + trigger),
  `D:\nx\migrations\0021_rpc_work_orders.sql:786-825` (mark_overdue),
  `D:\nx\migrations\0044_privilege_hardening.sql:46-49,88`
  (REVOKE / GRANT rows).
- Defence-in-depth reference pattern —
  `D:\nx\migrations\0042_hq_send_as_managed.sql:70-82` (role belt),
  `D:\nx\migrations\0022_rls_hire_and_work_orders.sql:27-43`
  (`current_nex_user_id()` helper).
- Caller enumeration — `grep -rn` across `D:\nx\src`, `D:\nx\scripts`,
  `D:\nx\migrations` for `derive_entitlement` and
  `mark_overdue`/`markOverdue`. Zero `src/` callers for either.
- Prod probe —
  `D:\nx\docs\artefacts\production-readiness\prod-probe.json:265-267`
  (derive_entitlement_for_owner reachable via OpenAPI; empty-body
  invocation returns PGRST202).
- Testing shape —
  `D:\nx\scripts\production-readiness\rls-harness.mjs:36-60`
  (template for rpc-security-harness.mjs).

---

## 7. Adjacent RPC noticed during this review

`trg_subscriptions_derive()`
(`D:\nx\migrations\0003_vault.sql:279-287`) is a plain `language
plpgsql` trigger function — NOT `SECURITY DEFINER`. It therefore did
not appear in the review's 34-row enumeration. But:

- It is the one in-database caller of
  `derive_entitlement_for_owner(text)`.
- It runs as whoever INSERT/UPDATEs `subscriptions`. With 0044 the
  only role that can INSERT/UPDATE `subscriptions` is `service_role`
  (per the 0044 table-privilege REVOKE rows, which apply the same
  lockdown to the entitlements domain). So this is not a RISK-MEDIUM
  finding per se.
- However: if a future migration ever GRANTs INSERT on
  `subscriptions` to `authenticated` (e.g. a self-service
  subscription row), the trigger would fire under the authenticated
  role. At that point the `derive_entitlement_for_owner(text)`
  call inherits the invoker role. The text-variant role belt proposed
  in §1.5 would then REJECT the trigger, breaking the derivation.

The proposed §1.5 text-variant role belt accepts BOTH `service_role`
AND `postgres`. When a trigger fires inside a SECURITY DEFINER
function (the trigger is fired by `AFTER INSERT`, but
`trg_subscriptions_derive` itself is not SECDEF), the
`request.jwt.claims` setting carries the original caller's role, not
`postgres`. So a future `authenticated`-INSERT scenario WOULD be
rejected. The mitigation is to either (a) make
`trg_subscriptions_derive()` itself `SECURITY DEFINER` (so it runs
as the function owner `postgres`), or (b) add `authenticated` to the
text-variant role belt allow-list gated by a further identity check.
Neither is required today; flagging for the owner's future review.

**Recommendation**: keep the narrow §1.5 role belt
(`service_role` / `postgres` only) for 0062. If future work adds
client-role INSERT on `subscriptions`, revisit `trg_subscriptions_derive`
at that time — its SECDEF status, not this RPC's role belt, is the
correct control point.

---

## 8. Provenance

- Sandbox: local Supabase Docker stack
  `postgresql://postgres:postgres@127.0.0.1:54322/postgres`,
  container `supabase_db_nx`, image
  `public.ecr.aws/supabase/postgres:17.6.1.075`. Migrations
  0001..0061 + sandbox-fix 0060 present as of 2027-01-02.
- Grant matrix and functiondefs pulled read-only; no DDL issued.
- Source migrations enumerated under `D:\nx\migrations\*.sql`.
  Preservation copies under
  `D:\nx\migrations\.preservation\friends-chat-*` were not
  consulted.
- No database state was mutated during this plan. No file under
  `D:\nx\migrations\` was created or edited. The only file created
  by this session is this document.

END OF `rpc-security-fix-plan.md`.
