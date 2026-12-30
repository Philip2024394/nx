---
title: R0015 — Native evidence composition over atomic C1 facts
id: R0015
status: draft
authored_by: Claude (external R&D partner)
authored_on: 2026-12-31
cite: STANDING AUTHORITY — CONTINUOUS NEX NATIVE INTELLIGENCE RESEARCH, TRAINING, DEVELOPMENT AND EVIDENCE-BASED VERIFICATION.
---

# R0015 — Native evidence composition over atomic C1 facts

> **Terminology warning.** The owner directed 2026-12-30/31 that the
> next bounded work include *"preparing the C2 native
> evidence-composition proposal."* That "C2" is NOT R0009's Path-C
> Stage C2 (which is JSON & config ingestion). This proposal
> introduces a **separate** research thread — an orthogonal mechanism
> that composes atomic facts (produced by any R0009 Path-C stage,
> starting with C1) into higher-order evidence structures. To avoid
> ID collision this thread is R0015 and its proposed experiment is
> E0028 (not R0009-Path-C-Stage-C2).

## 1. Question

Can NEX deterministically compose atomic C1 facts (headings, list
items, declarative sentences, frontmatter values) into higher-order
evidence structures with preserved provenance, preserved honest
`unknown`, and preserved repository-identity classification — without
reading new source material, without LLMs, and without promoting
tier-B inputs to tier-A conclusions?

## 2. Prior state

NEX currently can (as of E0027, tier B over Claude-authored source):

- Extract atomic facts from Markdown per E0009/C1 (headings, titles,
  list items, frontmatter, 7 declarative shapes).
- Query the resulting store with 16 Q-grammars (mention, title,
  heading count, section-of-mention, etc.).
- Preserve per-source provenance and repository-identity through
  simple hits.
- Refuse to find legacy-NEXAPP terms in canonical-NX source (RJ1–RJ6
  verified).
- Correctly return `unknown` for table-contained content (LIM14 /
  NXAI-L03 — U1–U3 and EP3 verified).

NEX currently cannot:

- Combine multiple atomic facts into a composed claim (e.g. "Doc 1
  heading 3 names the Canonical Supabase project AND Doc 1 list item
  at line 66 enumerates the live buckets" → "Canonical NX Supabase
  project has buckets {images, vault-media, link-page-library}").
  See `capability-register.md` — composition is not a listed
  capability.
- Propagate repository-identity through multi-fact composition. If
  fact A is canonical-NX and fact B is mixed-legacy-and-canonical,
  the composed claim's identity is currently undefined.
- Report composed-claim provenance. Even if composition were
  performed by hand in a harness (as E0027 effectively does when
  reasoning about queries), the composed answer currently has no
  on-disk record.

All of this bounds how far E0027's Link-Page-question milestone can
be met: the owner's target question is itself a composed query
("what do we know about X, with evidence, distinguishing historical
from verified, identifying unknowns"). It requires composition over
atomic facts.

## 3. Candidate approaches

Three honest candidates. Each is zero-LLM and operates on a C1-shaped
fact store; none reads D:/nx (E0023 stays paused). Each is deterministic.

### Approach A — Subject-keyed join

- **Call path (NEX-native):** `compose(store, recipe)` → `evidenceGraph`.
  Recipe names a subject (e.g. `"Canonical Supabase project"`) and a
  set of fact-types to collect (`doc_heading`, `doc_list_item`,
  `doc_declarative`). Compose = union of all facts whose subject
  string matches (deterministic case-fold + punctuation-strip).
  Output = one evidence-graph node per subject, with child fact IDs
  as composed provenance.
- **Expected mechanism of improvement:** moves NEX from
  one-fact-one-answer to multi-fact-one-claim without inference. The
  composition is a mechanical join, not a judgement.
- **Expected failure modes:**
  - Subject strings don't match across documents when the authors
    used different phrasings. Composition misses obvious joins.
  - Over-matching when a subject string is ambiguous (e.g. "Vault"
    appears in Doc 1 as an NX surface AND in Doc 3 as a question
    category — see EN1 and the Doc 3 line 85 ground-truth history).
    Composition would lump them without disambiguation.
- **Expected measurement:** a composed-evidence harness (E0028)
  with:
  - positive composition probes (subjects with multi-fact support in
    one document);
  - cross-document composition probes (subjects appearing in both
    Doc 1 and Doc 3);
  - rejection probes (subjects whose only matches are in table
    content — composed claim must remain `unknown`);
  - identity-propagation probes (subjects with mixed-source hits —
    composed claim must inherit `mixed-legacy-and-canonical`, never
    `canonical-nx`).

### Approach B — Section-scoped composition

- **Call path (NEX-native):** `compose(store, recipe)` collects facts
  by **enclosing heading** rather than by subject string. Recipe
  names a heading path (e.g. `Doc 1 → ## 3. Canonical Supabase
  project`) and composes every fact whose provenance line range
  falls within that heading's scope.
- **Expected mechanism of improvement:** structural rather than
  lexical. More robust to phrasing variation, more faithful to the
  author's intended grouping.
- **Expected failure modes:**
  - Heading scope is fuzzy at document boundaries; nested headings
    need unambiguous rules.
  - Cross-document composition becomes harder — a section in Doc 1
    doesn't have a natural counterpart in Doc 2.
- **Expected measurement:** same test shape as A, but recipe inputs
  are heading paths instead of subject strings.

### Approach C — Hybrid: section-scoped with cross-document subject join

- **Call path (NEX-native):** compose within each document by
  section (Approach B), then do a cross-document subject join
  (Approach A) over the section-scoped bundles. A composed claim is
  one section's content from Doc X *plus* any lexically-matched
  section's content from Doc Y, with identity propagation.
- **Expected mechanism of improvement:** keeps the structural
  faithfulness inside a document and adds controlled cross-document
  reach.
- **Expected failure modes:** more rules → more corners. The
  identity-propagation table becomes load-bearing.

## 4. Comparative analysis

| Axis | A (subject-keyed) | B (section-scoped) | C (hybrid) |
|---|---|---|---|
| Expected gain | medium | medium | highest |
| Risk of regression on E0027 probes | low (independent harness) | low | low |
| Implementation cost in authorised scope | ~1 module | ~1 module | ~2 modules + join table |
| Transfer risk (zero-LLM invariant) | none | none | none |
| Honest-unknown preservation | easy to state | easy to state | easy but more rule surface |
| Clarity of composed-claim provenance | per-fact list | per-section bundle | mixed; needs explicit field for which composition stage emitted the claim |

C is the most capable but also the one most at risk of accreting
undocumented identity-propagation rules. A is the smallest honest
first step and the one most likely to surface ground-truth bugs
cheaply.

**Recommendation:** start with Approach A. Add B as a follow-up
proposal (R0016 draft) only if A's harness reveals that lexical
joins miss useful groupings. C is a tier-3 ambition, not a
first-experiment target.

## 5. Recommended experiment

**E0028 — Subject-keyed composition over the E0027 fact store.**

Scope (tier B):

- Operate on the same three source documents sealed in E0027. No new
  source material. No D:/nx reads. E0023 remains paused.
- Produce a new sealed artefact at
  `data/nex-brain/nx-application-intelligence/composed-evidence-2026-MM-DD.json`,
  distinct from the atomic index. The atomic index is unchanged.
- Harness mirrors E0027's shape: bit-reproducible JSON report,
  preflight SHA check on sources, pinned E0009/C1 dependency hashes.
- Minimum probe classes:
  - **positive composition** — a subject with 2+ atomic hits in one
    document; composed claim includes all hits and their provenance.
  - **cross-document composition** — a subject with hits in both
    Doc 1 and Doc 3 (both canonical-nx); composed claim inherits
    `canonical-nx` identity.
  - **identity-contaminating composition** — a subject with hits in
    Doc 1 AND Doc 2; composed claim MUST inherit
    `mixed-legacy-and-canonical`. A failure here is the same class
    of protocol violation as E0027's rejection tests.
  - **unknown preservation** — a subject whose only matches are in
    table-contained content; composed claim MUST remain `unknown`
    (LIM14).
  - **rejection composition** — a legacy-NEXAPP subject (e.g.
    `nex-agent-runtime`) composed; composed claim MUST only cite
    Doc 2 hits and MUST NOT list any Doc 1 or Doc 3 hits.

Non-goals (do NOT claim):

- Inference. Composition is mechanical union, not reasoning.
- Synthesis. Composition does not generate new prose.
- Comprehension. Composition is tier B over tier B atomics.
- Independent verification. R0015 and E0028 are Claude-authored.

Honest limits acknowledged in advance (will become LIM16+ if E0028
is executed):

- Composition quality is bounded by C1's extraction coverage —
  table-contained evidence remains invisible.
- Composition does not reconcile contradictions. If two facts
  disagree, both are included and marked `conflicting-atomics` at
  the composed level.
- Composition is not the Link-Page milestone. It is a necessary but
  not sufficient step toward it.

File status: this proposal exists on disk; E0028 harness does NOT
exist and will not be authored until owner approval of this
proposal.

## 6. Owner decision

```
Decision:
Date:
Notes:
```
