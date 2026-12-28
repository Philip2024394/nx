# Stage 2 Sandbox — Provisioning Requirements (Option B)

Prepared 2026-12-28 after owner's closure of the Workstream B correction pass
and selection of Option B (isolated Supabase sandbox).

**This document identifies what the owner must provision and decide. Claude A
provisions nothing in this file — no credentials created, no projects touched,
no migrations applied.** Claude A executes M1–M8 only after the sandbox is
independently provisioned and the owner records an explicit "sandbox approved"
message naming the provisioned items.

---

## 1. What "isolated sandbox" means for this engagement

Three isolation rules — all must hold before Claude A will connect:

1. **Not the canonical NX production project** `yhjbhovxzjpfsdktqenb`
   (sealed in `D:/nx/CLAUDE.md` § 8).
2. **Not any nexapp project** (`ijvqdvsvwtwxzcqmoqit`, `kdstoyyeygcopkogqsyv`,
   or the blacklisted `msdonkkechxzgagyguoe`).
3. **Not shared with any other NX workstream** — this sandbox exists to
   verify Workstream B migrations 0040–0044 only. If other workstreams
   (Vault, Link Page video, etc.) need a sandbox, they should get their
   own, not borrow this one. Rationale: cross-workstream cross-contamination
   is one of the specific risks the three-stage path is designed to prevent.

## 2. Items the owner must provision externally

These are owner actions — Claude A cannot and will not do any of them:

| # | Item | What it is | Why Claude A can't do it |
|---|---|---|---|
| 1 | New Supabase project | A separate project under the owner's Supabase organisation. Owner names it (e.g. `nx-sandbox-workstream-b`). | Requires logged-in Supabase Dashboard access. |
| 2 | Project reference | The short alphanumeric ref (e.g. `abcd1234efgh5678ijkl`). Appears in the project URL subdomain. | Issued by Supabase at project creation time. |
| 3 | Project URL | `https://<ref>.supabase.co` | Determined by (2). |
| 4 | Service-role key | The sandbox-only secret for RPC-admin operations. **Must be different from the canonical production service-role key.** | Owner must copy it from the sandbox project's API settings. |
| 5 | Anon key | Sandbox-only publishable key. Prefixed `sb_publishable_` in current Supabase keying. | As (4). |
| 6 | PostgreSQL version alignment | Confirm the sandbox project's Postgres version matches the canonical project's version (to catch version-specific SQL behaviour). | Owner chooses it at project creation; Claude A can only read what's provided. |
| 7 | Region | Does not have to match production, but a nearby region keeps the acceptance runs fast. | Owner decision at project creation. |
| 8 | Written "sandbox approved" instruction | A short owner message confirming: project name, project ref, that Claude A may connect, and the credential delivery channel for items 4–5. | Policy — the correction-pass rules bar credential handling without explicit authorisation. |

## 3. How credentials should be delivered to Claude A

**Preferred flow (no secret touches the chat):**

1. Owner creates a local file `D:\nx\.env.sandbox.local` (not `.env.local`,
   not `.env`) containing the sandbox vars with `NEX_SANDBOX_*` prefixes.
2. Owner confirms in chat that `.env.sandbox.local` has been written and that
   `.gitignore` already excludes `.env*` (it does — verified during
   verification by Claude B's report that `.env*` is the existing pattern).
3. Claude A reads the file only through the harness script, never via Read
   tool. The harness translates `NEX_SANDBOX_*` → the internal Supabase env
   names at script startup, and does so in-process only.

**Rationale:** separating the sandbox vars from the normal env prefix means
the Next.js dev server (`pnpm dev`) cannot accidentally talk to the sandbox,
because `admin()` reads `NEX_SUPABASE_SERVICE_ROLE` and `supabaseEnv()` reads
`NEX_SUPABASE_URL` / `NEX_SUPABASE_ANON_KEY` / `NEX_SUPABASE_PROJECT_REF` —
different names. Only the harness script, which explicitly reads
`NEX_SANDBOX_SUPABASE_URL` etc., can reach the sandbox.

**What Claude A will NOT do:**
- Will not paste service-role keys into chat even to echo them for confirmation.
- Will not commit any env file.
- Will not read `.env.sandbox.local` outside the harness runtime.

## 4. Local tooling required at harness-run time

Already installed (no owner action needed):
- Node.js 26.13.1 (confirmed from the correction-pass test runs)
- pnpm 10.22.0
- TypeScript 5.7.2
- `@supabase/supabase-js` 2.120.1 (already a project dependency)

Not required for Option B:
- Docker / local Postgres container (Option B talks to a real Supabase project;
  the local-Postgres path was Option A, which the owner declined).

## 5. Migrations the harness will apply, in order

The harness applies migrations against the sandbox. **Not against production.**
Order (recorded here so the owner can cross-check against what's in `migrations/`):

```
0001_initial.sql
... (all prior migrations in numerical order; currently 0001–0039)
0040_hq_managed_accounts.sql
0041_hq_operations_ledger.sql
0042_hq_send_as_managed.sql
0043_chat_plane_rpcs.sql      (includes correction-pass edits #4 and #5)
0044_privilege_hardening.sql  (conditionally accepted)
```

Before the harness applies 0044, it runs the three verification queries in
`docs/0044-pg_proc-verification-query.sql` against the sandbox and halts if
query (C) returns any row. This is the pre-apply safeguard the owner
required under 0044's conditional acceptance.

## 6. Harness artefact plan (to be written AFTER sandbox is approved)

The harness is NOT written yet. The plan:

- A single entrypoint `scripts/stage-2-harness.ts`.
- One file per acceptance matrix item M1–M8 under `scripts/stage-2/`.
- Each item writes its transcript to `tmp/stage-2-M<n>.log` (gitignored) and
  prints its exit code (0 = pass, non-zero = fail) to stdout.
- A summary script `scripts/stage-2-summary.ts` compiles M1–M8 results into
  one report for owner review.
- Scripts contain no sandbox credentials — all config via env.

## 7. The exact outstanding owner decisions (short list)

See `docs/stage-2-outstanding-owner-decisions.md` for the enumerated list.

## 8. What happens after the owner provisions + approves the sandbox

1. Claude A writes the harness scripts (first and only authorised code change
   for Stage 2 execution).
2. Claude A runs `scripts/stage-2-harness.ts` against the sandbox.
3. Claude A captures raw exit codes and tail outputs for each of M1–M8.
4. Claude A produces a Stage 2 evidence report following the structure of the
   correction-pass record (per-item PASS/FAIL, file paths, exact commands,
   exit codes).
5. **Claude A stops.** No commit, push, deploy, production access, or
   sandbox tear-down. Owner reviews.

## 9. What this document does NOT do

- Does not authorise Claude A to touch production.
- Does not authorise Claude A to write any code yet (the harness waits for
  sandbox approval).
- Does not authorise Claude A to run against any existing project in the
  owner's Supabase organisation.
- Does not authorise Claude A to request credentials over any channel other
  than the `.env.sandbox.local` flow described in §3, unless the owner
  specifies another channel.

## 10. Status summary for owner at a glance

- Correction pass: **CLOSED** (owner-sealed 2026-12-28).
- Stage 2 Option B: **chosen** by owner.
- Sandbox provisioning: **owner action pending** — eight items in §2.
- Harness code: **not yet written** — gated on sandbox approval.
- Production touch: **forbidden** until all three stages complete and
  owner issues a separate production-release authorisation.
