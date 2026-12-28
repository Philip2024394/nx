# Stage 2 — Sandbox Integration Harness Plan

Prepared 2026-12-28 as part of the Workstream B correction pass.
**No sandbox exists yet.** This document is a plan, submitted for owner
approval before any sandbox is provisioned.

## Scope

A controlled integration environment where migrations 0040–0044 can be
applied in sequence and the behaviour of the chat-plane RPCs, the HQ
send-as RPC, and the reconciliation lookup can be verified against real
Postgres semantics.

Hard constraints (carried from owner authorisation):
- No production database access.
- No production secrets.
- No commit, push, or deploy.
- Isolated scratch Postgres **or** the owner-approved Supabase sandbox project.
  Not the canonical project `yhjbhovxzjpfsdktqenb`.

## Two viable sandbox shapes

The owner should pick one. Both can satisfy the acceptance matrix below.

### Option A — Local ephemeral Postgres (no Supabase)

- Spin up a Postgres container (ideally 15.x to match Supabase's version).
- Apply migrations 0001 → 0044 by hand against the empty database.
- Call the RPCs through `psql` and/or a Node harness that opens a direct
  `pg` connection using a scratch `service_role`-equivalent user.

**Pros:** Zero external dependencies; fully reproducible; cheap to tear down
and reapply.
**Cons:** Does not exercise PostgREST, which is where some of the HQ error
surfaces manifest (the `PGRST202` sentinel in the graceful-degradation
block is a PostgREST artefact and cannot be reproduced without it).

### Option B — Owner-approved Supabase sandbox project

- Separate Supabase project — not `yhjbhovxzjpfsdktqenb`, not any nexapp project.
- Owner provides a service_role key for the sandbox only; it must be clearly
  labelled as sandbox-only in local env files and never pushed.
- Apply migrations through the Supabase SQL editor or `supabase db push`
  against the sandbox project.
- Call the RPCs through the production `admin()` client against the sandbox URL.

**Pros:** Exercises the full stack (PostgREST + Supabase JS client + RPC);
produces failure signatures identical to production.
**Cons:** Requires provisioning a new project; must be kept separate from
every other NX/nexapp project the owner has.

### Recommendation

**Option B**, with Option A as a pre-sandbox smoke test. Option A verifies
the SQL-level contract (participant checks, idempotency, lock ordering) in
minutes. Option B then verifies the full application-to-RPC contract
(error-message prefix matching, PostgREST status codes, Supabase JS error
shape).

## Acceptance matrix

Every item below must produce an observable pass/fail signal from the
harness, with real command output captured and the exact SQL/HTTP exchange
preserved. Failures are owner-reviewed before re-running.

### M1. Migration application
- Forward apply 0040 → 0041 → 0042 → 0043 → 0044 in order, no intermediate
  rollback. **Pass criterion:** every forward migration returns `COMMIT` with
  no errors; `select count(*) from pg_proc where prosecdef = true` matches
  the expected post-0044 count.
- Rollback 0044 then re-forward. **Pass criterion:** rollback completes
  without data loss; query (C) in the pg_proc verification file returns
  the expected set of unhardened functions (all in the allowlist); re-forward
  restores the hardening.
- Rollback 0043 → 0042 → 0041 → 0040, in reverse. **Pass criterion:** all
  rollbacks complete; `drop function` statements succeed; `users.managed_by_hq`
  and related columns are gone; `hq_operations` table is gone.

### M2. Grants and signatures
- After forward 0044, verify every function in the allowlist has
  `has_function_privilege('anon', '<full_signature>', 'EXECUTE')` = false AND
  `has_function_privilege('service_role', '<full_signature>', 'EXECUTE')` = true.
- Verify the same for 0042's `hq_send_as_managed` and 0043's four chat-plane
  functions.
- Pass criterion: no row returns true for anon/authenticated on any
  SECURITY DEFINER function.

### M3. Idempotency matrix for hq_send_as_managed
Exercise all four branches (migration 0042 lines 113-130):
1. First call with a fresh `operation_id` → inserts ledger + message +
   completion audit. Returns `succeeded` state.
2. Replay with **identical** `operation_id` and **identical** payload fingerprint
   → returns the same `succeeded` state, does NOT insert a second message.
   (Assert `select count(*) from messages where id = <id>` = 1.)
3. Replay with **identical** `operation_id` and **different** payload fingerprint
   → raises `operation_payload_mismatch`. Ledger state remains `succeeded`.
   Caller receives 409.
4. Simulated in-flight: open transaction A with `operation_id` X and do not
   commit; open transaction B with the same `operation_id` X. Expectation:
   B blocks on A's advisory/row lock, then after A commits B either returns
   the committed success (if payloads match) or raises mismatch.

### M4. Transaction integrity
- Force a failure midway through `hq_send_as_managed` (e.g. inject a bad
  `p_conversation_id` after the message insert via a modified test fixture).
  Assert that `hq_operations` has NO row, `messages` has NO row, and no
  audit row for the operation_id exists. All-or-nothing must hold.
- Force the pre-tx `requested` audit insert to fail (e.g. temporarily revoke
  INSERT on hq_audit_events for the test role). Assert that the route returns
  500 and no `hq_operations` row is created — validates the strict audit
  writer finding #6.

### M5. Cross-user access restrictions
- Authenticated-role direct call: attempt to call `hq_send_as_managed` as
  the authenticated role. Pass criterion: PostgREST returns 404 or 401 (not
  200), proving the REVOKE is enforced at the PostgREST layer.
- Participant check on `add_message_reaction`: call with an `actor_user_id`
  that is neither owner nor visitor of the message's conversation. Pass
  criterion: raises `conversation_not_participant` (P0002).
- Participant check on `remove_message_reaction` (correction #4): same test
  as above. Pass criterion: raises `conversation_not_participant`.
- Blocked-conversation on add_message_reaction (correction #5): set the
  conversation status to `blocked` and attempt to add a reaction. Pass
  criterion: raises `conversation_blocked`.

### M6. HQ send-as + audit atomicity
- Successful case: assert that after commit, the `messages`, `hq_operations`,
  and `hq_audit_events` rows all exist and reference each other by id. The
  three-verb audit trail (`requested`, `completed`) is visible.
- Failure case: provoke a `conversation_not_participant` and assert that
  (a) the ledger row is in state `failed`, (b) a `send_as_failed_by_hq`
  audit row exists, (c) NO message row exists.

### M7. Reconciliation (read-only correctness)
- For each of the three outcomes (`confirmed_success`, `confirmed_failure`,
  `uncertain`), construct a ledger+audit+message state and call
  `GET /api/hq/audit/reconcile/[operationId]`. Assert the reported outcome
  matches the construction.
- Assert that no row is mutated by the reconcile call (compare `xmin` before
  and after).

### M8. Elevation gate on HQ routes (corrections #1 and #2)
- Call HQ send-as and reconcile with a valid admin session that has NOT
  passed elevation. Expect opaque 404. Elevate, call again, expect 200/409
  (per the operation outcome).

## Harness artefacts expected

- A single `scripts/stage-2-harness.ts` or shell script that runs all of M1–M8
  and prints exit-code-controlled PASS/FAIL per item.
- Captured transcripts (one file per matrix item) for owner inspection.
- A one-page summary report listing each of M1–M8 with the exact command and
  its captured exit code.

## What this plan does NOT authorise

- Any connection to the canonical production project `yhjbhovxzjpfsdktqenb`.
- Any schema change outside the sandbox.
- Any code change not covered by the correction pass.
- Any commit, push, or deploy.

The sandbox provisioning itself requires a separate owner authorisation
(sandbox URL + service-role key issuance).
