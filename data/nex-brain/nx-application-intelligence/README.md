# `nx-application-intelligence/` — record family

**Created:** 2026-12-30 by experiment **E0026** under owner seal.

**What this family is**

A NEX-native, machine-queryable index of **existing Claude-authored
and historical NX evidence**. Deterministic. Zero-LLM. Each row has
provenance to its source document (path + SHA-256 + line range) and
to its ingesting experiment.

**What this family is NOT**

- NOT evidence that NEX understands the NX application.
- NOT independently verified.
- NOT a substitute for direct reads of `D:/nx` (currently paused
  behind the E0023 safety gate).
- NOT upgradable to tier A by self-certification; every row stays
  tier B until independent verification is captured.

**Invariants**

1. Only an owner-sealed experiment may add records to this directory.
2. Each record file is bit-reproducible (no embedded timestamps).
3. Each source document tagged with `repository_identity` on one of
   three values: `canonical-nx`, `mixed-legacy-and-canonical`, or
   `legacy-nexapp`.
4. Legacy-NEXAPP content is NEVER presented as canonical-NX evidence.
5. Unknown remains unknown. No fabricated answers.

**Current contents**

| File | Role |
|---|---|
| `evidence-index.schema.json` | Shape of an evidence-index record |
| `evidence-index-2026-12-30.json` | First sealed index, produced by E0026 |
| `user-journeys.schema.json` | Schema only; **no rows** (requires `D:/nx` read) |
| `limitations-of-this-family.json` | Explicit knowledge gaps |

**How to query**

NEX's `E0009/C1` query grammars (16) operate against the ingested
store. To answer *"What do we know about X, and what evidence
supports that knowledge?"*: ask the per-document questions and join
the results against the `sources[]` table in the latest
`evidence-index-*.json` to recover author / date /
`repository_identity` / `evidence_grade`.

Querying that gives a yes-with-provenance against a
`mixed-legacy-and-canonical` source MUST be presented with that
classification; a downstream consumer must not silently promote it to
canonical-NX evidence.
