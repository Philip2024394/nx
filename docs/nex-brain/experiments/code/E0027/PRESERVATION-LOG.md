# E0027 — preservation log

Sealed 2026-12-30 under owner authorisation. Bit-reproducible under
the preservation rule (no embedded wall-clock timestamps in the JSON
artefacts).

Experiment originally authored on 2026-12-30 as **E0026** and renamed
to **E0027** on 2026-12-30 following a parallel-session experiment-ID
collision. See `COLLISION-RECORD.md`.

## Scope boundary

E0027 is an **evidence-index** experiment, not a self-knowledge
record. The sealed index record lives under
`data/nex-brain/nx-application-intelligence/`. The smoke report lives
under this directory.

## E0027-owned artefacts (hash-stable)

| Path | SHA-256 |
|---|---|
| `PHASE-1-AUDIT.md` | `7f6fe007800066ea86ac79fc07c580d83eb698ae75ab1926bf70ee4d8e9b97b1` |
| `COLLISION-RECORD.md` | `a6e33d4b078895fbb1610fb503c39ce602fc330d5c5783d4a7633d677f4927e5` |
| `README.md` | *(see note below)* |
| `VERIFICATION-2026-12-31.md` | *(prose — may be amended; not hash-pinned)* |
| `fixtures/questions.json` | `b8359f2a6680120bcbb5ac1281223b367e276edd9df8cd47fe5f05ae37775de6` |
| `smoke.mjs` | `6bac0517d2a690615c0823f83b60ade0942e7b8bfe45a1cf1e30fb98ff7d81bc` |
| `smoke-report-2026-12-30.json` | `7d30c31f2ea2ba57647acdf3f6c3ba0198b86b47284a34ef9e6e2cba24918857` |
| `probes/additional-queries.json` | `11eca77abb2a1260fdb91448d6eaad0d8c76c3f0a0366b66127fdd07907371b9` |
| `probes/run-probes.mjs` | `72d0d4e225bb3ede2c5107a3e927fec1d5004ce44b687dbe42e237b7b2b3fc5b` |
| `probes/probe-report-2026-12-31.json` | `4ff87ffe10c83b34e2738c21a6d59847026947b20ddea1bea51c2b8cba0f9b54` |

`README.md`'s SHA will drift if further prose is added; the harness
does not depend on it. `VERIFICATION-2026-12-31.md` is a receipt and
is also expected to be amended as further verification evidence
accumulates — it is not hash-pinned.

The probe harness (`probes/run-probes.mjs`) does NOT regenerate the
sealed evidence-index record — it only interrogates the same corpus
and writes a dated probe report. The sealed index SHAs above remain
the authoritative records.

## Sealed evidence-index record (external artefact)

| Path | SHA-256 | Status |
|---|---|---|
| `data/nex-brain/nx-application-intelligence/evidence-index-2026-12-30-e0027.json` | `f90b98775bbb44aaa9825fe1d45088d2f279c422e6c5a370440cc47daed283db` | **Live record for E0027.** |
| `data/nex-brain/nx-application-intelligence/evidence-index-2026-12-30.json` | `48995aecb2023b7c48fff8dab7587ed4e4c40a25157a610ef8dfaa7d9e4f1b92` | **Predecessor, built under former E0026 ID. PRESERVED UNCHANGED per owner directive 2026-12-30.** Never overwrite. |

The predecessor record's `built_by_experiment` field still reads
`E0026`. That is historically correct and is the point of
preservation: altering the record to say `E0027` would change its SHA
and silently rewrite history.

The live record's `predecessor_record_sha256` field pins the
predecessor by its original hash. The two records form an auditable
chain.

Record family skeleton files (schemas, README, limitations) are human
and machine-readable scaffolding; their SHAs will drift as the family
grows under future experiments and are therefore NOT pinned here.
Only the two sealed index records above are hash-stable experimental
outputs.

## Source documents under test (brain-canonical bytes, NOT copied)

| Slug | SHA-256 | Repository identity |
|---|---|---|
| `docs/nex-brain/nx-understanding/01-architecture-snapshot.md` | `29ed52e014cf0b91251b9630ff93bfef90f5355f8b17e471d3da581dde5884ff` | `canonical-nx` |
| `docs/nex-brain/06-nexapp-nx-authority-mapping.md` | `1844e9ec1db45dd487ee9dcb223dd1f67ef2d21a8a3b2348b330231e6939ef04` | `mixed-legacy-and-canonical` |
| `docs/nex-brain/research/R0009-nex-understands-nx.md` | `9bfcdcd8b32f0609a5c5643ab51bfbce2bc3c46519a5d6653525cfb5dcc7747b` | `canonical-nx` |

Each source is verified by `smoke.mjs` at run time (preflight SHA
check). A drifted source causes the harness to exit 2 before any
scoring.

## E0009/C1 dependency hashes pinned at seal time

Identical to the predecessor E0026 seal (C1 unchanged).

| Path | SHA-256 |
|---|---|
| `docs/nex-brain/experiments/code/E0009/C1/mechanism.mjs` | `a9fc10720bf59144bbff665e602a13ace2ec0d71032464a8bff8a85cf090dc47` |
| `docs/nex-brain/experiments/code/E0009/C1/parsers/markdown.mjs` | `e8d7598bafa55c93fefb5a31cf7f67bea636cc5e1f907aef30339732eebbf4c6` |
| `docs/nex-brain/experiments/code/E0009/C1/extractors/structural.mjs` | `ccd33313b9f8e41213f703461de61868ca202fad0ad4f51e93a48454181d8511` |
| `docs/nex-brain/experiments/code/E0009/C1/extractors/declarative.mjs` | `10bf2c577a05563eab0bc56612097a05b5b5f075ca118138a60faf28647f4b8d` |
| `docs/nex-brain/experiments/code/E0009/C1/store/document-store.mjs` | `96a4f819586c79373dec964fb003f44573cd90a6bb1167611410b1cdc41edda3` |
| `docs/nex-brain/experiments/code/E0009/C1/query/document-query.mjs` | `4b8bd8528f43ea293e7dc8019c36a29a3c6feaf4a35a7fc06a6e31e095f63205` |

These are ALSO recorded inside both JSON artefacts under
`pipeline_dependency_hashes` and `dependency_hashes`.

## Verification instructions

From the project root:

```bash
cd docs/nex-brain/experiments/code/E0027
node smoke.mjs                       # must exit 0 with 18/18 passed
sha256sum smoke-report-2026-12-30.json
# expected: 7d30c31f2ea2ba57647acdf3f6c3ba0198b86b47284a34ef9e6e2cba24918857
sha256sum ../../../../../data/nex-brain/nx-application-intelligence/evidence-index-2026-12-30-e0027.json
# expected: f90b98775bbb44aaa9825fe1d45088d2f279c422e6c5a370440cc47daed283db

# Predecessor record integrity check — MUST remain unchanged:
sha256sum ../../../../../data/nex-brain/nx-application-intelligence/evidence-index-2026-12-30.json
# expected: 48995aecb2023b7c48fff8dab7587ed4e4c40a25157a610ef8dfaa7d9e4f1b92
```

Re-runs MUST produce identical report + live-index SHAs. Drift means
one of:
- an embedded timestamp has been re-introduced (preservation rule
  violated);
- `smoke.mjs` or `fixtures/questions.json` changed;
- a source document changed (preflight SHA check fails; artefacts
  are not produced);
- an E0009/C1 source file changed;
- the SOURCE_METADATA table in `smoke.mjs` was edited.

If the **predecessor record's** SHA drifts, that is a far more
serious finding — historical evidence has been silently rewritten.
STOP immediately and report.

In any of those cases: STOP, do not silently re-seal.

## What a pass means

The three Claude-authored NX-side source documents were ingested
unchanged by E0009/C1 and exercised by 18 Claude-authored test
queries spanning six classes (positive, negative, ambiguous,
unsupported, conflicting, rejection). All 18 tests pass. In
particular:

- The two **rejection tests** (RJ1, RJ2) pass: C1 does NOT find
  legacy-NEXAPP terms (`nex-agent-runtime`, `Ed25519`) in the
  canonical-NX direct-snapshot document.
- The **conflicting test** (CF1) passes: a mention of "Supabase" in
  the mixed-source document is reported with
  `repository_identity: mixed-legacy-and-canonical`, not promoted to
  canonical-NX.
- The **unsupported tests** (U1–U3) pass with `unknown`, confirming
  that table-contained data is correctly left out of the index.

## What a pass does NOT mean

- NEX "understands" the NX application.
- NEX has read `D:/nx`. It has not. E0023 remains paused.
- The documents' claims are correct. They are Claude-authored
  prose; tier B only.
- Tables, blockquotes, or code-fence contents are indexed. They are
  not. See `limitations-of-this-family.json` NXAI-L03.
- Any transfer verification or independent verification is achieved.

## Posture on R0009 status

R0009's `research.json` row is appended to reflect that E0027 (née
E0026) produced the first evidence-index record under
R0009-Path-C-Stage-C1 (markdown ingestion over authorised NEX-side
documents). R0009 does NOT advance beyond its existing tier. The
Stage C6 "real `D:\nx` comprehension benchmark" remains unattempted.
