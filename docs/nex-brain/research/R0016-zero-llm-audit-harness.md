---
title: Zero-LLM dependency audit harness
id: R0016
status: in_execution
date: 2026-12-31
author: Claude (engineering partner)
---

# R0016 — Zero-LLM dependency audit harness

## 1. Problem

NEX's foundational invariant is that it carries **zero LLM runtime
dependencies**. Before this thread, the invariant was defended by
code review and by the owner's standing policy — not by any
programmatic check. A single future edit introducing
`import { Anthropic } from '@anthropic-ai/sdk'` would silently
violate the invariant.

The invariant is load-bearing: if NEX ever smuggles in an LLM call,
every "zero-LLM" claim across the sealed self-knowledge records
becomes false, and every tier-3 result loses its provenance
guarantee.

## 2. Proposal

Build a sealed Node.js harness that scans every code file in the
NEX repository on each run and fails on any match against four
blocklists:

- **Modules:** 24 known LLM SDK package names (anthropic, openai,
  cohere, mistralai, together-ai, replicate, huggingface,
  langchain, llamaindex, ollama, @google/generative-ai, groq-sdk,
  and scoped variants).
- **Environment keys:** 12 LLM API-key names
  (`ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY`, etc.).
- **Endpoints:** 9 LLM provider API hostnames
  (`api.anthropic.com`, `api.openai.com`,
  `generativelanguage.googleapis.com`, etc.).
- **package.json:** both `dependencies` and `devDependencies`.

The harness must be:

- **Deterministic** — sorted directory walks, sorted findings,
  no wall-clock timestamp in output.
- **Zero-network, zero-LLM, zero-shell.**
- **Pure Node.js stdlib** — no dependency on NEX internals, so the
  auditor stays independent of what it audits.
- **Self-excluding** — the auditor references the blocked strings
  to do its job; it must exempt itself from its own scan.

## 3. Experiment

**Experiment ID:** E0029 (E0028 is collision-blocked per prior
parallel-session discipline).

**Location:** `docs/nex-brain/experiments/code/E0029/`

**Entrypoint:** `smoke.mjs`

**Output:** `report-2026-12-31.json` plus console log; exit 0 on
clean pass, exit 1 on any finding.

**Scan roots:**
1. `src/` — Next.js app, API routes, library layer
2. `scripts/` — admin scripts
3. `docs/nex-brain/experiments/code/` — all experiment harnesses
4. `data/nex-brain/self-knowledge/` — the self-knowledge verifier

**Skipped:** `node_modules`, build artefacts, VCS metadata, dev
tool caches.

## 4. First sealed result (2026-12-31)

| Field | Value |
|---|---|
| Code files scanned | 966 |
| `package.json` entries scanned | 26 |
| C1 — dep scan | PASS (0 findings) |
| C2 — import scan | PASS (0 findings) |
| C3 — env-var scan | PASS (0 findings) |
| C4 — endpoint scan | PASS (0 findings) |
| Overall | **PASS** |
| Harness SHA-256 | `2b4c44e5306a1065330d70c36b0c02bcedca20feebc833eac74d13c8992814d9` |
| Report SHA-256 | `481ee005c34c1b94d7a60abd03261cf38b98ccc50302a7415c7450e04a8221a6` |

**Conclusion:** The zero-LLM invariant holds across the full
on-disk code surface as of the sealed SHA. It is now
mechanically verifiable rather than merely asserted.

## 5. Honest boundaries

- **Static scan only.** Does not catch LLM dependencies introduced
  via dynamic imports whose module path is constructed at runtime
  (`import(variable)`).
- **Known endpoints only.** Does not catch LLM calls made via
  `fetch()` to opaque URLs stored in env vars not on the blocklist.
- **Self-consistency, not independence.** Claude authored the
  harness, the blocklists, and the fixture; a clean pass is
  self-consistent but not independently verified. LIM03 of
  `limitations.json` applies here too.

## 6. Tier status

- tier_1_proposal: YES (this document)
- tier_2_experiment_conducted: YES (E0029 ran)
- tier_3_result_measured: YES (sealed JSON on disk with pinned SHA)
- tier_4_independently_verified: NO (non-Claude re-run outstanding)

## 7. Future work

- **Dynamic-import coverage** — add a runtime tracer that logs the
  module paths of every dynamic import across a staged test run.
- **Generic fetch audit** — extend C4 with a widened pattern that
  flags `fetch(` call sites to any URL and requires explicit
  allow-list classification of each destination.
- **CI integration** — once the harness is independently verified,
  add it as a mandatory pre-commit check so no change can enter
  the sealed trees without passing the audit.

## 8. Relationship to other threads

- **R0009** (NEX understands NX) — independent workstream; this
  thread guards the invariant under which R0009's capabilities
  must operate.
- **R0015** (native evidence composition) — independent workstream;
  E0028 is the proposed experiment there, which is why E0029 was
  chosen here.
- **LIM03, LIM12, LIM15** (independence limits) — this thread
  does not resolve any of them. A future non-Claude run of the
  harness is the path to lifting independence.
