# Friends Chat Preservation Snapshot — 2026-12-29

## Purpose

Capture every Friends-Chat artifact currently resident on
`feature/nx-link-page-stage-1-prep` so that M-1 preparation work cannot
accidentally destroy in-flight relay / mailbox / session-version work.

This snapshot is **read-only recovery evidence**. It is NOT a git ref,
NOT a backup branch, and does NOT receive new writes after this
session. All production source of truth remains in the working tree.

## Snapshot identity

| Field | Value |
|---|---|
| Timestamp (local) | 2026-12-29 (session start — Phase 1 Preservation) |
| Branch at capture | `feature/nx-link-page-stage-1-prep` |
| HEAD at capture | `20f073b9adb07184f7c048bbbcbdd73d80ae6e0f` |
| Git status line count at capture | 146 |
| Git stash count at capture | 3 |
| Snapshot root | `D:\nx\.preservation\friends-chat-2026-12-29\` |

Note: the pre-session brief recorded the status as "141 lines"; the
actual capture produced 146. The delta is pre-existing drift between
the owner brief and the current tree, not a mutation caused by this
session (nothing had been written yet at that point). `git-status-before.txt`
is the authoritative pre-state.

## .gitignore risk

`.preservation/` is **not** listed in `.gitignore`. The repo-root
`.gitignore` (inspected at capture time) contains the usual
`node_modules`, `.next`, `data/store.json*`, `.env*`, etc. but no
blanket `.preservation/` rule.

Consequences:

- `git status` currently reports this directory as untracked (one
  entry: `.preservation/`).
- A future `git add -A` or `git add .` would stage every file under
  this directory. **Do not** do that — the snapshot is not meant for
  commit.
- Per owner directive: no commits in this session, and no edits to
  `.gitignore`, so the risk is recorded here and left for the owner
  to resolve (either add `.preservation/` to `.gitignore` in a later
  session, or move the snapshot off-tree before the first commit that
  touches Friends Chat scope).

## Inventory

```
MANIFEST.md                          — this file
branch-and-head.txt                  — `git branch --show-current` + `git rev-parse HEAD`
git-status-before.txt                — `git status --short` BEFORE any writes
git-status-after.txt                 — `git status --short` AFTER snapshot
git-status-diff.txt                  — diff of before vs after (expected delta only)
tracked-modifications.patch          — `git diff HEAD -- .` over whole tree
untracked/                           — mirror of untracked files (relative paths preserved)
untracked-inventory.txt              — path|size|sha256 per preserved file
stashes/stash-list.txt               — `git stash list` output
stashes/stash-{0,1,2}.patch          — `git stash show -p stash@{N}` output
stashes/stash-{0,1,2}.stat.txt       — `git stash show --stat stash@{N}` output
backup-refs.txt                      — size/sha of bak + preserve + store.json (NOT copied)
verify.sh                            — recompute shas and compare to inventory
```

## Preserved untracked files (summary)

20 files covering all seven preservation targets:

| Target | Files |
|---|---|
| `src/app/api/chat/` | `relay/route.ts`, `relay/ack/route.ts` |
| `src/lib/chat/relay/` | `index.ts`, `durable.ts`, `local.ts` |
| `src/lib/chat/relay-client` | `relay-client.ts`, `relay-client.test.ts` |
| `src/lib/chat/relay-crypto` | `relay-crypto.ts`, `relay-crypto.test.ts` |
| `workers/` | `nex-chat-mailbox.ts`, `entry.ts` |
| `migrations/0045..0049` | `0045_grant_fix.sql`, `0046_user_tier.sql`, `0047_live_feed_policies.sql`, `0048_nex_registrations_and_support_identity.sql`, `0048_rollback.sql`, `0049_session_version.sql`, `0049_session_version_rollback.sql` |
| `e2e/chat-reliability.spec.ts` | preserved verbatim |
| `docs/chat-finish-pass-2026-12-28.md` | preserved verbatim |

See `untracked-inventory.txt` for per-file size and sha256.

## Roll-up sha256 (over all preserved untracked file hashes)

The sorted concatenation of all per-file sha256 values in
`untracked-inventory.txt`, hashed with sha256, is:

```
ec82c26ac3ae191ba13179bb7dd06b8cfeb2ee8bc034ef746d199a993c2af1b6
```

If any preserved file changes, this roll-up changes. `verify.sh`
re-checks the per-file hashes directly; the roll-up here is a single
one-line integrity anchor the owner can quote.

## Backup files NOT copied

`backup-refs.txt` lists these on-disk files with their size+sha256 but
does NOT copy them:

- `data/store.json.pre-hq-seed-20261228-133908.bak` — 1,565,268 bytes
  (dev-only JSON; already protected by `.gitignore`
  `data/store.json.pre-hq-seed-*.bak`).
- `.env.local.preserve` — 788 bytes (protected by `.gitignore`
  `.env*.preserve`).
- `data/store.json` — 2,528,045 bytes (protected by `.gitignore`
  `data/store.json`). Also captured as a reference hash only; owner
  kept it out of the snapshot because it's dev data, not source.

## Recoverability

### Re-verify the snapshot is intact

```bash
cd D:/nx
bash .preservation/friends-chat-2026-12-29/verify.sh
```

Exit 0 = good. Any other output means at least one preserved file
drifted or vanished.

### Restore a single untracked file (if the working-tree copy is lost)

```bash
cp .preservation/friends-chat-2026-12-29/untracked/<relative path> <relative path>
```

Example — restore the relay POST route:

```bash
cp .preservation/friends-chat-2026-12-29/untracked/src/app/api/chat/relay/route.ts \
   src/app/api/chat/relay/route.ts
```

### Re-apply the tracked-file diff (if `git checkout -- .` ever wiped it)

```bash
git apply .preservation/friends-chat-2026-12-29/tracked-modifications.patch
```

### Re-apply a stash's content (manual, do NOT use `git stash apply`)

The stashes live in `.preservation/.../stashes/stash-{0,1,2}.patch`
as plain patches — `git apply` can replay them one hunk at a time
without touching the real stash list. This is the escape hatch; the
real stash entries remain untouched by this snapshot.

## Non-mutation guarantee

Every command used to assemble this snapshot was non-mutating:

- `git branch --show-current`
- `git rev-parse HEAD`
- `git status --short`
- `git diff HEAD -- .`
- `git stash list`
- `git stash show -p stash@{N}`   (SHOW only — does not pop/apply/drop)
- `git stash show --stat stash@{N}`
- `cp -p <src> <dst>` into `.preservation/...` only
- `sha256sum`, `stat -c%s`, `find`, `wc`, `awk`, `sort`

No `git reset`, `git checkout <branch>`, `git clean`, `git stash pop`,
`git stash apply`, `git stash drop`, `git switch`, or `git branch -D`
was run.

See `git-status-after.txt` + `git-status-diff.txt` to confirm the
new entries in `git status` after preservation.

## EXTERNAL MUTATION DETECTED — session halted per owner directive

While this session was assembling the snapshot, an external process
wrote four shop-related files into the working tree. They were NOT
created by this session (this session wrote only under
`.preservation/friends-chat-2026-12-29/` and the single authorised
doc at `docs/friends-chat-m1-preparation-2026-12-29.md`).

Delta between `git-status-before.txt` and `git-status-after.txt`
(beyond the authorised docs file):

```
 M src/app/me/shop/page.tsx                            (+18 lines)
?? src/app/api/shop/settings/route.ts                   (new file)
?? src/app/me/shop/settings/page.tsx                    (new file)
?? src/app/me/shop/settings/ShopSettingsForm.tsx        (new file)
```

mtimes (epoch seconds):

- `src/app/api/shop/settings/route.ts` = 1798534679
- `src/app/me/shop/settings/page.tsx` = 1798534701
- `src/app/me/shop/settings/ShopSettingsForm.tsx` = 1798534712
- `src/app/me/shop/page.tsx` = 1798534733

All four mtimes fall inside this session's wall-clock window —
confirming a concurrent writer (likely another Claude Code session,
an IDE scaffolder, or a Next.js dev-server file generator). This
session has **no authority to touch these files**, has not touched
them, and will not touch them.

### What was preserved

Everything targeted for preservation IS preserved:

- The 20 Friends Chat preservation-target untracked files were
  copied **before** the external writes landed in the shop paths.
  `verify.sh` will continue to pass; `untracked-inventory.txt`
  hashes are stable.
- The three stashes are untouched.
- The tracked-file diff `tracked-modifications.patch` was captured
  before the external writes.

### What this session did NOT do

- Did NOT revert the shop files.
- Did NOT stage, commit, or reference the shop files.
- Did NOT abort the preservation artifacts already written — they
  are self-consistent and verifiable with `verify.sh`.
- Did NOT proceed to further mutation; the planning document
  `docs/friends-chat-m1-preparation-2026-12-29.md` was fully drafted
  before this external drift was noticed, and is also complete and
  self-consistent.

### Recommended owner action

1. Determine which concurrent writer produced the shop files. If a
   second Claude Code session is open on `D:\nx`, close or isolate
   it before any M-1 work begins.
2. Decide whether to keep or revert the shop changes — they are
   outside Friends Chat scope and outside this session's authority.
3. Re-run `bash .preservation/friends-chat-2026-12-29/verify.sh` to
   confirm the Friends Chat preservation snapshot is still intact.
   That is the integrity anchor for M-1 preparation regardless of
   the concurrent shop activity.
