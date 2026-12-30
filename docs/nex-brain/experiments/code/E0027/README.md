# E0027 — NX Application Intelligence Evidence Index

**Status (2026-12-30):** sealed, 18/18 tests passing, bit-reproducible.

**Renamed from E0026 on 2026-12-30** following a parallel-session
experiment-ID collision; see `COLLISION-RECORD.md`. All substantive
logic is unchanged from the pre-rename harness.

## Honest framing

This experiment produces a **machine-queryable index of existing
Claude-authored and historical NX evidence**. It does NOT produce
NEX comprehension of the NX application.

## What this experiment builds

A sealed, bit-reproducible JSON index record under a new record
family at `data/nex-brain/nx-application-intelligence/`. The index
captures, for each of three authorised Claude-authored NX-side
source documents:

- Source provenance (slug, SHA-256, author, date, repository
  identity, evidence grade).
- Fact counts by type extracted by the unchanged E0009/C1 markdown
  pipeline (headings, titles, list items, frontmatter,
  declaratives).
- Known coverage gaps (tables, blockquotes, code fences).
- Per-run honest-framing clauses that refuse to promote tier-B
  content to tier-A.

## Entrypoint

```
docs/nex-brain/experiments/code/E0027/smoke.mjs
```

- Zero-LLM, zero-network, deterministic.
- Imports E0009/C1 unchanged.
- Preflight SHA check on every source document — any drift halts
  the run before any output is produced.
- Emits a smoke report (this directory) and a sealed index record
  (`data/.../evidence-index-2026-12-30-e0027.json`).

## Preserved artefacts

The sealed JSON artefacts are the permanent output. Their SHAs are
pinned in `PRESERVATION-LOG.md`.

| Artefact | Location |
|---|---|
| Live index record | `data/nex-brain/nx-application-intelligence/evidence-index-2026-12-30-e0027.json` |
| Predecessor index (historical, under former E0026 ID) | `data/nex-brain/nx-application-intelligence/evidence-index-2026-12-30.json` — **preserved unchanged** |
| Smoke report | `experiments/code/E0027/smoke-report-2026-12-30.json` |

The predecessor record stays exactly as it was sealed under the
former E0026 ID. Its `built_by_experiment` field still reads
`E0026`. That is historically correct and required by the owner
preservation condition (2026-12-30).

## Verification

See `PRESERVATION-LOG.md` for the exact commands. Short version:

```bash
cd docs/nex-brain/experiments/code/E0027
node smoke.mjs                       # exit 0, 18/18 pass
```

Expected SHAs on re-run:

- `smoke-report-2026-12-30.json` → `7d30c31f...`
- `evidence-index-2026-12-30-e0027.json` → `f90b9877...`
- `evidence-index-2026-12-30.json` (predecessor) → `48995aec...` *(must not change)*

## Scope of what a pass claims

See `PHASE-1-AUDIT.md` §6. Short version: tier B, Claude-authored
ground truth, no independent verification, no `D:/nx` access, E0023
remains paused.

## Scope of what a pass does NOT claim

NEX understands NX. It does not. This is a *pre-condition* for the
primary mission (NX Application Intelligence), not its completion.

## Related

- `COLLISION-RECORD.md` — why this experiment is E0027 and not
  E0026.
- `PHASE-1-AUDIT.md` — pre-build audit of the three source documents
  and the repository-identity trap.
- `PRESERVATION-LOG.md` — all SHAs, the predecessor-integrity check,
  and verification commands.
