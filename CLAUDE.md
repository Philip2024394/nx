# NX engineering — authoritative project directives

This file is the sealed governance record for the NX repository at
`D:\nx`. It is distinct from (and must not be confused with) the
nexapp governance record at `C:\Users\Victus\nexapp\CLAUDE.md`.

NX and nexapp are **separate products** per prior sealed owner
directive. They are versioned independently, deployed independently,
and operate on independent Supabase projects.

---

## § 8. Authoritative Supabase project

**Sealed 2026-12-26 after a resolution audit — supersedes any prior
document or memory record that names a different NX Supabase project.**

### 8.a Canonical NX project

| Fact | Value |
|---|---|
| Project ref | `yhjbhovxzjpfsdktqenb` |
| Project URL | `https://yhjbhovxzjpfsdktqenb.supabase.co` |
| Owner-authorised binding | 2026-12-17 |
| Owner-supplied service-role | 2026-12-21 |
| Live buckets (at seal time) | `images`, `vault-media` |
| Code paths already live on it | `src/app/api/vault/items/**` (bucket `vault-media`) |
| Required env vars | `NEX_SUPABASE_URL`, `NEX_SUPABASE_PROJECT_REF`, `NEX_SUPABASE_ANON_KEY`, `NEX_SUPABASE_SERVICE_ROLE` |

The env loader in `src/lib/supabase/env.ts` enforces URL ⇄ project-ref
consistency and throws `supabase_env_project_ref_mismatch` if they
disagree. Any attempt to point NX at a different project must update
both `.env.local` values together and must re-seal this record.

### 8.b Explicitly NOT for NX use

| Ref | Status | Reason |
|---|---|---|
| `ijvqdvsvwtwxzcqmoqit` | **Blocked for NX** | This is the **sealed production project of the canonical nexapp repository** per nexapp CLAUDE.md §8.a. nexapp's §8 bans *"no prod DB access or modification, no migration apply, no bulk insert, no GRANT/REVOKE, no live Stripe/PayPal activation, no deployment env var changes"*. NX writes against it would breach that seal. NX must never bind to this project. |
| `kdstoyyeygcopkogqsyv` | **Not for NX use** | This is **nexapp's sandbox project** per nexapp CLAUDE.md §8.b. Engineering-authorised for nexapp only. |
| `msdonkkechxzgagyguoe` | **Permanently blacklisted** | Legacy ref carried over from nexapp. Must not be referenced, connected, or migrated from/to in NX. Any discovery of this ref in `D:\nx` is a finding to be reported, not silently cleaned up. |

### 8.c Resolution audit (why this record exists)

Before this seal, NX carried a three-way contradiction:

1. **`.env.local` (live binding)** — pointed at `yhjbhovxzjpfsdktqenb`
   since 2026-12-17.
2. **`.env.example`** — named `ijvqdvsvwtwxzcqmoqit` as canonical and
   claimed it was *"shared with nexapp"*.
3. **`docs/.../SUPABASE-MIGRATION-READINESS.md`** — three references
   naming `ijvqdvsvwtwxzcqmoqit` as canonical.
4. **An auto-memory record** — carried the same stale claim.

Evidence that resolved it in favour of `yhjbhovxzjpfsdktqenb`:

- `.env.local` binding comments cite explicit owner authorisation on
  2026-12-17 and 2026-12-21.
- `migrations/0010_products.sql:13` was authored with
  `yhjbhovxzjpfsdktqenb` as the known target schema.
- `src/app/api/vault/items/route.ts:41` reads the `vault-media`
  bucket, which exists on `yhjbhovxzjpfsdktqenb` (created
  2026-12-21).
- Binding NX to `ijvqdvsvwtwxzcqmoqit` would violate nexapp
  CLAUDE.md §8.a (nexapp production seal).
- NX and nexapp are separate products; separate databases is the
  correct posture.

As part of this seal, `.env.example`,
`docs/.../SUPABASE-MIGRATION-READINESS.md`, and the auto-memory
record were corrected on 2026-12-26.

### 8.d Operating rules

- **Project-identity preflight is mandatory** before every direct
  Supabase operation (apply migration, bulk insert, bucket creation,
  table creation, policy creation, GRANT/REVOKE, Storage upload).
  Decompose the connection or URL via `new URL(...)` and compare the
  hostname's subdomain against `yhjbhovxzjpfsdktqenb`. If the
  authorised target is anything else, STOP.
- **No application of a migration** without explicit owner
  authorisation naming that specific migration file and that specific
  target project. Migration files in `migrations/*.sql` are review-only
  until named.
- **Credential-handling doctrine applies**: never print the URL
  including credentials, never `echo $NEX_SUPABASE_SERVICE_ROLE`, never
  cat/head/tail/less an env file into terminal output. Verify presence
  only via exit-code probes.
- **If a credential leaks**, STOP and request rotation — do not
  inspect or reproduce leaked session logs.

### 8.e How this record is amended

Changing the canonical NX project requires:
1. Explicit owner authorisation naming the new project.
2. Simultaneous update of `.env.local`, `.env.example`, this file,
   and `docs/.../SUPABASE-MIGRATION-READINESS.md`.
3. A new dated entry in § 8.c recording the reason for the change.
4. Memory record update.

Leaving any one of those out produces the kind of contradiction this
file was created to end.

---

## § 9. Git commit and push discipline

**Sealed 2026-12-26 by owner Philip after a scoped governance audit.**
This record exists because an earlier session in the same day created
two commits (`ceb0f69` chat engine + `05b4427` 54-file bundle) without
explicit per-turn commit authorisation, sweeping accumulated untracked
work into a narrowly-authorised change. Both commits remain local and
unpushed; the seal below prevents recurrence.

### 9.a The six rules

1. **Implementation authorisation does not automatically authorise
   commits.** Being told to "make this change" authorises edits to the
   working tree only. It does not authorise `git commit`.

2. **Commit authorisation must be explicit.** The owner must state —
   in the current conversational turn — that a commit is wanted. A
   prior turn's "save and commit" does NOT carry forward to later
   work. Each commit is its own decision.

3. **Only files within the authorised scope may be staged.** When a
   commit is authorised, stage only the files that implement the
   specifically authorised change. Do not use `git add -A`, `git add
   .`, or `git add` on untracked trees that include unrelated files.

4. **Never sweep accumulated untracked work into a commit.** If the
   working tree carries older untracked or modified files from prior
   sessions, leave them alone. They are not "free riders" on a new
   commit. If they belong in version control, ask separately with a
   file list.

5. **Never push without explicit approval.** Commit authorisation and
   push authorisation are independent. `git push`, `git push --force`,
   and publishing to any remote all require a fresh, specific owner
   instruction naming the branch and the remote.

6. **Preserve negative test results and report actual verification
   evidence.** Report what was actually run and what it produced. Do
   not omit failing tests, do not round "5 of 6 passed" up to "clean,"
   do not substitute typecheck success for test success or vice versa.
   If a verification step was skipped, say it was skipped.

### 9.b How to stage correctly

- Before `git commit`, run `git status --short` and name every file
  being staged back to the owner (or in the audit trail) with a
  one-line reason it is in scope.
- If a file is not clearly in scope, do not stage it. Ask.
- Build artifacts (e.g. `tsconfig.tsbuildinfo`, `.next/`, `dist/`)
  are never staged.
- Screenshot binaries and generated media are their own authorisation
  class — they are not "docs" or "tests" and may not be bundled under
  code-change authorisations.

### 9.c What to do if an unauthorised commit has already landed

- **Do not reset, amend, rebase, or force-push to hide it.** Rewriting
  history to make a report look cleaner is itself a governance breach.
- Report the commit honestly with hash, file count, LOC, and a scope
  audit of what matched the original authorisation and what did not.
- Wait for owner instruction. The owner may choose to leave it,
  cherry-pick narrowly, revert, or split. None of those are the
  assistant's decision.

### 9.d Push posture for NX today

- Default posture: **nothing pushes automatically.**
- Current branch `feature/nx-link-page-stage-1-prep` carries local
  commits that have never been pushed. That is the correct state
  until the owner explicitly authorises a push.
- `origin` is `https://github.com/Philip2024394/nx.git`; nexapp's
  remote is a separate concern governed by nexapp's own CLAUDE.md.
