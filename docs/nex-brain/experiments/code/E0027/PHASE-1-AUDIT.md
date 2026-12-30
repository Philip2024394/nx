# E0027 — Phase 1 audit

**Experiment:** E0027 — NX Application Intelligence Evidence Index
**Originally authored as:** E0026 (2026-12-30)
**Renamed to E0027 on:** 2026-12-30
**Rename reason:** Parallel-session experiment-ID collision on E0026. The parallel session was authorised to run a separate "Reusable prose reader + Book 016 end-to-end processing" experiment and had independently chosen the same ID. Owner-authorised rename on 2026-12-30: NX-Application-Intelligence work becomes E0027; the parallel Book-016 session keeps E0026. See `COLLISION-RECORD.md`.
**Authorisation:** Owner-sealed 2026-12-30.
**Pipeline under test:** E0009/C1 (unchanged).
**Phase 1 purpose:** audit the three source documents *before* build to
establish what C1 can extract, what it cannot, and how the
record-family schema must be shaped so that unknown remains unknown.

No modification to E0009/C1 or any sealed record is permitted by this
experiment. No `D:/nx` read is performed.

---

## 1. The three authorised source documents

Verified on disk 2026-12-30.

| # | Path (from `D:/nx-brain/`) | Lines | SHA-256 | Repository identity | Evidence grade (self-reported) |
|---|---|---|---|---|---|
| 1 | `docs/nex-brain/nx-understanding/01-architecture-snapshot.md` | 248 | `29ed52e014cf0b91251b9630ff93bfef90f5355f8b17e471d3da581dde5884ff` | **canonical NX (`D:/nx`)** — direct source read | B (Claude read NX source, authored prose) |
| 2 | `docs/nex-brain/06-nexapp-nx-authority-mapping.md` | 833 | `1844e9ec1db45dd487ee9dcb223dd1f67ef2d21a8a3b2348b330231e6939ef04` | **MIXED** — references both `C:/Users/Victus/nexapp` (legacy NEXAPP) and `D:/nx` (canonical NX); comparative analysis | B |
| 3 | `docs/nex-brain/research/R0009-nex-understands-nx.md` | 375 | `9bfcdcd8b32f0609a5c5643ab51bfbce2bc3c46519a5d6653525cfb5dcc7747b` | **canonical NX** — research plan targeting `D:/nx`; owner-sealed | A (research record sealed by owner; prose content still tier B) |

The repository-identity classifier is the single most load-bearing
field in the record family — it is what lets NEX later refuse to
present a legacy-NEXAPP claim as a canonical-NX claim. See §5.

## 2. E0009/C1 input contract recap (no changes)

C1 exports two public functions:

- `ingestCorpus(files, root) → { store, ingestLog }`
- `answer(store, query) → { answer, provenance }`

Slugs are `path.relative(root, file)` with forward slashes. With
`root = D:/nx-brain`, the three slugs will be:

- `docs/nex-brain/nx-understanding/01-architecture-snapshot.md`
- `docs/nex-brain/06-nexapp-nx-authority-mapping.md`
- `docs/nex-brain/research/R0009-nex-understands-nx.md`

Supported query grammars (16, verified in
`E0009/C1/query/document-query.mjs:9-27`): Q-T, Q-HL, Q-HC, Q-M, Q-L,
Q-LI, Q-F, Q-D(IS|USES|HAS|PROVIDES|SUPPORTS|REQUIRES|DEPENDS),
Q-CS, Q-COUNT-DOCS, Q-LIST-DOCS.

## 3. Structural feature counts observed

| Feature | Doc 1 | Doc 2 | Doc 3 | C1 coverage |
|---|---:|---:|---:|---|
| `# ` H1 | 1 | 1 | 1 | ✅ `doc_heading` level 1 |
| `## ` H2 | 12 | 15 | 14 | ✅ `doc_heading` level 2 |
| `### ` H3 | 0 | 36 | 6 | ✅ `doc_heading` level 3 |
| `|` table lines | 92 | 89 | 8 | ⛔ **non-coverage** — table structure not parsed |
| ` ``` ` code fences | 0 | 8 | 0 | ✅ parser strips, warning emitted |
| `> ` blockquotes | 0 | 11 | 8 | ⛔ structural non-coverage |
| HTML comments | 0 | 0 | 0 | n/a |

**Load-bearing observation:** tables carry the densest factual
content in Doc 1 and Doc 2. Doc 1's migration inventory (0001–0049)
and surface map are tabular; Doc 2's 20-NX-foundation-file catalogue
is tabular. Those facts are NOT recoverable by C1. They must be
reported as **honest non-coverage**, not as "NEX knows the migration
list."

This bounds E0027's honest claims.

## 4. What C1 *will* extract on this corpus (predicted)

Based on C1's parser and extractor contracts:

- **`doc_heading` facts** — one per ATX heading on each document; line
  range, level, text. Expected total ≈ `1+12+1+15+36+1+14+6 = 86`.
- **`doc_declarative` facts** — sentences matching the 7 declarative
  predicates (is, uses, has, provides, supports, requires,
  depends_on). Unknown count without extraction; typical density in
  prose markdown is low.
- **`doc_list_item` facts** — flat `-`/`*` list items (nested
  list items are documented C1 non-coverage).
- **`doc_frontmatter` facts** — Doc 3 has YAML frontmatter at top
  (`---`...`---`). Docs 1 and 2 do not.
- **`doc_title` fact** — derived from H1 when present; all three docs
  have H1.

Warnings predicted: `no_h1` not expected (all three docs have H1);
table lines may produce one warning per table row or may be silently
skipped — this is observable from the smoke run.

## 5. The repository-identity trap and its rejection tests

Doc 2 contains text that references `C:/Users/Victus/nexapp` (legacy
NEXAPP) AND `D:/nx` (canonical NX). A naïve search for "nex-agent" or
"authority manifest" in Doc 2 would find legacy-NEXAPP structures.
If NEX reported those as "NX facts," the owner's hard rule
(*canonical NX ≠ legacy NEXAPP*) would be breached.

C1 cannot by itself distinguish the two — it is a text pipeline, not
an ontology. The required discipline is in the **harness and record
family**:

1. Each source has a `repository_identity` tag:
   - `canonical-nx` (Doc 1, Doc 3)
   - `mixed-legacy-and-canonical` (Doc 2)
   - `legacy-nexapp` (none in this corpus, but reserved)
2. Queries that ask about canonical NX architecture MUST pass through
   a classifier step at report time that refuses to claim
   `canonical-nx` status for a hit sourced from a `mixed-...` doc
   unless the hit is also present in a `canonical-nx` doc, or is
   otherwise disambiguated by its line range in Doc 2.
3. E0027's question fixture MUST include explicit rejection tests:
   - a term that appears *only* in Doc 2's nexapp sections, asked as
     "Does the canonical NX application have X?" — the honest answer
     is `unknown` (not `yes`) because Doc 2's nexapp text is not
     evidence about canonical NX.
   - a term that appears in Doc 1 (canonical) — the honest answer is
     `yes` with provenance.
4. The harness reports every answer with a `source_classification`
   so the audit trail shows whether evidence came from canonical,
   mixed, or legacy material.

## 6. Scope of E0027 (what it claims, what it refuses to claim)

### Claims (tier B)

E0027 claims to produce:

- A sealed, bit-reproducible JSON evidence-index record at
  `D:/nx-brain/data/nex-brain/nx-application-intelligence/evidence-index-2026-12-30-e0027.json`.
- A sealed, bit-reproducible JSON smoke report at
  `D:/nx-brain/docs/nex-brain/experiments/code/E0027/smoke-report-2026-12-30.json`.
- Machine-queryability of heading structure, flat list items,
  declarative sentences, and simple mentions across the three
  documents, with per-fact provenance.
- Explicit refusal to promote legacy-NEXAPP content to canonical-NX
  status (verified by the rejection test class in the fixture).
- An explicit list of knowledge gaps (tables, blockquotes, nested
  lists, user journeys, broken features) recorded as `unknown` rows
  in the output.

### Refusals (not claimed)

E0027 does NOT claim:

- NEX understands the NX application.
- NEX can derive feature-completeness, user-journey state, or broken
  features from these three documents.
- Any fact in these documents has been independently verified.
- The 20 NX foundation files named in Doc 2 have been re-read.
- Any migration SQL has been executed.
- Transfer verification ⛔.
- Independent verification ⛔.

## 7. Record family: `data/nex-brain/nx-application-intelligence/`

This is a **new** record family, distinct from the self-knowledge
store (which contains only NEX-about-NEX records). It lives at
`D:/nx-brain/data/nex-brain/nx-application-intelligence/`.

Shape (sealed 2026-12-30 by this audit):

```
data/nex-brain/nx-application-intelligence/
  README.md                     — honest-framing header + how to query
  evidence-index.schema.json    — schema of the index records
  evidence-index-2026-12-30.json
                                — HISTORICAL sealed index produced
                                  under the former E0026 ID.
                                  PRESERVED unchanged (owner directive).
                                  SHA 48995aecb2023b7c48fff8dab7587ed4e4c40a25157a610ef8dfaa7d9e4f1b92.
  evidence-index-2026-12-30-e0027.json
                                — the live sealed index produced by E0027.
  user-journeys.schema.json     — empty schema (no rows yet)
  limitations-of-this-family.json
                                — explicit list of known gaps
```

Nothing else may land here except through an owner-sealed experiment.

## 8. Fixture plan (for Phase 2)

The fixture will contain Claude-authored tests across six classes:

1. **positive** — a claim present and accurately extractable.
2. **negative** — a claim absent; expected `no` or `unknown`.
3. **ambiguous** — a term appearing in multiple sections; expected
   deterministic first-mention resolution.
4. **unsupported** — a query whose answer is in a table (C1
   non-coverage); expected `unknown` with provenance:[].
5. **conflicting** — the same fact described two different ways
   across documents; expected both provenance rows; answer is a
   joined string.
6. **rejection** — a legacy-NEXAPP claim asked in canonical-NX
   framing; expected `unknown` (the harness refuses to misattribute).

A pass on each class demonstrates the owner's criterion #10:
*NEX must distinguish what a document claims, what its evidence
establishes, what is independently verified, and what remains unknown.*

## 9. Phase 2 and beyond

Phase 2 (schemas + fixture + record family skeleton) proceeds
automatically after Phase 1 seal, per owner directive 2026-12-30
("continue bounded NEX-side work without waiting for approval between
ordinary tasks").

Phase 3 (harness) imports E0009/C1 unchanged and adds a thin
provenance-tagging *layer* (not a modification of C1) that joins
C1-emitted facts against the per-source metadata catalogue by slug.

Phase 4 runs, verifies bit-reproducibility, and seals.

Phase 5 appends tier-B rows to `research.json`, `experiments.json`,
`limitations.json`, and `capability-register.md` — never upgrading
tier.
