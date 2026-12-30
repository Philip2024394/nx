# E0027 — collision record

**Sealed 2026-12-30 by owner Philip.**

This record exists because two parallel Claude sessions, both
authorised on 2026-12-30, independently chose the same experiment ID
(`E0026`) for incompatible scopes.

## The two experiments

| Session | Scope | Owner authorisation |
|---|---|---|
| **A** (this session) | NX Application Intelligence Evidence Index — build a NEX-native machine-queryable index of authorised Claude-authored NX-side documentation. | Owner-sealed 2026-12-30, verbatim: *"APPROVED — proceed with E0026, NX Application Intelligence Evidence Index."* |
| **B** (parallel session) | Reusable prose reader + Book 016 end-to-end processing — build a Markdown/HTML prose reader, ingest Book 016 (Rust Programming Language) through E0009/C1, test retrieval, build cross-chapter index. | Owner-sealed 2026-12-30, "Read/Understand/Verify directive" (seen in session B's own README). |

Both sessions wrote into `experiments/code/E0026/` in parallel.
Session A wrote `PHASE-1-AUDIT.md`, `fixtures/questions.json`,
`smoke.mjs`, `smoke-report-2026-12-30.json`, `PRESERVATION-LOG.md`.
Session B wrote `README.md`, `cross-chapter.mjs`,
`ingest-book-016.mjs`, `retrieval-test.mjs`, `step6-sealed-run.mjs`,
`retrieval-test-report-2026-12-30.json`, `step7-claudeB-briefing.md`,
`readers/*.mjs`, `persistence/store-serializer.mjs`.

Session A reported the collision rather than overwriting session B's
work. The owner approved resolution **Option 1** on 2026-12-30:

> **Rename the NX Application Intelligence Evidence Index experiment
> to E0027. The parallel Book 016 session keeps E0026. This is the
> cleanest resolution because neither session needs to surrender or
> rewrite its work.**
>
> **Preservation condition:** *do not silently alter the already
> sealed evidence-index record. Its existing SHA-256 is part of the
> evidence history.*

## What the rename does

1. **A new experiment directory** at
   `docs/nex-brain/experiments/code/E0027/` is created and holds the
   live, forward-going version of session A's work (`smoke.mjs`,
   `fixtures/questions.json`, `PHASE-1-AUDIT.md`, this record,
   `README.md`, `PRESERVATION-LOG.md`, and the re-run
   `smoke-report-2026-12-30.json`).
2. **A new live sealed index record** at
   `data/nex-brain/nx-application-intelligence/evidence-index-2026-12-30-e0027.json`
   is produced by `E0027/smoke.mjs`. `built_by_experiment` in that
   record reads `E0027` and `predecessor_experiment_id` reads
   `E0026`.
3. **The predecessor sealed index record**
   `data/nex-brain/nx-application-intelligence/evidence-index-2026-12-30.json`
   (SHA-256 `48995aecb2023b7c48fff8dab7587ed4e4c40a25157a610ef8dfaa7d9e4f1b92`)
   is **not touched**. Its `built_by_experiment` field continues to
   read `E0026` because that is historically what the experiment was
   called when it was sealed. The owner preservation condition
   requires this.
4. **Session A's original files in `experiments/code/E0026/`** are
   left in place (not deleted) as historical evidence of what
   happened. Session B's files are not touched.

## Mapping between the original and renamed artefacts

| Original path (E0026, historical) | New path (E0027, live) | Reason |
|---|---|---|
| `experiments/code/E0026/PHASE-1-AUDIT.md` | `experiments/code/E0027/PHASE-1-AUDIT.md` | Copied with §0 rename note; body text updated to say "E0027" going forward. |
| `experiments/code/E0026/fixtures/questions.json` | `experiments/code/E0027/fixtures/questions.json` | Copied with `experiment` field updated to `E0027` and `renamed_from`/`renamed_on` keys added. |
| `experiments/code/E0026/smoke.mjs` | `experiments/code/E0027/smoke.mjs` | Copied with experiment ID, output filename, and header note updated. |
| `experiments/code/E0026/smoke-report-2026-12-30.json` | `experiments/code/E0027/smoke-report-2026-12-30.json` | Re-produced by running the renamed harness. New SHA. |
| `experiments/code/E0026/PRESERVATION-LOG.md` | `experiments/code/E0027/PRESERVATION-LOG.md` | Rewritten to pin the new SHAs and reference the predecessor. |
| `data/nex-brain/nx-application-intelligence/evidence-index-2026-12-30.json` | *(same path — preserved)* | **Not altered.** Historical evidence of what was sealed under the E0026 ID. |
| — (none) | `data/nex-brain/nx-application-intelligence/evidence-index-2026-12-30-e0027.json` | New live record under the E0027 ID. |

## Why evidence integrity is the point, not file hygiene

The owner stated explicitly: *"This is not just a naming problem. It
is an evidence-integrity problem. NEX must be able to distinguish
two experiments, preserve exactly what happened, and maintain
traceability without rewriting history."*

- The predecessor record's SHA is a public identity. If it were
  edited to say `built_by_experiment: E0027`, that SHA would change,
  and any future verifier re-computing the hash would detect "drift"
  that was in fact silent re-sealing. We decline that.
- The new record's `predecessor_record_sha256` field pins the old
  record by its original hash. The two records form an auditable
  chain: run the predecessor's hash, confirm it matches, read the new
  record's pointer back to it.
- NEX going forward should query `evidence-index-2026-12-30-e0027.json`
  as the live record. The predecessor is reference-only.

## STOP vs resolve — this session's posture

The owner noted: *"I also consider the STOP decision a positive sign:
the session detected a governance conflict and reported it instead of
trying to resolve it by overwriting another session's work."*

This is recorded for the auto-memory as a feedback entry
(`feedback_collision_posture.md`): on a parallel-session conflict,
stop and report rather than self-resolving; wait for owner decision;
never touch the other session's files.
