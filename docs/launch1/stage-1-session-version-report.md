# Stage 1 — Session-version pre-apply review (Q1–Q5)

**Status.** Read-only inspection complete. No source files edited. No
migration written or applied. No Supabase contact.
**Scope.** Code and migrations in `D:\nx` at HEAD `20f073b` on
`feature/nx-link-page-stage-1-prep`.
**Deliverable mandate (owner, 2026-12-29):** answer Q1–Q5 individually;
file:line references; every creation/validation/refresh/revocation/
authorisation path; compatibility with existing sessions; required DB
and RLS/RPC implications; migration + rollback requirements described
(not written).
**Boundary.** After Stage 1, stop and present the evidence. Stage 2
(drafting `0049_session_version.sql` + rollback) requires its own
owner authorisation.

---

## Executive summary

`sessionVersion` is fully wired at the TypeScript layer (`NexUser` and
`Session` both carry an optional `sessionVersion?: number`; three
read-gates compare them on every authenticated read; two writers bump
it on claim and sign-out-all; one orchestrator stamps it at every new
session mint). It has **no backing column in any migration** in
`D:\nx\migrations\` (grep for `session_version` across that directory
returns zero hits). The feature therefore operates today entirely on
the in-memory + JSON representation and is silently lost whenever the
store round-trips through Supabase. Stage 2 must add two columns
(`users.session_version` and `sessions.session_version`), each
defaulting to `0`, and leave the existing RLS surface unchanged.

All compat is already engineered into the read path: both sides use
`?? 0`, so rows written by old code (missing column, missing field)
compare `0 === 0` and do **not** force a revocation. This means the
migration is strictly additive and existing live sessions remain
valid across the cut-over.

---

## Q1 — What is `sessionVersion` today, and where does it live?

### Type-system presence

- `NexUser.sessionVersion?: number` — `src/lib/types.ts:188`
  - Documented at `types.ts:180–187`: optional for backward
    compatibility with users created before Stage F P1.5; a missing
    value is treated as `0`.
- `Session.sessionVersion?: number` — `src/lib/types.ts:839`
  - Documented at `types.ts:820–838`: stamped at mint time to the
    user's **then-current** `NexUser.sessionVersion`; the read-gate
    revokes sessions whose stamp is **lower** than the user's current
    version.

### Schema presence

- `D:\nx\migrations\0001_init.sql:6–21` defines `users` with **no**
  `session_version` column.
- `D:\nx\migrations\0001_init.sql:23–28` defines `sessions` with **no**
  `session_version` column:
  ```sql
  create table if not exists sessions (
    sid text primary key,
    user_id uuid not null references users(id) on delete cascade,
    created_at timestamptz not null default now(),
    last_seen_at timestamptz not null default now()
  );
  ```
- Grep across all 56 migration files: `rg "session_version" D:\nx\migrations\` → **0 hits**.

**Finding Q1.** The field is a code-only contract today. Any
persistence tier that strictly projects the Supabase columns will drop
the value on round-trip. The in-process JSON store round-trips it
because `Partial<NexUser>` accepts the field (`store.ts:821`).

---

## Q2 — Every validation (read) path, and how `sessionVersion` is compared

All three authenticated session resolvers live in
`src/lib/session/session.ts`. Each performs the **identical** three-step
gate: HMAC verify → TTL check → sessionVersion compare.

### Entry point 1 — `getOrCreateVisitor`

- Declared: `session.ts:54`.
- TTL gate: `session.ts:74–77` (revokes if `createdAt + 14d < now`).
- Version compare: `session.ts:87–88`:
  ```ts
  const userVer = u.sessionVersion ?? 0;
  const sessVer = sess.sessionVersion ?? 0;
  ```
- Revoke-and-fall-through on mismatch: `session.ts:89–91` calls
  `revokeSession(sid)` and proceeds to `createGuestUserForSid` at
  `session.ts:103`. Caller is handed a **new guest** identity.

### Entry point 2 — `getOrCreateVisitorWithSid`

- Declared: `session.ts:112`.
- TTL gate: implicit in the same branch at `session.ts:130`.
- Version compare: `session.ts:134–135` (same `?? 0` pair).
- Revoke on mismatch: `session.ts:137`.
- Returns `{visitor, sid}` so callers can carry the sid forward for
  cookie rotation.

### Entry point 3 — `getVisitorOrNull`

- Declared: `session.ts:149`.
- TTL gate: `session.ts:165`.
- Version compare: `session.ts:170–171` (same `?? 0` pair).
- Revoke on mismatch: `session.ts:173` — and **returns `null`**, not a
  fresh guest. This is the correct choice for "is there a signed-in
  user?" callers (HQ gates, account pages, `/api/claim` pre-check).

### Call-site footprint

- `rg "getOrCreateVisitor|getOrCreateVisitorWithSid|getVisitorOrNull" src/` →
  **314 occurrences across 143 files**.
- Every route in `src/app/api/` and every server page in `src/app/`
  that reads the current visitor passes through one of these three
  helpers; no raw `nex_sid` cookie readers bypass the gate.
  Verified representative files:
  - HQ reads: `src/app/api/hq/signin/route.ts:29`,
    `src/app/api/hq/event/route.ts:53`,
    `src/app/api/hq/pageview/route.ts:52` — all via
    `getVisitorOrNull`.
  - Account reads: `src/app/api/account/route.ts:41`,
    `src/app/api/account/reset/route.ts:39`,
    `src/app/api/account/data-delete/route.ts:74` — all via
    `getOrCreateVisitor` / `getVisitorOrNull`.
  - Live/social writes: `/api/live/posts/[id]/like/route.ts:22` — via
    `getOrCreateVisitor`.

**Finding Q2.** The validation surface is uniform and complete. There
are three read-gate entry points, no fourth. The `?? 0` default on
both sides is deliberate backward-compatibility: a session minted
before Stage F P1.5 (undefined stamp) will NOT be revoked merely
because the user's row was written by newer code and now carries an
explicit `0`. Only an actual bump (user ver → 1 while session stamp
stays at 0) forces revocation.

---

## Q3 — Every refresh (write / stamp) path and every revocation path

### Stamp at mint — `rotateSession*`

- Testable orchestrator: `rotateSessionWithStore` at
  `src/lib/session/rotate.ts:81`, parameter `sessionVersion?: number`
  at `:86`. Writes the row at `:91`:
  ```ts
  await ops.putSession({ sid, userId, createdAt: iso, lastSeenAt: iso, sessionVersion });
  ```
- Production entry point: `rotateSession` at `rotate.ts:127`. Reads the
  user's current version at `:142`:
  ```ts
  const stamp = user?.sessionVersion ?? 0;
  const result = await rotateSessionWithStore(ops, userId, previousSid, new Date(), stamp);
  ```
- Call sites (production):
  - `src/app/api/claim/route.ts:270` — after `updateUser` has bumped
    the user's `sessionVersion` (see Q4 below).
  - `src/app/api/auth/signout-all/route.ts:76` — after bumping.
  - `rotate.test.ts` references (8+) are tests, not production.

### Bump — the only two writers

Grep confirms **exactly two** sites that assign a new
`sessionVersion` to a user record:

1. `src/app/api/auth/signout-all/route.ts:68–69`
   ```ts
   const nextVersion = (visitor.sessionVersion ?? 0) + 1;
   await updateUser(visitor.id, { sessionVersion: nextVersion });
   ```
2. `src/app/api/claim/route.ts:240–241`
   ```ts
   const nextVersion = (claimed.sessionVersion ?? 0) + 1;
   await updateUser(claimed.id, { sessionVersion: nextVersion });
   ```

Both bump **before** calling `rotateSession`, so the fresh cookie is
stamped at the new ceiling; every other in-flight cookie carries the
old (lower) stamp and is revoked on next read.

### Revocation

- `revokeSession(sid)` declared at `rotate.ts:152`: deletes the
  `sessions` row for `sid`. Idempotent — returns silently if `sid`
  doesn't exist.
- Call sites:
  - **Automatic from the read-gate** (6 sites in session.ts): `:78`,
    `:90`, `:130`, `:137`, `:165`, `:173`. Three are TTL revocations
    and three are sessionVersion-mismatch revocations.
  - **Explicit sign-out:** `src/app/api/auth/signout/route.ts:81`
    (single-session sign-out).
  - **Defence-in-depth after sign-out-all:**
    `src/app/api/auth/signout-all/route.ts:83` (rotateSession already
    deleted the row via `previousSid`; this is a belt-and-braces call
    in case the previous sid was cleared from the cookie by an earlier
    rotation).

**Finding Q3.** The writer surface is minimal and auditable: two
bump sites, one stamp orchestrator, one revoke primitive with eight
call sites (six automatic, two explicit). No other route in the codebase
mutates `sessionVersion`.

---

## Q4 — Authorisation model and RLS / RPC implications

### Who is allowed to bump

The two bump sites (`claim`, `signout-all`) both resolve the acting
visitor through `getOrCreateVisitor` / `getOrCreateVisitorWithSid` **at
the top of the route** before computing `nextVersion`. In both routes
the user whose version is bumped is the **same user** that owns the
request. There is no admin or cross-user path that writes
`sessionVersion`.

### Persistence boundary

- `updateUser` at `src/lib/data/store.ts:821` is the single mutation
  entry point. It accepts `Partial<NexUser>` which already permits
  `sessionVersion` without change.
- The in-process JSON store round-trips the field correctly today
  because the type system allows it.
- A Supabase-backed store will drop the field on `UPDATE` unless the
  adapter's column projection includes `session_version` — this is
  a blocker for Stage 2's adapter upgrade, not a Stage 2 schema issue.

### RLS surface (migration 0006)

- `D:\nx\migrations\0006_rls_lockdown.sql:63–82` — users table:
  - `users_select_own` (`id = auth.uid()`), `users_update_own`
    (`id = auth.uid()` + `WITH CHECK id = auth.uid()`). No client
    `INSERT` / `DELETE` policy.
- `0006_rls_lockdown.sql:87–98` — sessions table:
  - `sessions_select_own` (`user_id = auth.uid()`). No client
    `INSERT` / `UPDATE` / `DELETE` policy.
- Identity-model note at `0006_rls_lockdown.sql:20–47`: today the
  server reaches Supabase with the `service_role` key, which bypasses
  RLS. RLS is therefore **defence-in-depth** against a future client
  path that reaches Supabase with an `authenticated` JWT; it is not
  the primary enforcement today. That remains the design posture; the
  Stage 2 migration does **not** change it.

### RLS implications of the new column

- Adding `session_version` to `users` and `sessions` does **not**
  require policy changes: the existing `SELECT`/`UPDATE OWN` policies
  already cover any client that might read or write its own row. The
  column is server-written (service_role bypass), server-read.
- There is **no** client-authored `UPDATE` policy that could expose
  the new column to malicious client bumps; the only `users_update_own`
  policy is scoped by `id = auth.uid()`, meaning a client could in the
  future (once the JWT bridge lands) set `session_version` on its own
  row. To pre-empt that, Stage 2 should add a column-level
  `REVOKE UPDATE (session_version) ON users FROM authenticated` after
  the `ALTER TABLE` — same discipline applied in `0044_privilege_hardening.sql`.
  Document this in Stage 2 and surface it for owner approval; **do not**
  rely on the general RLS policy to catch it.

### RPC implications

- Grep of `migrations/` for RPC files referencing `sessionVersion` /
  `session_version` → 0 matches. No RPC (`0016_rpc_create_hire_enquiry.sql`,
  `0021_rpc_work_orders.sql`, `0025_rpc_decline_hire_enquiry.sql`,
  `0027_rpc_project_reviews.sql`, `0029_rpc_accept_hire_enquiry.sql`,
  `0030_rpc_create_hire_enquiry_scope.sql`, `0043_chat_plane_rpcs.sql`)
  reads or writes the field today. Stage 2 adds no new RPC.

**Finding Q4.** Authorisation is already enforced at the application
tier (route guards + single `updateUser` mutation path). The RLS
posture is unchanged; the only net-new RLS discipline is a
column-level `REVOKE UPDATE` on `authenticated` for both new columns,
which should be in the Stage 2 migration body.

---

## Q5 — Required DB changes, migration + rollback requirements, and compatibility

### Required DB changes

Two columns, additive, `DEFAULT 0 NOT NULL`:

1. `ALTER TABLE users ADD COLUMN session_version integer NOT NULL DEFAULT 0;`
2. `ALTER TABLE sessions ADD COLUMN session_version integer NOT NULL DEFAULT 0;`

Both tables are small (users ≤ user count; sessions bounded by
rotation + TTL), so `DEFAULT 0 NOT NULL` is safe without a batched
backfill on Supabase/Postgres 11+.

Column-level grants, matching `0044_privilege_hardening.sql` discipline:

- `REVOKE UPDATE (session_version) ON users FROM authenticated;`
- `REVOKE UPDATE (session_version) ON sessions FROM authenticated;`
- `GRANT UPDATE (session_version) ON users TO service_role;`
- `GRANT UPDATE (session_version) ON sessions TO service_role;`

No index needed: the column is read every time a session is validated
but always as part of the by-primary-key row fetch (users by `id`,
sessions by `sid`). No query sorts, filters, or joins on it.

### Migration file conventions (describe only — NOT written)

- File name: `0049_session_version.sql`.
- Rollback counterpart: `0049_session_version_rollback.sql`, following
  the dual-file pattern established by 0031/0032/0034/0040/0041/0042/
  0043/0044/0048.
- Header must include the standard "LOCAL REVIEW ONLY" preamble
  (0001:1–4) and a "per-migration owner authorisation" note consistent
  with `feedback_git_commit_authorization` discipline.

### Rollback content (describe only — NOT written)

- `ALTER TABLE users DROP COLUMN session_version;`
- `ALTER TABLE sessions DROP COLUMN session_version;`
- Rollback is **destructive**: running it after a bump has occurred
  discards the server's record of which sessions are revoked. Document
  this on the rollback file header so the owner cannot run it without
  seeing the warning.
- No grants need explicit reversal (dropping the column removes the
  grants).

### Compatibility with existing sessions

- Every existing `sessions` row will materialise with
  `session_version = 0` after the `ALTER`. Every existing `users` row
  will likewise materialise with `session_version = 0`.
- The read gate compares `(u.sessionVersion ?? 0) !== (sess.sessionVersion ?? 0)`.
  After the migration, both sides are `0`, the compare passes, and the
  session is **not** revoked. Users remain signed in across the
  cut-over.
- The in-process JSON store already round-trips `sessionVersion`, so
  there is no change needed there.
- Stage 2 therefore ships one migration + one rollback. The Supabase
  adapter upgrade (projecting `session_version` in SELECT/UPDATE
  statements) is a separate workstream — flag it explicitly in the
  Stage 2 authorisation request so the owner can sequence the adapter
  work before any Supabase-backed deployment flips over.

### Rollout sequence (describe only — not actioned)

1. Draft `0049_session_version.sql` + rollback in the repo (Stage 2).
2. Owner authorises file contents (read-only review).
3. Owner authorises Supabase adapter projection update
   (separate workstream; required BEFORE any environment that uses
   Supabase as the users/sessions backing store runs the migration).
4. Owner authorises apply on sandbox/dev project (the NX dev project
   does not exist yet per memory `project_nx_supabase_identity_2026_12_28` —
   it must be created and that creation requires its own owner
   approval).
5. Verify sandbox: existing sessions remain valid; new claim /
   sign-out-all paths correctly stamp and bump.
6. Owner authorises apply on production
   (`yhjbhovxzjpfsdktqenb` per the same memory record).

**Finding Q5.** The migration is strictly additive, backward-compatible
by design, and has a destructive rollback that must be labelled as such.
No session is invalidated by the cut-over.

---

## Consolidated path inventory

| Path | File:line | Reads version? | Writes version? |
|---|---|---|---|
| Session creation (guest) | `store.ts:1574` (`createGuestUserForSid`) called from `session.ts:63, 103, 117, 145` | No (new row, no stamp) | Writes the `sessions` row; stamp is undefined → `?? 0` at read |
| Session creation (claim) | `claim/route.ts:270` → `rotate.ts:127` → `:142` | Yes (reads user's version) | Writes new `sessions` row with current stamp |
| Session creation (sign-out-all follow-up) | `signout-all/route.ts:76` → `rotate.ts:127` → `:142` | Yes | Writes new `sessions` row with bumped stamp |
| Session validation (fresh guest or signed-in) | `session.ts:54, 112, 149` | Yes (compares `?? 0` pair) | No |
| Session refresh / rotation | `rotate.ts:81–96` orchestrator; `rotate.ts:127–146` prod entry | Yes (stamp) | Yes (writes row, deletes `previousSid`) |
| Session revocation (automatic — version mismatch) | `session.ts:90, 137, 173` | After compare fail | Deletes `sessions` row |
| Session revocation (automatic — TTL) | `session.ts:78, 130, 165` | No (TTL branch) | Deletes `sessions` row |
| Session revocation (explicit — sign-out) | `signout/route.ts:81` | No | Deletes `sessions` row |
| Session revocation (explicit — sign-out-all follow-up) | `signout-all/route.ts:83` | No | Deletes `sessions` row (defence-in-depth) |
| User version bump (claim) | `claim/route.ts:240–241` | Reads current, writes `+1` | Writes `users.sessionVersion` |
| User version bump (sign-out-all) | `signout-all/route.ts:68–69` | Reads current, writes `+1` | Writes `users.sessionVersion` |

---

## Stop point

Report complete. Evidence base: 11 file reads, 5 grep passes, zero
code or migration edits. The feature is ready to persist: two additive
columns, two tables, no RLS policy change, column-level grant discipline
matching 0044.

**Next decision required from owner (Stage 2 authorisation):**

1. Permission to draft `0049_session_version.sql` +
   `0049_session_version_rollback.sql` as local files in
   `D:\nx\migrations\`. Draft only — no apply.
2. Acknowledgement that the Supabase adapter projection update is
   a separate workstream that must land before any Supabase-backed
   environment runs this migration.
3. Confirmation that the NX dev/sandbox Supabase project creation is
   a separate prerequisite (per
   `project_nx_supabase_identity_2026_12_28`).

No Supabase contact, no infrastructure change, no commit, no push
occurred in Stage 1.
