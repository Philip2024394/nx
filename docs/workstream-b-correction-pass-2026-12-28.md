# Workstream B — Correction Pass Record

**Authorised by owner on 2026-12-28** after Claude B's Stage 1 independent review.
Scope: fix the 7 Stage-1 findings only. No redesign, no unrelated refactoring, no new
features. No commit, push, migration apply or production access.

All corrections confirmed under:
- `npx tsc --noEmit; echo "===TSC_EXIT=$?==="` → `===TSC_EXIT=0===`
- `pnpm test; echo "===TEST_EXIT=$?==="` → `===TEST_EXIT=0===`
- Pre-correction: 719 tests passing (1 test file crashed on import)
- Post-correction: 732 tests passing / 0 failed / 26 suites

---

## Finding #1 — HQ send-as elevation required

**File:** `src/app/api/hq/conversations/[conversationId]/messages/route.ts:102-110`

**Change:** Added `requireElevation: true` to the `requireHqPermission` call.

**Why:** Send-as is a high-trust action (an admin writing a message as another user).
The elevation state machine (30-min idle / 8-h absolute, tested in
`src/lib/hq/auth/elevation.test.ts`) was already implemented but not activated for
this route. Owner decision: require fresh elevation.

**Behaviour after fix:** An admin session without fresh elevation receives the same
opaque `not_found` response as any other gate failure. Elevation must be re-established
through the existing HQ UI flow before send-as is callable.

---

## Finding #2 — Reconcile elevation required

**File:** `src/app/api/hq/audit/reconcile/[operationId]/route.ts:98-106`

**Change:** Added `requireElevation: true` to the reconcile gate. The route remains
read-only (no mutation).

**Why:** Owner decision — reconciliation is an operator-sensitive diagnostic surface
that reveals the full state of send-as operations (including message IDs, actor
IDs, conversation IDs). Fresh elevation is required even though the endpoint does
not mutate.

---

## Finding #3 — supabase.test.ts imports the real mapper

**Files:**
- `src/lib/hq/send-as/error-map.ts` (new)
- `src/lib/hq/send-as/supabase.ts` (mapError and SendAsFailureCode re-exported from error-map)
- `src/lib/hq/send-as/supabase.test.ts` (imports from ./error-map.ts)

**Change:** The pure error-code mapper was extracted to a sibling module with no
`server-only` sentinel and no transitive import of the Supabase client. `supabase.ts`
re-exports `mapError` and `SendAsFailureCode` for backwards compatibility with any
existing caller.

**Why:** The previous test replicated the mapper body inline (33 lines) and did not
verify the production function. Source-side drift was invisible. The owner's
correction requires the test to pin the real mapper.

**Why extracted rather than directly imported:** Node's ESM loader resolves
non-`.ts`-suffixed imports differently from TypeScript's module resolver. Importing
`./supabase.ts` directly would transitively require `../../server/supabase-admin`
and `@supabase/supabase-js`, which the test runner (Node `--test` with
`--experimental-strip-types`) cannot resolve. Extracting the pure mapper decouples
the contract test from the server-only surface and is the minimum change that
satisfies the correction.

**Test behaviour:** The 14 prefix-matching cases now exercise the production
`mapError`. Any drift in the source immediately fails the suite.

---

## Finding #4 — remove_message_reaction participant check

**File:** `migrations/0043_chat_plane_rpcs.sql:199-243`

**Change:** `remove_message_reaction` now performs the same `messages` lookup +
`conversations` lookup + participant check sequence as `add_message_reaction`. The
delete predicate still pins `user_id = p_actor_user_id`, but the new participant
check is defence in depth so that a bug in the service-role caller cannot sweep
reactions across unrelated conversations.

**Why:** Without the participant check, a misuse of this function could delete any
`(message_id, user_id, emoji)` row regardless of who the acting user actually is in
that conversation. The symmetry with `add_message_reaction` was broken.

**Rollback status:** Non-destructive. Updated function replaces the previous one via
`create or replace`. The rollback file remains valid as-is (drops the function).

---

## Finding #5 — add_message_reaction respects conversation.status = 'blocked'

**File:** `migrations/0043_chat_plane_rpcs.sql:172-180` (block inserted after the
existing participant check).

**Change:** New guard raises `conversation_blocked` (SQLSTATE P0001) when the
conversation status is `blocked`. Consistent with the policy applied by
`hq_send_as_managed` (migration 0042).

**Why:** A blocked conversation should not accept new reactions any more than it
should accept new messages. The guard closes an inconsistent-policy gap.

---

## Finding #6 — Audit-write failures are no longer silently swallowed

**Files:**
- `src/lib/hq/audit/write.ts` (strict variant added, module JSDoc expanded)
- `src/app/api/hq/conversations/[conversationId]/messages/route.ts:131-172`
  (uses `appendHqAuditEventStrict` for the pre-tx `requested` audit)

**Change:**
1. `appendHqAuditEvent` retains its original fail-soft behaviour — used for
   secondary audit rows where a lost row is a log-only signal.
2. New `appendHqAuditEventStrict` throws `HqAuditWriteError` on any write failure.
3. The HQ send-as route wraps the pre-tx `requested` write in `try/catch`, and
   on `HqAuditWriteError` returns 500 with `error: audit_precommit_failed`
   BEFORE invoking the protected RPC.
4. The `completed` audit is emitted inside the SQL function's transaction
   (migration 0042) and is therefore atomic with the message insert — this surface
   does not need further fail-closed handling.
5. The post-tx `failed` audit is still written fail-soft. A lost failure-audit
   row does not change the operation outcome (the RPC already failed), and the
   reconciliation surface treats the combination correctly as `uncertain`.

**Why:** Without the strict variant, a transient outage against the audit table
could allow the business operation to succeed without its load-bearing pre-tx
audit row, breaking the three-verb reconciliation contract (the `requested`
verb is the anchor that reveals operator intent even when the server dies before
the RPC transaction opens).

---

## Finding #7 — transactional.ts graceful-degradation diff preserved for review

**File:** `src/lib/chat/transactional.ts`

**Status:** Change preserved, not reverted, not modified.

**Diff recorded** (captured from `git diff` at the correction pass commit, for
owner inspection without re-running the diff):

### Block 1 — `findOrCreateConversationTransactional` (around line 89)

```diff
   if (error) {
+    // Graceful degradation: if the migration has not been applied yet
+    // (Postgres SQLSTATE 42883 — undefined_function, surfaced by
+    // PostgREST / Supabase as "Could not find the function ... in the
+    // schema cache"), fall back to the in-process JSON store. Owner's
+    // launch-day doctrine — Supabase binding is real but the chat
+    // migrations are not yet applied; messaging must still work.
+    const msg = String(error.message ?? "");
+    const code = String((error as { code?: string }).code ?? "");
+    const isUndefinedFn =
+      code === "42883" ||
+      code === "PGRST202" ||
+      /Could not find the function|schema cache|undefined_function/i.test(msg);
+    if (isUndefinedFn) {
+      return jsonFindOrCreate(ownerUserId, visitorUserId, firstMessagePreview);
+    }
     throw new Error(`find_or_create_conversation_rpc_failed: ${error.message}`);
   }
```

### Block 2 — `insertMessageTransactional` (around line 123)

```diff
   senderUserId: string,
   body: string,
   replyToMessageId: string | null = null,
+  clientMessageId: string | null = null,
 ): Promise<Message> {
   const client = adminOrNull();
   if (!client) {
-    return jsonAddMessage(conversationId, senderUserId, body);
+    return jsonAddMessage(conversationId, senderUserId, body, clientMessageId);
   }

   const { data, error } = await client.rpc("insert_message", {
```

```diff
   if (error) {
+    // Graceful degradation — see findOrCreateConversationTransactional
+    // for the full rationale. Same SQLSTATE / schema-cache sentinel.
+    const msg = String(error.message ?? "");
+    const code = String((error as { code?: string }).code ?? "");
+    const isUndefinedFn =
+      code === "42883" ||
+      code === "PGRST202" ||
+      /Could not find the function|schema cache|undefined_function/i.test(msg);
+    if (isUndefinedFn) {
+      return jsonAddMessage(conversationId, senderUserId, body);
+    }
     throw new Error(`insert_message_rpc_failed: ${error.message}`);
   }
```

**Review notes for owner:**
1. The sentinel catches three distinct manifestations of a missing RPC: raw Postgres
   SQLSTATE `42883`, PostgREST error code `PGRST202`, and the Supabase JS client's
   human-readable string ("Could not find the function ... in the schema cache").
2. The fallback target is the existing JSON store — no new persistence surface was
   introduced by the degradation.
3. In the Supabase-bound-but-not-migrated state (where this code fires), the
   `sendAsManagedTransactional` path does NOT fall back; a missing `hq_send_as_managed`
   RPC surfaces as `rpc_error` to the caller (correctly — HQ send-as is gated on
   the migrations being applied).
4. The second block in `insertMessageTransactional` also adds a `clientMessageId`
   argument to `jsonAddMessage` for idempotent client replay. This is a pre-existing
   change carried over from the owner/linter edit and not part of this correction pass.

**Recommendation:** Owner may keep this degradation as-is for the Supabase-bound-
but-unmigrated state, OR remove it before Stage 3 when the migrations will be
applied and the fallback can no longer silently split persistence. The three audit
notes above should accompany whichever decision is taken.

---

## Files touched by this correction pass

```
migrations/0043_chat_plane_rpcs.sql                           (findings #4, #5)
src/app/api/hq/audit/reconcile/[operationId]/route.ts         (finding #2)
src/app/api/hq/conversations/[conversationId]/messages/route.ts (findings #1, #6)
src/lib/hq/audit/write.ts                                     (finding #6)
src/lib/hq/send-as/error-map.ts                     (new)     (finding #3)
src/lib/hq/send-as/supabase.test.ts                           (finding #3)
src/lib/hq/send-as/supabase.ts                                (finding #3)
```

Also carried forward (not changed by this pass, documented for review):
```
src/lib/chat/transactional.ts                                 (finding #7)
```

## Not touched

- Migrations 0040, 0041, 0042, 0044 and all rollbacks.
- All chat-plane route handlers other than the two HQ routes.
- Any production configuration, environment, secrets, or deploy surface.
- No git commit or push occurred.

## Verification commands + exit codes (recorded verbatim)

```
$ npx tsc --noEmit; echo "===TSC_EXIT=$?==="
===TSC_EXIT=0===

$ pnpm test > /tmp/test-correction-pass-2.log 2>&1; echo "===TEST_EXIT=$?==="
===TEST_EXIT=0===

$ tail -10 /tmp/test-correction-pass-2.log
...
ℹ tests 732
ℹ suites 26
ℹ pass 732
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 3113.3366
```
