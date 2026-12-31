# E0029 — Preservation Log

**Sealed 2026-12-31.** This file pins the exact SHA-256 of every
sealed artefact produced by E0029. An independent verifier must be
able to re-hash each file from an unmodified checkout and get the
same digest.

## Pinned artefacts

| Path | SHA-256 | Role |
|---|---|---|
| `docs/nex-brain/experiments/code/E0029/smoke.mjs` | `2b4c44e5306a1065330d70c36b0c02bcedca20feebc833eac74d13c8992814d9` | Harness source — the audit logic itself |
| `docs/nex-brain/experiments/code/E0029/report-2026-12-31.json` | `481ee005c34c1b94d7a60abd03261cf38b98ccc50302a7415c7450e04a8221a6` | Result record — output of the first sealed run |

## Independent verification commands

From the repository root (`D:/nx-brain`):

```bash
sha256sum docs/nex-brain/experiments/code/E0029/smoke.mjs
sha256sum docs/nex-brain/experiments/code/E0029/report-2026-12-31.json
```

Expected output (order may vary):

```
2b4c44e5306a1065330d70c36b0c02bcedca20feebc833eac74d13c8992814d9 *docs/nex-brain/experiments/code/E0029/smoke.mjs
481ee005c34c1b94d7a60abd03261cf38b98ccc50302a7415c7450e04a8221a6 *docs/nex-brain/experiments/code/E0029/report-2026-12-31.json
```

## Reproducibility check

To confirm the report is bit-reproducible — i.e. that re-running the
harness on an unchanged tree produces the same JSON byte-for-byte:

```bash
cd docs/nex-brain/experiments/code/E0029
node smoke.mjs
sha256sum report-2026-12-31.json
```

The second digest MUST equal
`481ee005c34c1b94d7a60abd03261cf38b98ccc50302a7415c7450e04a8221a6`.
Any drift means either (a) a code file in a scanned tree has
changed, (b) the harness has been modified, or (c) a newly-added
file tripped a check.

## Preservation rule

Both files are inside the `docs/nex-brain/experiments/code/**` tree
which is covered by the `-text` entry in `.gitattributes`. Git will
not rewrite line endings on checkout, so the pinned SHA remains
valid across Windows / Unix clones.

## First seal — scope summary

| Field | Value |
|---|---|
| Date sealed | 2026-12-31 |
| Scan roots | `src/`, `scripts/`, `docs/nex-brain/experiments/code/`, `data/nex-brain/self-knowledge/` |
| Code files scanned | 966 (plus `package.json`, 26 entries) |
| Findings (all checks) | 0 |
| Overall result | PASS |
| Authored by | Claude (engineering partner); not independently verified |

## Independence posture

Same posture as E0027: Claude authored the harness, the blocklist,
and the fixture. A pass is self-consistent but not independently
verified. LIM03 of `data/nex-brain/self-knowledge/limitations.json`
applies to this record.
