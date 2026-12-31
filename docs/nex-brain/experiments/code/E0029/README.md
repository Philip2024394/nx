# E0029 — Zero-LLM Dependency Audit Harness

**Status (2026-12-31):** sealed, 4/4 checks pass, bit-reproducible.

## Honest framing

This experiment **mechanises** NEX's foundational zero-LLM invariant.
Before E0029 the claim "NEX has no LLM runtime dependencies" was
folklore — supported by code review but not by an automated check.
E0029 makes that claim deterministically verifiable on every run.

E0029 does NOT produce new NEX intelligence. It guards the boundary
within which NEX's existing classical-NLP intelligence must stay.

## What this experiment builds

A sealed, bit-reproducible Node.js harness that scans every code
file in the NEX repository for LLM runtime dependencies across four
axes:

| Check | What it scans | Blocklist |
|---|---|---|
| **C1** | `package.json` dependencies + devDependencies | 24 LLM SDK packages (anthropic, openai, cohere, mistral, together, replicate, huggingface, langchain, llamaindex, ollama, google-generative-ai, groq) |
| **C2** | ES static imports, dynamic imports, CommonJS `require()` across all `.js/.mjs/.cjs/.ts/.tsx/.jsx` under `src/`, `scripts/`, `docs/nex-brain/experiments/code/`, `data/nex-brain/self-knowledge/` | same 24 modules |
| **C3** | `process.env.*` reads (comments and string literals stripped) | 12 LLM API-key environment variable names |
| **C4** | Raw endpoint strings | 9 LLM provider API hostnames |

Scope boundaries:
- Scans **only code files**. `.json`, `.md`, `.txt` are excluded.
- Skips `node_modules`, `.next`, `.git`, `dist`, `build`, `.vercel`,
  `.wrangler`, `coverage`, `.turbo`.
- Self-excludes the auditor file (`smoke.mjs`) from scans — it must
  reference the blocked strings to do its job. Any other file
  that mentions a blocked module or endpoint is still flagged.

## Entrypoint

```
docs/nex-brain/experiments/code/E0029/smoke.mjs
```

- Pure Node.js stdlib. No imports from NEX internals.
- Zero network, zero LLM, zero shell.
- Deterministic file traversal (sorted directory reads).
- No wall-clock timestamp in output JSON.
- Re-runs produce identical SHA-256 on an unchanged tree.

## First seal (2026-12-31)

| Scope | Count |
|---|---|
| Scan roots | 4 |
| Code files scanned | 966 |
| `package.json` entries scanned | 26 |
| Findings (all four checks combined) | **0** |

Zero LLM runtime dependencies detected across the entire NEX code
surface.

## Preserved artefacts

| Artefact | SHA-256 |
|---|---|
| `smoke.mjs` | `2b4c44e5306a1065330d70c36b0c02bcedca20feebc833eac74d13c8992814d9` |
| `report-2026-12-31.json` | `481ee005c34c1b94d7a60abd03261cf38b98ccc50302a7415c7450e04a8221a6` |

SHAs are also pinned in `PRESERVATION-LOG.md`.

## Verification

```bash
cd docs/nex-brain/experiments/code/E0029
node smoke.mjs                       # exit 0 on pass; exit 1 on any finding
```

Expected report SHA on re-run (bit-reproducible on an unchanged tree):
`481ee005c34c1b94d7a60abd03261cf38b98ccc50302a7415c7450e04a8221a6`

## What a pass claims

- The *code surface scanned* contains no runtime LLM dependencies as
  of the SHA-pinned on-disk state.
- The invariant is mechanically verifiable from this point forward.

## What a pass does NOT claim

- Does not catch dynamic imports whose module path is constructed at
  runtime (e.g. `import(variableName)`). The regex requires a
  string-literal module name.
- Does not catch LLM calls made via raw `fetch()` to opaque URLs
  stored in environment variables. Check C4 only catches known
  provider hostnames when they appear as source-literal strings.
- Does not prove the harness itself is correct. Same tier-4
  limitation as every other verifier: a non-Claude party re-reading
  the harness and re-running it is still outstanding.
- Does not promote NEX past tier B on the independence axis.

## Classification

- **Record family:** experiments → zero-LLM invariant
- **Tier:** tier 3 (sealed JSON on disk with pinned SHA)
- **Independence:** not independently verified (LIM03 applies)

## Related

- `data/nex-brain/self-knowledge/limitations.json` — LIM03 (zero
  capabilities independently verified) applies here too; a future
  non-Claude run against this harness would advance it toward
  tier 4.
- `docs/nex-brain/research/R0016-zero-llm-audit-harness.md` — the
  research thread that proposed this experiment.
