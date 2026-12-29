# Friends Chat — M-1 Preparation Document (2026-12-29)

## Header

**Session**: Friends Chat M-1 preparation.
**Session date**: 2026-12-29.
**Working directory**: `D:\nx` (canonical NX repo, remote
`https://github.com/Philip2024394/nx.git`). NOT nexapp.
**Branch at capture**: `feature/nx-link-page-stage-1-prep`.
**HEAD at capture**: `20f073b9adb07184f7c048bbbcbdd73d80ae6e0f`.

**Migration renumbering sealed 2026-12-29:** Friends Chat dedup migration is `0050_insert_message_dedup.sql` + rollback. `0049_session_version.sql` remains at 0049 untouched.

### Sealed owner directive — this session

- NO source edits (no `src/`, `workers/`, `migrations/`, `e2e/`,
  `wrangler.toml`, `package.json`, `next.config.mjs`, `tsconfig.json`,
  `open-next.config.ts`, or any product file).
- NO migration application against any database.
- NO Supabase / Cloudflare / Stripe / R2 / DNS / secret changes.
- NO commits, pushes, deploys.
- NO working-tree-mutating git operations (`reset`, `checkout <branch>`,
  `clean`, `switch`, `branch -D`, any `stash` subcommand that mutates).
- Preservation under `.preservation/friends-chat-2026-12-29/` IS
  authorised. This single doc is also authorised.
- `npx tsc --noEmit` is permitted (not run yet this phase; see
  Section 5 for the proposed verifier lane).

### Four sealed rules (binding context)

1. Database = authoritative durable history + dedup.
2. Relay / DO = delivery acceleration, live notification, reconnect
   assistance — not history.
3. Inbox retrieves durable messages from the database even when the
   recipient was offline.
4. Subscription tier NEVER blocks personal friend-to-friend
   communication.

Plus:

- M-1 is standalone-approvable: remove tier gates from
  `/api/messages` and `/api/chat/relay`.
- M-2 must not reach any environment where M-6 has not been applied
  and verified.
- M-3 migration apply, M-5 strict flip, M-7 sandbox all require
  separate explicit owner approval.
- Production = NO-GO.

---

## 1. Preservation evidence

### 1.1 Snapshot location

```
D:\nx\.preservation\friends-chat-2026-12-29\
├── MANIFEST.md
├── branch-and-head.txt
├── git-status-before.txt                (146 lines)
├── git-status-after.txt                 (written after snapshot)
├── git-status-diff.txt                  (expected delta only)
├── tracked-modifications.patch          (7,708 lines, 68 tracked files)
├── untracked-inventory.txt              (20 preserved files)
├── backup-refs.txt                      (3 reference-only entries)
├── verify.sh                            (read-only integrity check)
├── untracked/
│   ├── docs/chat-finish-pass-2026-12-28.md
│   ├── e2e/chat-reliability.spec.ts
│   ├── migrations/0045_grant_fix.sql
│   ├── migrations/0046_user_tier.sql
│   ├── migrations/0047_live_feed_policies.sql
│   ├── migrations/0048_nex_registrations_and_support_identity.sql
│   ├── migrations/0048_rollback.sql
│   ├── migrations/0049_session_version.sql
│   ├── migrations/0049_session_version_rollback.sql
│   ├── src/app/api/chat/relay/route.ts
│   ├── src/app/api/chat/relay/ack/route.ts
│   ├── src/lib/chat/relay/index.ts
│   ├── src/lib/chat/relay/durable.ts
│   ├── src/lib/chat/relay/local.ts
│   ├── src/lib/chat/relay-client.ts
│   ├── src/lib/chat/relay-client.test.ts
│   ├── src/lib/chat/relay-crypto.ts
│   ├── src/lib/chat/relay-crypto.test.ts
│   ├── workers/entry.ts
│   └── workers/nex-chat-mailbox.ts
└── stashes/
    ├── stash-list.txt
    ├── stash-0.patch       (6,402 lines)
    ├── stash-0.stat.txt
    ├── stash-1.patch       (6,402 lines)
    ├── stash-1.stat.txt
    ├── stash-2.patch       (6,247 lines)
    └── stash-2.stat.txt
```

### 1.2 Verification commands

```bash
# 1. Prove the snapshot still matches its inventory:
bash .preservation/friends-chat-2026-12-29/verify.sh
# Expect: "OK: all preserved untracked files match inventory."

# 2. Prove the working tree matches the pre-snapshot state (modulo
#    the authorised new paths):
diff \
  .preservation/friends-chat-2026-12-29/git-status-before.txt \
  <(git status --short)
# Expect: only new lines are the .preservation/ entry and the docs
#          file at docs/friends-chat-m1-preparation-2026-12-29.md.

# 3. Spot-check a specific preserved target (relay POST route):
diff \
  .preservation/friends-chat-2026-12-29/untracked/src/app/api/chat/relay/route.ts \
  src/app/api/chat/relay/route.ts
# Expect: empty diff.

# 4. Compare the HEAD identity:
cat .preservation/friends-chat-2026-12-29/branch-and-head.txt
git rev-parse HEAD
# Expect: identical SHA (20f073b9adb07184f7c048bbbcbdd73d80ae6e0f).
```

### 1.3 Roll-up sha256

Concatenating the per-file sha256 column of `untracked-inventory.txt`
in sorted order and hashing with sha256 yields a single integrity
anchor:

```
ec82c26ac3ae191ba13179bb7dd06b8cfeb2ee8bc034ef746d199a993c2af1b6
```

Recompute:

```bash
awk -F'|' '{print $3}' \
  .preservation/friends-chat-2026-12-29/untracked-inventory.txt \
  | sort | sha256sum | awk '{print $1}'
```

### 1.4 Backup-only references (NOT copied)

| Path | Size (bytes) | sha256 |
|---|---:|---|
| `data/store.json.pre-hq-seed-20261228-133908.bak` | 1,565,268 | `b1e2f70e851684ee6246ad0d938d748ec6e28416f3afd099a2aa6cd024e63e97` |
| `.env.local.preserve` | 788 | `714f9a1be9a0ee085b22006ee0d16a3fa59a784b84c765c65e5bf020bcc78fd3` |
| `data/store.json` (dev runtime, size-only ref) | 2,528,045 | `22f986e81ed22d90a1d12ab37943cd3e3b93a773fbc6ec1b5b11ba148ae4db9f` |

### 1.5 .gitignore risk

`.preservation/` is NOT in `.gitignore`. Documented in the snapshot's
`MANIFEST.md`. No remediation in this session (no file edits). The
risk is staging-time only — no commit has happened and no commit is
authorised.

---

## 2. Migration numbering sealed answer

### 2.1 Filesystem findings

Highest migration numbers currently on disk (`D:\nx\migrations\`):

| Number | File | Size (bytes) | Mod time | Lines |
|---:|---|---:|---|---:|
| 0045 | `0045_grant_fix.sql` | 5,244 | 2026-12-28 21:55 | — |
| 0046 | `0046_user_tier.sql` | 6,411 | 2026-12-28 21:56 | — |
| 0047 | `0047_live_feed_policies.sql` | 26,538 | 2026-12-29 10:31 | — |
| 0048 | `0048_nex_registrations_and_support_identity.sql` | 6,657 | 2026-12-29 12:14 | — |
| 0048 | `0048_rollback.sql` | 1,341 | 2026-12-29 12:14 | — |
| **0049** | **`0049_session_version.sql`** | **11,016** | **2026-12-29 15:29** | **232** |
| **0049** | **`0049_session_version_rollback.sql`** | **4,305** | **2026-12-29 15:29** | **100** |

**`0049_session_version.sql` IS present.** Content hash:
`2c7ec1c7ab3a8c097f663d37b5d35cdf4e97546ebe03119415ae4263b3242a9a`
(232 lines, 11,016 bytes). Rollback present:
`ba71ac632e3e46b2858ab71372611c5fbe73e7ec9f3d505bcd010dc311879756`
(100 lines, 4,305 bytes).

The 0049 session-version migration is marked in its own header as
"AUTHORED, NOT APPLIED. Owner approval required before apply." —
consistent with the memory entry
`project_nex_slice4_sealed_preservation` discipline and with Stage 2
Launch-1 Friends-Chat sequence. **It must not be renumbered or
overwritten.**

Highest existing migration number (file + rollback pair): **0049**.

### 2.2 Collision: previous plan's `0049_insert_message_dedup.sql`

The earlier Friends Chat M-1→M-14 plan reserved `0049` for the
`insert_message_dedup` migration (the server-side idempotency table
that pairs with the M-1 contract). That reservation **collides**
directly with the on-disk `0049_session_version.sql`, which was
authored after the earlier plan was drafted.

### 2.3 Resolution — renumber the dedup migration upward

The chat dedup migration moves to the next free number after the
current highest pair.

| Old reservation | New reservation |
|---|---|
| `migrations/0049_insert_message_dedup.sql` | `migrations/0050_insert_message_dedup.sql` |
| `migrations/0049_insert_message_dedup_rollback.sql` | `migrations/0050_insert_message_dedup_rollback.sql` |

**Owner-accepted 2026-12-29.**

Rationale:

- Strictly monotonic, no gap-fill (matches the repo convention — gaps
  at 0035–0039 are already historical; the sequence currently goes
  0040 → 0049, next slot is 0050).
- Leaves `0049_session_version*` entirely untouched (hash-pinned in
  this doc at
  `2c7ec1c7ab3a8c097f663d37b5d35cdf4e97546ebe03119415ae4263b3242a9a`).
- Rollback filename convention follows the existing
  `<NNNN>_<name>_rollback.sql` form used by 0040, 0041, 0042, 0043,
  0044, and 0048.

### 2.4 Downstream references to update in the earlier M-1→M-14 plan

Every reference to the dedup migration in the prior plan must change
from `0049` to `0050`:

- Header line that names the migration file.
- M-3 "apply migration 0049" becomes "apply migration 0050".
- M-6 verification "check 0049 applied" becomes "check 0050 applied".
- Any CI gate, docs, env-sanity script, or runbook step that
  hard-codes the number. (Grep targets for when the owner authorises
  that doc update: `0049_insert_message_dedup`,
  `insert_message_dedup`, `migration 0049` scoped to Friends Chat
  context.)

**This doc does not edit the earlier plan.** It only records the
proposal. No migration file is being created here.

### 2.5 Non-collision confirmation

No file named `0050*` currently exists in `D:\nx\migrations\`
(verified by `ls migrations/`). The slot is clean.

---

## 3. Safe branch recommendation

### 3.1 M-1 file scope (from previous plan, Section R-1)

M-1 modifies exactly two files in the working tree:

- `src/app/api/messages/route.ts`
- `src/app/api/chat/relay/route.ts`

### 3.2 Overlap analysis against the three stashes

Captured stat output (`.preservation/.../stashes/stash-{0,1,2}.stat.txt`):

| Stash | Entries | Touches `api/messages/route.ts`? | Touches `api/chat/relay/route.ts`? |
|---|---:|---|---|
| `stash@{0}` (status-wip-before-chat-cherrypick-20261220) | 29 files, +5,487/-132 | No | No |
| `stash@{1}` (wip-second-stash-for-dev-switch-20261220) | 29 files, +5,487/-132 | No | No |
| `stash@{2}` (wip-before-chat-redesign-20261220) | 29 files, +5,332/-132 | No | No |

Every stash is dominated by `migrations/0002_status.sql`,
`src/components/status/*`, `src/lib/status/*`, and
`src/components/PersonalDestination.tsx` — that is, the 2026-12-20
"status feature" workstream. **None of the three stashes touches
either of M-1's two target files.**

### 3.3 Recommendation

**Stay on `feature/nx-link-page-stage-1-prep` for M-1.**

- Zero overlap with any stash → no risk that popping the stash later
  conflicts with M-1 edits, and no risk that M-1 edits block a stash
  pop.
- The branch already carries all the preservation-target Friends
  Chat artifacts as untracked/tracked work-in-progress; a new branch
  would force either a copy or a stash-and-restore dance that the
  owner directive explicitly forbids this session.
- The stashes remain untouched. No `git stash pop/apply/drop` is
  needed or authorised.

If a future session wants to isolate M-1 onto its own topic branch,
the clean route is: wait until the current status workstream clears
the tree, then branch from the current `feature/nx-link-page-stage-1-prep`
tip. **Not this session.**

---

## 4. M-1 exact file-level implementation scope

M-1's sole purpose: **remove the tier-based gating on friend-to-friend
chat**, in line with sealed Rule #4 ("Subscription tier NEVER blocks
personal friend-to-friend communication"). The gates currently cause
free users to be routed through the ephemeral relay instead of the
durable Supabase path, which violates Rules #1 and #3 (database =
authoritative durable history; inbox must retrieve durable messages
even when the recipient was offline).

Removing the gates lets both tiers persist to the durable store.
Relay/DO remains available as delivery acceleration (Rule #2) but
stops being the only path for free users.

### 4.1 `src/app/api/messages/route.ts`

Re-verified against the current tree on 2026-12-29 (no drift from
the previous plan's line numbers):

| Line(s) | Current content (prose) | Action | Type |
|---:|---|---|---|
| 15 | `import { resolveTier } from '@/lib/tier/gate';` | **Delete** — no remaining caller after the gate block below is removed. | Pure deletion. |
| 141–164 (comment block introducing the "two-tier gate") | Multi-line block comment titled "Two-tier gate (owner-sealed 2026-12-28)" describing the fail-closed tier resolution behaviour. | **Delete** — the surrounding comment no longer describes real code once the gate goes. Leaving it strands a misleading doctrinal comment. | Pure deletion. |
| 165 | `const tierCtx = await resolveTier(visitor.id);` | **Delete** — no downstream consumer once the two `if` blocks below are removed. | Pure deletion. |
| 166–174 | `if (tierCtx.source === 'default-lookup-failed') { ... 'tier_unavailable' ... status: 503 ... }` | **Delete** — Rule #4 means we never 503 a message because tier lookup struggled; the message should persist and the rate-limit/same-origin/storage-boundary gates below remain the authority. | Pure deletion. |
| 176–188 | `const gateActive = ...; if (gateActive && tierCtx.tier === 'free') { ... 'tier_requires_relay' ... status: 403 ... }` | **Delete** — this is the exact gate that Rule #4 forbids. Free users must be allowed to persist durable messages. | Pure deletion. |

Notes on this file:

- The storage-boundary call at line 195+ (`authorizeWrite`) and
  rate-limit calls (`allow`) at lines 191–193 stay **as-is**. They
  are tier-agnostic and continue to be the real gate.
- The `TierAwareTransport` comment at line 157 is inside the comment
  block that is being deleted — no orphaned reference.
- No test file inside `src/app/api/messages/` is modified by M-1.
- The exported `POST` signature, response shapes, same-origin check,
  and 404 / 413 / 415 / 429 branches are untouched.

### 4.2 `src/app/api/chat/relay/route.ts`

Re-verified on 2026-12-29:

| Line(s) | Current content (prose) | Action | Type |
|---:|---|---|---|
| 26 | `import { persistenceTarget, resolveTier } from '@/lib/tier/gate';` | **Rewrite to a narrower import** — `resolveTier` disappears entirely. `persistenceTarget` is also no longer called inside this route (see line 124–131 below) and can be dropped. | Edit (narrows to zero imports from this module; the whole `import` line is deleted). |
| 42 | `const tier = (await resolveTier(visitor.id)).tier;` (inside `GET`) | **Delete** — the open-frame comment `: open tier=${tier}` is decorative only; the GET subscription is intentionally un-gated per the inline comment "No gating on GET; publish gate below is the authority." | Edit — delete the `const tier =` line AND change the open-frame literal at line 57 to drop the `tier=${tier}` interpolation (becomes `': open\n\n'`). This is one logical change spanning two line numbers; count as an edit, not a pure deletion, because line 57 receives a new (shorter) string literal. |
| 57 | ``controller.enqueue(enc.encode(`: open tier=${tier}\n\n`));`` | **Edit** — change to ``controller.enqueue(enc.encode(`: open\n\n`));`` as the consequence of the line-42 deletion. | Edit (small). |
| 124 | `const tier = (await resolveTier(visitor.id)).tier;` (inside `POST`) | **Delete** — no remaining consumer of `tier` after the block below is removed. | Pure deletion. |
| 125 | `const route = persistenceTarget('private-chat', tier);` | **Delete** — `persistenceTarget` was the dispatcher that forced free users off the transactional path. | Pure deletion. |
| 126–132 | `if (route !== 'device-relay') { ... 'use_transactional_path' ... status: 409 ... }` | **Delete** — Rule #4 means publish is not forbidden by tier. The route remains available to both tiers as a delivery accelerator; the durable persistence happens via `/api/messages` either way in the M-1→M-14 model. | Pure deletion. |

Notes on this file:

- The `getVisitorOrNull`-based authentication check at lines 36–40
  and 119–122 stays **as-is**. Unauthenticated callers still 401.
- The `getChatRelay()` subscribe loop at lines 48–89 is untouched.
- The GET keepalive, SSE framing, and abort-controller handling are
  untouched.
- The POST body-shape validation starting at line 134 is untouched.
- No test file inside `src/app/api/chat/relay/` is modified by M-1.

### 4.3 Drift re-check (2026-12-29)

Re-ran `grep -nE "resolveTier|tier_unavailable|tier_requires_relay|gateActive"` on
`src/app/api/messages/route.ts`:

- Line 15 = `import { resolveTier } ...` ✓
- Line 165 = `const tierCtx = await resolveTier(...)` ✓
- Line 169 = `'tier_unavailable'` ✓
- Line 176 = `const gateActive = ...` ✓
- Line 178 = `if (gateActive && tierCtx.tier === 'free')` ✓
- Line 181 = `'tier_requires_relay'` ✓

And on `src/app/api/chat/relay/route.ts`:

- Line 26 = `import { persistenceTarget, resolveTier } ...` ✓
- Line 42 = `const tier = (await resolveTier(visitor.id)).tier;` (GET) ✓
- Line 124 = `const tier = (await resolveTier(visitor.id)).tier;` (POST) ✓
- Line 125 = `const route = persistenceTarget('private-chat', tier);` ✓
- Line 129 = `'use_transactional_path'` ✓

**No drift.** All previously-planned line ranges still match the
current tree. Scope in Section 4.1 and 4.2 is implementable exactly
as described.

### 4.4 Test files touched by M-1

Within this scope, **no test file is modified**. New test files are
proposed in Section 5 (they are additions, not modifications).

The following existing test files near the scope should be read but
**not modified** by M-1 itself:

- `src/lib/chat/relay-client.test.ts` (untracked; preservation
  target).
- `src/lib/chat/relay-crypto.test.ts` (untracked; preservation
  target).
- `e2e/chat-reliability.spec.ts` (untracked; preservation target).
- `e2e/chat-actions.spec.ts` (tracked, previously modified in this
  branch — appears in `tracked-modifications.patch`).
- `e2e/messaging-flow.spec.ts` (tracked, previously modified).

Anything these tests already assert that depends on the
`tier_requires_relay` / `use_transactional_path` 403/409 behaviour
will need to be revisited — but the M-1 session explicitly stops at
the two source files above. Test audit is scoped in Section 5.

---

## 5. M-1 tests + independent verification criteria

### 5.1 Test matrix

| # | Test file | Shape (prose) | Expected observable | Type | Env requirement |
|---:|---|---|---|---|---|
| T-1 | `src/app/api/messages/route.gate-removed.test.ts` (NEW) | Fire two POST requests through the handler — one with `tierCtx.source === 'cache'` free, one with `'default-lookup-failed'`. Assert both are accepted (no 503 for the second, no 403 for the first). Mocks `resolveTier` just to prove the handler ignores it. After M-1 the handler no longer calls `resolveTier`, so the mock assertion flips to "called 0 times". | 2 passing assertions; no 403/503 from tier branches. | Unit (vitest). | Pure static; no Supabase, no dev server. |
| T-2 | `src/app/api/chat/relay/route.gate-removed.test.ts` (NEW) | POST a shaped envelope with a mocked free-tier visitor. Assert status ≠ 409 (`use_transactional_path` must be gone). GET: assert `: open\n\n` open-frame contains no `tier=` substring. | 2 passing assertions. | Unit (vitest). | Pure static. |
| T-3 | `src/app/api/messages/route.boundary-still-enforced.test.ts` (NEW) | Prove the remaining non-tier gates still work after M-1: body-too-long → 413; inline attachment → 413; cross-origin → 403 `forbidden_origin`; rate-limit → 429. This is a regression harness, not a coverage-filler. | 4 passing assertions. | Unit (vitest). | Pure static. |
| T-4 | `e2e/chat-free-tier-persistence.spec.ts` (NEW) | Playwright: log in as a known free-tier fixture user, POST `/api/messages` to a friend, read back from the inbox endpoint in a second browser context. Message body visible to the recipient even though sender is free-tier. Rule #1 + #3 + #4 in one scenario. | Message appears in recipient inbox; no 403/503 at send. | e2e (playwright). | Supabase bound; dev server running on the Playwright port; fixture user seeded. |
| T-5 | Extend `e2e/chat-reliability.spec.ts` (EXISTING, untracked preservation target — modification **only** if the owner authorises a second session for M-1 implementation; not touched this session) | Add one scenario: free-tier sender + offline recipient → recipient comes back online → reads durable message from DB-backed inbox. Proves Rule #3 under M-1. | New scenario passes; existing scenarios still pass. | e2e. | Supabase bound; dev server. |
| T-6 | Static grep assertion (NEW tiny shell script `scripts/verify-m1-gates-removed.sh`) | Grep the two target files for the removed symbols (`tier_requires_relay`, `tier_unavailable`, `use_transactional_path`, `persistenceTarget`, `resolveTier`). Exit 0 iff none appear. | Script exits 0; prints a one-line summary. | Static. | None. |

Observable commands the owner can run after M-1 lands:

```bash
# Unit (fast, ~seconds):
pnpm vitest run \
  src/app/api/messages/route.gate-removed.test.ts \
  src/app/api/chat/relay/route.gate-removed.test.ts \
  src/app/api/messages/route.boundary-still-enforced.test.ts
# Expect: 3 files, 8 tests passed.

# Static gate-grep:
bash scripts/verify-m1-gates-removed.sh
# Expect: exit 0.

# Compile sanity (still allowed non-mutating):
npx tsc --noEmit
# Expect: exit 0.

# e2e (needs dev server + Supabase):
pnpm playwright test e2e/chat-free-tier-persistence.spec.ts
# Expect: 1 scenario, passed.
```

### 5.2 Independent verification lane

A verifier (person or second Claude session) must be able to confirm
M-1 landed correctly by consulting **only** the four deliverables
below. They should not need to re-run the implementation, mutate the
tree, or inspect Supabase.

| Deliverable | What the verifier checks | Pass criterion |
|---|---|---|
| D-1 | `docs/friends-chat-m1-preparation-2026-12-29.md` (this doc) | Sections 4.1 and 4.2 enumerate the lines to remove. | Table is present, line numbers match the pre-M-1 source. |
| D-2 | The M-1 implementation diff (future, when the owner authorises the next session) | Diff removes exactly the lines named in 4.1 and 4.2, and nothing else inside those files. | `git diff` is confined to the two files; no other `src/**` or `workers/**` changes. |
| D-3 | `scripts/verify-m1-gates-removed.sh` run output | Script exits 0. | Static grep finds zero occurrences of the five removed symbols in the two target files. |
| D-4 | Unit test output from T-1 / T-2 / T-3 | 3 files, all tests green. | `pnpm vitest run` exit code 0 and reports no skipped M-1 tests. |

The verifier does NOT need:

- A running Supabase (unit tests above are pure).
- A running dev server (unit tests above are pure).
- The ability to apply migration 0050 (M-1 is standalone; 0050 is
  M-3's problem per the sealed sequencing).
- Any Stripe / Cloudflare / R2 credential.

The e2e lane (T-4 / T-5) is for the owner's acceptance gate before
M-2 is authorised, not for the independent verifier.

### 5.3 Non-goals for M-1 (explicit)

- Does NOT implement the dedup table (that's migration 0050 under
  M-3).
- Does NOT change the relay crypto / envelope shape.
- Does NOT change inbox read semantics (those changes are M-4 +
  M-6).
- Does NOT remove `src/lib/tier/gate.ts` itself — `resolveTier` and
  `persistenceTarget` may still have unrelated callers elsewhere in
  the tree. M-1's scope is just the chat-path callers.
- Does NOT delete or alter any preservation-target file.

---

## 6. Explicit non-actions

Confirming what this session did NOT do:

- Did NOT edit any file under `src/`, `workers/`, `migrations/`,
  `e2e/`, `wrangler.toml`, `package.json`, `next.config.mjs`,
  `tsconfig.json`, `open-next.config.ts`, or any other product file.
- Did NOT create any migration file (0050 or otherwise).
- Did NOT apply any migration to any database.
- Did NOT change Supabase / Cloudflare / Stripe / R2 / DNS / secret
  state.
- Did NOT commit, push, deploy, tag, or release anything.
- Did NOT switch branches, reset, clean, stash (mutating), pop,
  drop, apply, delete a branch, or otherwise mutate the working
  tree beyond the two authorised paths:
  - `D:\nx\.preservation\friends-chat-2026-12-29\**`
  - `D:\nx\docs\friends-chat-m1-preparation-2026-12-29.md`
- Did NOT rename `migrations/0049_session_version*` or alter its
  content. Hash locked at
  `2c7ec1c7ab3a8c097f663d37b5d35cdf4e97546ebe03119415ae4263b3242a9a`
  (file) and
  `ba71ac632e3e46b2858ab71372611c5fbe73e7ec9f3d505bcd010dc311879756`
  (rollback).
- Did NOT run `npx tsc --noEmit` in this phase (it is permitted, but
  not needed for a scope-only preparation document; proposed as part
  of the verifier lane in Section 5.2).
- Did NOT edit the earlier Friends Chat M-1→M-14 plan. The
  renumbering (0049 → 0050 for the dedup migration) is PROPOSED in
  Section 2 of this doc; the earlier plan is left as-is for the
  owner to update in a separate authorised session.
- Did NOT touch the three stashes except via non-mutating `git stash
  list`, `git stash show -p stash@{N}`, and `git stash show --stat
  stash@{N}` commands.

### 6.1 External mutation observed — reported, not caused

While this session was assembling its preservation snapshot, an
external process wrote four shop-related files into the working
tree. They are OUTSIDE this session's scope and OUTSIDE this
session's authority. They were NOT created or modified by any
command run from this session.

Delta captured in
`.preservation/friends-chat-2026-12-29/git-status-diff.txt` (beyond
the authorised docs file):

```
 M src/app/me/shop/page.tsx                            (+18 lines)
?? src/app/api/shop/settings/route.ts                   (new file)
?? src/app/me/shop/settings/page.tsx                    (new file)
?? src/app/me/shop/settings/ShopSettingsForm.tsx        (new file)
```

mtimes on all four files fall inside this session's wall clock,
confirming a concurrent writer (likely a second Claude Code session
or a Next.js scaffold tool).

Per the owner's failure-mode rule ("any other delta is a failure —
report and stop"), this session **stops here**. The preservation
snapshot is complete and `verify.sh` returns exit 0. This planning
document is complete. No Friends Chat scope touched the shop files
and no Friends Chat scope will touch them.

Recommended owner action: identify and isolate the concurrent
writer before authorising M-1 implementation.

End of preparation document.
