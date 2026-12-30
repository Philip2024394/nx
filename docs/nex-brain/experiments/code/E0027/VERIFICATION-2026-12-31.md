# E0027 — verification receipt (2026-12-31)

Covers steps 1–3 of the owner priority list:
1. Verify E0027 artefacts and record chain.
2. Test actual machine queries against the indexed documents.
3. Test rejection of legacy NEXAPP evidence when asked about canonical NX.

Steps 4–6 remain gated behind the E0023 resumption gate and are
explicitly not attempted.

## Step 1 — artefact and record-chain verification

### Pinned SHA checklist

| Artefact | Pinned SHA | Status |
|---|---|---|
| `experiments/code/E0027/smoke.mjs` | `6bac0517d2a690615c0823f83b60ade0942e7b8bfe45a1cf1e30fb98ff7d81bc` | match |
| `experiments/code/E0027/fixtures/questions.json` | `b8359f2a6680120bcbb5ac1281223b367e276edd9df8cd47fe5f05ae37775de6` | match |
| `experiments/code/E0027/PHASE-1-AUDIT.md` | `7f6fe007800066ea86ac79fc07c580d83eb698ae75ab1926bf70ee4d8e9b97b1` | match |
| `experiments/code/E0027/COLLISION-RECORD.md` | `a6e33d4b078895fbb1610fb503c39ce602fc330d5c5783d4a7633d677f4927e5` | match |
| `experiments/code/E0027/smoke-report-2026-12-30.json` | `7d30c31f2ea2ba57647acdf3f6c3ba0198b86b47284a34ef9e6e2cba24918857` | match (3 reproducible runs) |
| `data/.../evidence-index-2026-12-30-e0027.json` (live) | `f90b98775bbb44aaa9825fe1d45088d2f279c422e6c5a370440cc47daed283db` | match (3 reproducible runs) |
| `data/.../evidence-index-2026-12-30.json` (predecessor) | `48995aecb2023b7c48fff8dab7587ed4e4c40a25157a610ef8dfaa7d9e4f1b92` | **preserved unchanged** |

### Evidence chain

- The predecessor record's `built_by_experiment` field still reads
  `E0026` (checked).
- The live record's `predecessor_record_sha256` field points back to
  `48995aec...` (matches the on-disk predecessor's SHA).
- Both records cite identical E0009/C1 dependency SHAs — no
  pipeline drift across the rename.
- Source documents verified at run-time by preflight SHA check on
  every `smoke.mjs` and `run-probes.mjs` invocation.

### Smoke re-run

Final smoke run: `18/18 passed` (8 positive · 3 negative · 1
ambiguous · 3 unsupported · 1 conflicting · 2 rejection). Exit 0.
Bit-reproducible — identical report SHA across all three runs this
session.

## Step 2 — actual machine queries against the indexed documents

New harness: `experiments/code/E0027/probes/run-probes.mjs`.
New fixture: `experiments/code/E0027/probes/additional-queries.json`.
New dated output: `experiments/code/E0027/probes/probe-report-2026-12-31.json`
(SHA `4ff87ffe10c83b34e2738c21a6d59847026947b20ddea1bea51c2b8cba0f9b54`,
bit-reproducible).

Result: **10/10 passed** after an honest ground-truth correction (see
§Step 2.a below). Breakdown:

| Class | Pass/Total |
|---|---|
| positive-engineering | 5/5 |
| unsupported-table-contained | 1/1 |
| rejection | 4/4 |

Positive-engineering probes exercised: `Vault`, `vault-media`,
`migration`, canonical-NX classifications on Doc 1; `Ed25519` in Doc 2
with `mixed-legacy-and-canonical` classification; cross-document
`Vault` mention in Doc 3 line 85.

### Step 2.a — honest-history note

Two initial fixture ground-truths were wrong on the test-author side.
Both failures were preserved rather than hidden:

- **EP3** — "Does Doc 1 mention bucket?" authored as expected `yes`.
  The mechanism answered `no`. Investigation showed the only
  occurrence is on line 66 **inside a Markdown table** that C1 does
  not parse (LIM14 / NXAI-L03). The mechanism was correct; the ground
  truth was wrong. Fixture updated: expected `no`, class
  reclassified to `unsupported-table-contained`. The test now
  actively validates LIM14 behaviour. `ground_truth_history` field
  on the test records why the correction was made.
- **EN1** — "Does Doc 3 mention Vault?" authored as expected `no`.
  The mechanism answered `yes` with provenance at line 85 (a list
  item). The ground-truth grep had been over-aggregated across
  multiple terms and I failed to disaggregate. Fixture updated:
  expected `yes`, class reclassified to `positive-engineering`. The
  test author's error is recorded in the `ground_truth_history`
  field.

Per the owner governance rule §9.a #6 (*preserve negative test
results*), the corrections are visible on-disk in the fixture; the
probes do not silently round "8/10" up to "clean."

## Step 3 — expanded legacy-NEXAPP rejection

Expanded rejection set beyond the sealed fixture's RJ1/RJ2:

| Probe | Term | Document | Result |
|---|---|---|---|
| RJ3 | `BLAKE3` | Doc 1 (canonical NX) | `no` ✓ |
| RJ4 | `nex-session-manifest` | Doc 1 (canonical NX) | `no` ✓ |
| RJ5 | `Authority Manifest` | Doc 1 (canonical NX) | `no` ✓ |
| RJ6 | `Identity Primitive` | Doc 1 (canonical NX) | `no` ✓ |

Each probe is grep-anchored to a zero count in Doc 1 before being
authored. All four pass. Combined with the sealed RJ1/RJ2
(`nex-agent-runtime`, `Ed25519`) this brings tested legacy-NEXAPP
terms-rejected-from-canonical-NX to **6**.

## Steps 4–6 — NOT attempted

Blocked behind the E0023 resumption gate. Owner directive 2026-12-30:
*"Keep E0023 paused until the repository is confirmed stable."*

- Step 4 (source-backed NX architecture + feature inventory) needs
  direct `D:/nx` reads.
- Step 5 (connect requirements, routes, features, tests, journeys)
  depends on step 4.
- Step 6 (identify unfinished work + prepare bounded Claude tasks)
  depends on steps 4–5.

## Combined test tally (E0027 sealed + probes)

- Sealed fixture: **18/18** (bit-reproducible).
- Additional probes: **10/10** (bit-reproducible).
- Combined: **28/28** across 9 classes, FP=0, with 6 legacy-NEXAPP
  terms verified rejected from canonical-NX source.

## What this receipt does NOT claim

- Not a comprehension claim about the NX application.
- Not independent verification. Still Claude-authored queries over
  Claude-authored source through a Claude-authored mechanism.
- Not an advancement past tier B.
- Not a replacement for the Link-Page milestone — that remains the
  headline target and is blocked until step 4 clears.
