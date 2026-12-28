# Stage 2 — Outstanding Owner Decisions

Prepared 2026-12-28. Companion to
`docs/stage-2-sandbox-provisioning-requirements.md`.

Short, enumerated list of decisions that block the start of Stage 2 execution.
Each has options and a recommendation so the owner can decide quickly.
None of these can be defaulted — the "defaulted-policy-is-not-approved-policy"
rule applies.

---

## D1 — Sandbox Supabase project creation

**Decision:** The specific project the sandbox will live in.

| Option | Description |
|---|---|
| A | Owner creates a brand-new Supabase project (recommended) |
| B | Owner re-purposes an existing project that is not canonical and not nexapp |

**Recommendation:** **A**. New project = guaranteed clean slate = zero risk of
leftover data or schema from another workstream biasing the acceptance results.

**Needed if A:** project name, project ref, URL, region, Postgres version.
**Needed if B:** same four items + explicit written confirmation that the
project has no other current use.

---

## D2 — PostgreSQL version alignment

**Decision:** What Postgres version the sandbox runs.

| Option | Description |
|---|---|
| A | Match the canonical NX project's Postgres version exactly (recommended) |
| B | Use the current Supabase default and accept version drift |

**Recommendation:** **A**. Version-specific behaviour (e.g. new default search
paths, altered `search_path` escaping) can hide behind version drift and
invalidate the acceptance.

**Owner action:** confirm the canonical project's Postgres major version (from
the Supabase Dashboard → Project Settings → Infrastructure), and provision
the sandbox with the same major version.

---

## D3 — Credential delivery channel

**Decision:** How the sandbox service-role key and anon key reach Claude A.

| Option | Description |
|---|---|
| A | Owner writes `D:\nx\.env.sandbox.local` with `NEX_SANDBOX_*` prefixed vars (recommended) |
| B | Owner pastes the keys directly into chat for Claude A to write to the env file |
| C | Owner uses a secrets manager (1Password CLI, etc.) that Claude A invokes at harness time |

**Recommendation:** **A**. Keys never touch the chat transcript. Lowest
disclosure surface. Also aligns with the existing `.env*` git-ignore pattern.

**Owner action if A:** write the file with the following keys (values are
owner-provided; Claude A will never see them outside the harness runtime):

```
NEX_SANDBOX_SUPABASE_URL=https://<sandbox-ref>.supabase.co
NEX_SANDBOX_SUPABASE_PROJECT_REF=<sandbox-ref>
NEX_SANDBOX_SUPABASE_ANON_KEY=<sandbox-anon-key>
NEX_SANDBOX_SUPABASE_SERVICE_ROLE=<sandbox-service-role-key>
```

---

## D4 — Pre-0044 pg_proc verification behaviour

**Decision:** What the harness does if the `docs/0044-pg_proc-verification-query.sql`
query (C) returns any row against the sandbox.

| Option | Description |
|---|---|
| A | Harness halts and reports the gap; owner decides allowlist update before re-run (recommended) |
| B | Harness proceeds anyway and reports the gap in the final report |

**Recommendation:** **A**. 0044 was conditionally accepted specifically on the
condition that no SECURITY DEFINER function in the target database escapes the
allowlist. Proceeding past a gap defeats that condition.

---

## D5 — Harness output locations

**Decision:** Where harness logs and the final report are written.

| Option | Description |
|---|---|
| A | `tmp/stage-2-*.log` (gitignored) + `docs/stage-2-evidence-report.md` (versioned) (recommended) |
| B | All output under `tmp/` and nothing in `docs/` |
| C | Every artefact in `docs/` (no `tmp/`) |

**Recommendation:** **A**. Raw transcripts stay out of git history (large and
duplicative), but the human-readable evidence report is versioned alongside
the correction-pass record for audit purposes.

**Note:** `tmp/` is already gitignored (checked during the correction pass).

---

## D6 — Fixture data for the sandbox

**Decision:** Whether the harness seeds the sandbox with any fixture users
before running M1–M8, or operates against an empty database.

| Option | Description |
|---|---|
| A | Minimal synthetic fixture: two HQ-managed users + two regular users + one blocked-status conversation. Harness-controlled; never uses real data. (recommended) |
| B | Empty database — every test creates its own data |
| C | Import a sanitised snapshot of production (NOT recommended — scope creep) |

**Recommendation:** **A**. Smallest fixture that lets every acceptance matrix
item run end-to-end. Fixture creation lives in the harness code; no
manual SQL by the owner.

---

## D7 — Scope of the "acceptance report"

**Decision:** The granularity of the final Stage 2 evidence report.

| Option | Description |
|---|---|
| A | Per-matrix-item PASS/FAIL table + exact command + exit code + tail of transcript per item (recommended) |
| B | Pass/fail summary only |
| C | Full transcript inline |

**Recommendation:** **A**. Matches the correction-pass record format the
owner already accepted. Enough evidence for independent review without the
log-noise that would push the report past readable length.

---

## D8 — What happens if any of M1–M8 fails

**Decision:** Does Claude A continue after an M-item fails, or halt immediately?

| Option | Description |
|---|---|
| A | Continue all remaining items, report every outcome (recommended) |
| B | Halt at the first failure |

**Recommendation:** **A**. Owner gets the full picture of what passes and
what fails in one pass, rather than a drip feed. Failure of one item does
not invalidate information from independent items (e.g. M2 grants check
is independent of M3 idempotency).

**Note:** Option A does NOT mean Claude A attempts fixes. Fixes are out of
scope for Stage 2 execution — all failures are reported, none are repaired
without a separate owner authorisation.

---

## D9 — Post-sandbox lifecycle

**Decision:** What happens to the sandbox after the evidence report lands.

| Option | Description |
|---|---|
| A | Owner leaves sandbox provisioned until Stage 3 decision is made (recommended for fast iteration) |
| B | Owner tears down sandbox immediately after Stage 2 report |
| C | Sandbox becomes a permanent integration-test environment |

**Recommendation:** **A**. Keeps the door open for re-runs if Stage 3 raises
questions, without committing to permanent sandbox costs. Claude A does NOT
tear the sandbox down — that remains an owner action.

---

## Summary table

| ID | Decision | Default assumption if silent | Recommended choice |
|---|---|---|---|
| D1 | Sandbox project | — | New project |
| D2 | Postgres version | — | Match canonical |
| D3 | Credential delivery | — | `.env.sandbox.local` |
| D4 | pg_proc gap behaviour | — | Halt on gap |
| D5 | Output location | — | `tmp/` + `docs/` |
| D6 | Fixture data | — | Minimal synthetic |
| D7 | Report scope | — | Per-item with exit codes |
| D8 | On M-item failure | — | Continue, report all |
| D9 | Post-report sandbox | — | Leave provisioned |

The "no default" column is deliberate — per the `feedback_defaulted_policy_not_approved.md`
memory, nothing here will be defaulted to a choice without an explicit owner answer.

---

## What Claude A does next

Nothing executable until the owner responds to this list. Specifically:

- Does NOT write harness code yet.
- Does NOT touch any env file.
- Does NOT access any Supabase project — not canonical, not sandbox (because
  there is none yet), not nexapp.
- Does NOT reconcile the unrelated working-tree changes that Claude B flagged
  during verification; those stay as-is until the owner addresses them.
- DOES remain available to answer clarifying questions about any of D1–D9
  without making the decisions on the owner's behalf.
