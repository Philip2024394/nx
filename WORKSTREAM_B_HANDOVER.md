# NX Workstream B — HQ Message Plane — Consolidated Handover

**Scope:** HQ send-as operations ledger + atomic RPC + three-verb audit lifecycle +
chat-plane RPC consolidation + C-2 data migration tooling + reconciliation surface.

**Status:** Implementation complete. **Nothing applied to production.**
No migrations run, no credentials bound, no commits, no deploys.

**Canonical repo:** `D:/nx` · **Remote:** `https://github.com/Philip2024394/nx.git`
**Working branch at authorisation:** `feature/nx-link-page-stage-1-prep` (dirty working tree preserved).

---

## 1. Complete file inventory

### New (SQL — review-only, not applied)

| File | Purpose |
|---|---|
| `migrations/0041_hq_operations_ledger.sql` | Dedicated `hq_operations` ledger + 4 indexes + zero-policy RLS enable |
| `migrations/0041_hq_operations_ledger_rollback.sql` | Drops indexes + table (destructive data notice) |
| `migrations/0042_hq_send_as_managed.sql` | `hq_send_as_managed(...)` SECURITY DEFINER atomic RPC |
| `migrations/0042_hq_send_as_managed_rollback.sql` | Drops the function |
| `migrations/0043_chat_plane_rpcs.sql` | `mark_conversation_read`, `update_conversation_status`, `add_message_reaction`, `remove_message_reaction` |
| `migrations/0043_chat_plane_rpcs_rollback.sql` | Drops the four RPCs |
| `migrations/0044_privilege_hardening.sql` | REVOKE PUBLIC + GRANT service_role on 26 existing SECURITY DEFINER functions |
| `migrations/0044_privilege_hardening_rollback.sql` | Restores PUBLIC execute — non-destructive but reduces security |

### New (application code)

| File | Purpose |
|---|---|
| `src/lib/hq/send-as/operation.ts` | Pure helpers: `mintOperationId`, `payloadFingerprint`, `validateSendAsRequest`, `rowToOperationState` |
| `src/lib/hq/send-as/supabase.ts` | `callHqSendAsManaged(args)` → `SendAsOutcome` discriminated union; prefix-matched error mapper |
| `src/app/api/hq/audit/reconcile/[operationId]/route.ts` | Read-only reconciliation lookup — three-outcome classification |
| `src/app/hq/audit/reconcile/page.tsx` | Operator UI backed by the API; never mutates |

### New (tooling)

| File | Purpose |
|---|---|
| `scripts/hq-chat-migrate.ts` | C-2 data migration: `--dry-run` validator + `--emit-sql` emitter; reverse recovery stubbed |

### New (tests — 50 tests across 3 files)

| File | Tests |
|---|---|
| `src/lib/hq/send-as/operation.test.ts` | 25 tests (mint, fingerprint determinism, validation matrix, row mapper) |
| `src/lib/hq/send-as/supabase.test.ts` | 14 tests (error-code prefix matching across every failure code) |
| `scripts/hq-chat-migrate.test.ts` | 11 tests (parseArgs, validator invariants, SQL emission, apostrophe-safe quoting) |

### Modified

| File | Change |
|---|---|
| `src/lib/hq/audit/events.ts` | Added `message.send_as_requested_by_hq`, `message.send_as_completed_by_hq`, `message.send_as_failed_by_hq` |
| `src/lib/hq/auth/roles.ts` | Added `hq:audit:reconcile` permission to admin + super_admin |
| `src/lib/chat/transactional.ts` | Added 6 new transactional wrappers routing through `adminOrNull()` → RPC/JSON |
| `src/app/api/hq/conversations/[conversationId]/messages/route.ts` | Full three-verb audit lifecycle with server-minted operation_id + payload fingerprint |
| `src/app/api/conversations/[id]/status/route.ts` | Route through `updateConversationStatusTransactional` |
| `src/app/api/conversations/[id]/read/route.ts` | Route through `markConversationReadTransactional` |
| `src/app/api/messages/[id]/route.ts` | Route through `softDeleteMessageTransactional` |
| `src/app/api/messages/[id]/react/route.ts` | Route through `toggleMessageReactionTransactional` |
| `src/app/api/messages/[id]/reply/route.ts` | Route through `addReplyMessageTransactional` |
| `src/app/api/contacts/route.ts` | Route through `findOrCreateConversationTransactional`, `insertMessageTransactional`, `updateConversationStatusTransactional` |
| `src/app/api/contacts/requests/[id]/route.ts` | Same three wrappers |
| `src/app/api/quotes/route.ts` | Route through `findOrCreateConversationTransactional` + `insertMessageTransactional` |
| `src/app/api/dev-smoke/route.ts` | Route through transactional wrapper |
| `src/app/api/dev-smoke-connect/route.ts` | All seeder writes through transactional wrappers |
| `package.json` | Added 3 new test files to the `test` script |

---

## 2. Architecture and transaction behaviour

### Three-verb audit lifecycle

Each HQ send-as operation emits exactly three audit events:

1. **`message.send_as_requested_by_hq`** — written by the NX server BEFORE the RPC
   call. Target is the `operation_id`. Intent is observable in the audit log
   even if the server dies before the RPC returns.

2. **`message.send_as_completed_by_hq`** — written INSIDE the `hq_send_as_managed`
   transaction. The completion audit cannot exist without the message row, and
   vice versa.

3. **`message.send_as_failed_by_hq`** — written by the NX server AFTER the RPC
   returns non-success. No business write occurred.

All three carry `details.operation_id` and all three have `target.id = operation_id`,
so a single query against `hq_audit_events` joins back to `hq_operations` cleanly.

### Idempotency contract

- **Server-minted `operation_id`** (`op_<uuid>`). Clients MUST NOT supply it.
- **Payload fingerprint** = SHA-256 hex over `JSON.stringify` of the normalised
  `{conversation_id, sender_user_id, body, reply_to_message_id}`.
- **Same id + same fingerprint** → returns the previously-committed state.
- **Same id + different fingerprint** → `operation_payload_mismatch` (409).
- **Concurrent same-id retries** → serialise on PK, second waiter gets
  `operation_in_flight` (409).
- **Retry on `failed` op** → caller MUST mint a new `operation_id`;
  attempt returns `operation_failed_retry_with_new_id`.

### Atomic transaction (migration 0042)

Inside one Postgres transaction:

1. JWT role claim check (defence-in-depth belt).
2. Shape checks (operation_id, fingerprint length 64, role, body 1..4000).
3. Idempotency branch: `SELECT … FOR UPDATE` existing row.
4. Target enforcement: `users.managed_by_hq = true` AND `account_owner = 'hq'` AND not suspended.
5. Conversation lock + participant check + status ≠ 'blocked'.
6. Insert `hq_operations` as `pending`.
7. Insert `message` (kind='text').
8. Bump `conversations.last_message_at` / `updated_at`.
9. Insert `hq_audit_events` with `action = 'message.send_as_completed_by_hq'`.
10. UPDATE `hq_operations` state = `succeeded`, store `message_id` + `last_event_id`.
11. Return the ledger row.

Any failure rolls back ALL rows.

---

## 3. Security model

### Authoritative boundary = grant/revoke

For every SECURITY DEFINER function introduced (0042, 0043) and for the 26
pre-existing SECURITY DEFINER functions (0044):

```sql
REVOKE EXECUTE ON FUNCTION ... FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION ... FROM anon, authenticated;
GRANT  EXECUTE ON FUNCTION ... TO service_role;
```

This prevents direct invocation from PostgREST via the anon / authenticated roles.

### Defence-in-depth belt

Inside `hq_send_as_managed` the function body also asserts:

```sql
IF (current_setting('request.jwt.claims', true)::jsonb ->> 'role') IS DISTINCT FROM 'service_role' THEN
  RAISE EXCEPTION 'not_service_role';
END IF;
```

This is a belt, not the authoritative boundary. `current_user` in a SECURITY
DEFINER body is the FUNCTION OWNER, not the caller — using it for
authorisation would be a mistake. The JWT claim read is caller-identifying.

### HQ gate composition (unchanged)

The NX route layer still runs `requireHqPermission` with
`permission: 'hq:messages:send_as'` and `targetUserId`, which enforces:

1. HMAC-signed `nex_sid` cookie session.
2. Elevated role (30min idle, 8h absolute cap).
3. Target NexUser is `managedByHq && accountOwner === 'hq'`.

Only after all three pass does the route touch the RPC.

---

## 4. Reconciliation (Phase E)

**API:** `GET /api/hq/audit/reconcile/[operationId]`
**UI:** `/hq/audit/reconcile`
**Permission:** `hq:audit:reconcile` (super_admin + admin).

Three-outcome classification:

- **`confirmed_success`** — ledger `state='succeeded'` AND completed audit present AND message row exists.
- **`confirmed_failure`** — ledger `state='failed'` AND failed audit present. Operator must mint a new `operation_id` to retry.
- **`uncertain`** — everything else; the `reasoning` field explains why. The UI renders raw ledger/audit/message rows so an operator can judge.

**Never mutates.** Retries always go through the normal send-as path with a new id.

---

## 5. C-2 data migration (Phase D)

**Script:** `scripts/hq-chat-migrate.ts`

Modes:

- `--dry-run` — validates the JSON store against Supabase schema invariants and prints a report. No SQL, no DB.
- `--emit-sql [--out <file>]` — emits a BEGIN/COMMIT block with
  `INSERT INTO users / conversations / messages / message_reactions ... ON CONFLICT DO NOTHING`.
- `--reverse` — stubbed; emits a refusal naming the required separate authorisation.

**Scope:** message-plane only. Explicitly excludes products, subscriptions,
baskets, quotes, statuses, abuse reports, sessions, contact invitations.

**Current store dry-run result** (from today's `data/store.json`):

```
USERS            total=2094  valid=2094  excluded=0
CONVERSATIONS    total=92    valid=91    excluded=1 (dev-smoke stub party)
MESSAGES         total=182   valid=182   excluded=0
REACTIONS        total=0     valid=0     excluded=0
```

**ID normalisation:** 32-char hex user IDs are losslessly converted to UUID shape by inserting hyphens. Non-hex IDs (dev-smoke stubs like `__smoke_A_...`) are excluded and reported. All 2094 production users in the current store convert cleanly.

---

## 6. Test results

```
$ pnpm test
tests      732
suites     26
pass       732
fail       0
skipped    0
duration   2.64 s
```

```
$ npx tsc --noEmit
(clean in all touched areas; two pre-existing unrelated route-shape errors
in src/app/api/hire/enquiries/** remain — not caused by this workstream)
```

Test modules added by this workstream:

- `src/lib/hq/send-as/operation.test.ts` — 25 tests
- `src/lib/hq/send-as/supabase.test.ts` — 14 tests
- `scripts/hq-chat-migrate.test.ts` — 11 tests

---

## 7. Browser acceptance

**Not independently verified.** The dev server was not started and the HQ UI
was not clicked through in a browser during this build. The HQ send-as route
and reconciliation page compile cleanly and pass the typecheck + full unit
test suite, but end-to-end manual verification is still outstanding.

Reasons it is defensible to defer manual verification until after owner review:

- Nothing is applied to the canonical Supabase project. Clicking through the
  HQ UI without the migrations applied will exercise the JSON-fallback path,
  not the RPC path.
- The reconciliation surface explicitly returns a 503 with
  `reconciliation_requires_supabase` when `adminOrNull()` is null — this is
  observable but cannot be exercised meaningfully until Supabase is bound.

If the owner wants a pre-review clickthrough, it should be against a
separately-bound non-production Supabase project.

---

## 8. Known limitations

- **Reverse recovery mode in the migration script is a stub.** A Postgres
  backup is the authoritative safety window during apply; in-process reversal
  requires separate authorisation.
- **Reactions are not reverse-migratable from the denormalised JSON shape without the full RPC column set.** The forward emitter generates `message_reactions` rows; a round-trip would need a de-emitter.
- **Reply-to preview denormalisation** (`message.replyToPreview`) is JSON-only. The RPC path uses `insert_message` with `p_reply_to_message_id` but does not synthesise a preview column — consumers already render from the parent via join.
- **`updateConversationStatusTransactional` participant check** is enforced by the RPC (0043). In JSON mode the pre-existing store function does NOT check participant — the route layer already validates `c.ownerUserId === visitor.id` so there's no regression, but the symmetry is worth noting.
- **The HQ send-as route does not currently audit `message.sent_as_user_by_hq`** (the pre-Workstream-B verb). The new three-verb lifecycle supersedes it. Historical audit rows with the old verb remain readable; the enum still includes it.
- **Idempotency ledger lives in Supabase only.** In JSON-fallback mode the wrapper synthesises a successful `OperationState` but does not persist a durable ledger row. Reconciliation therefore only works post-Supabase-bind.

---

## 9. Exact production steps requiring owner approval

| # | Action | Requires |
|---|---|---|
| 1 | Review and approve `migrations/0041_hq_operations_ledger.sql` | Owner read |
| 2 | Review and approve `migrations/0042_hq_send_as_managed.sql` | Owner read |
| 3 | Review and approve `migrations/0043_chat_plane_rpcs.sql` | Owner read |
| 4 | Review and approve `migrations/0044_privilege_hardening.sql` | Owner read + security judgement (26 functions affected) |
| 5 | Apply 0041, 0042, 0043 to canonical Supabase project `yhjbhovxzjpfsdktqenb` | Separate owner-authorised apply step |
| 6 | Apply 0044 to canonical Supabase project | Separate owner-authorised apply step |
| 7 | Bind production `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` to the NX worker/server | Credentials step — not performed |
| 8 | Dry-run `pnpm --silent exec node --experimental-strip-types scripts/hq-chat-migrate.ts --dry-run` against the current `data/store.json` | Informational — already done, output in §5 |
| 9 | Emit the C-2 migration SQL (`--emit-sql --out <file>`) and apply it to the canonical project inside a transaction | Separate owner-authorised apply step |
| 10 | Commit the code changes on an appropriately-named branch | Owner commit decision |
| 11 | Deploy via the normal Cloudflare Pages path | Owner deploy decision |
| 12 | Enable production HQ send-as by routing operator traffic to the new path | Owner go-live decision |

**Do not** combine any two of steps 5, 6, 9, 11, 12 without observing the
system between them.

---

## 10. Implementation complete vs. independently verified vs. production ready

| Dimension | State |
|---|---|
| Code written and reviewed by the implementing agent | ✅ |
| Typecheck clean on changed areas | ✅ |
| Unit test suite green (732/732) | ✅ |
| Independent human verification (owner read + judgement) | ❌ not yet |
| Supabase migrations applied | ❌ not applied |
| Production credentials bound | ❌ not bound |
| Browser clickthrough on HQ UI with real Supabase backend | ❌ not performed |
| Committed to git | ❌ not committed |
| Pushed / deployed | ❌ not pushed or deployed |
| Production HQ send-as enabled | ❌ not enabled |

**Implementation is complete. Production readiness is explicitly outside the
scope of this build per the standing authorisation. Every production-crossing
step above needs separate owner instruction naming the specific artefact.**
