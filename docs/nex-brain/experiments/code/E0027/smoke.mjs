// E0027 — NX Application Intelligence Evidence Index — scored harness.
// (Originally authored on 2026-12-30 as E0026; renamed to E0027 on
// 2026-12-30 following a parallel-session experiment-ID collision —
// see COLLISION-RECORD.md. All substantive logic is unchanged; only
// the experiment identifier and output paths differ from the
// historical E0026 harness.)
//
// NEX-native, zero-LLM, zero-network. Imports E0009/C1 UNCHANGED.
// Ingests three Claude-authored NX-side source documents; emits
//
//   1. a bit-reproducible smoke report (this directory), and
//   2. a sealed evidence-index record at
//      D:/nx-brain/data/nex-brain/nx-application-intelligence/evidence-index-2026-12-30-e0027.json
//
// The sibling file
//      D:/nx-brain/data/nex-brain/nx-application-intelligence/evidence-index-2026-12-30.json
// (SHA-256 48995aecb2023b7c48fff8dab7587ed4e4c40a25157a610ef8dfaa7d9e4f1b92)
// is the historical sealed record produced under the former E0026 ID.
// It is PRESERVED UNCHANGED by owner directive — the rename does not
// rewrite history.
//
// Repository-identity discipline: the harness MUST NEVER promote
// mixed-legacy-and-canonical content to canonical-NX. Every test
// result carries its source_classifications list, derived
// deterministically by slug → fixture.corpus lookup.
//
// Bit-reproducibility: no wall-clock timestamp enters the JSON.
// Re-runs produce identical SHAs when the chapter bytes, fixture,
// harness, and C1 dependencies are unchanged.

import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  ingestCorpus,
  answer,
} from '../E0009/C1/mechanism.mjs';

// ----------------------------------------------------------------------
// Paths.
// ----------------------------------------------------------------------
const __filename = fileURLToPath(import.meta.url);
const __dirname  = path.dirname(__filename);
const toPosix    = (p) => p.replace(/\\/g, '/');

// D:/nx-brain is five levels up from this file.
const BRAIN_ROOT = toPosix(path.resolve(__dirname, '..', '..', '..', '..', '..'));

const C1_DIR = toPosix(path.resolve(__dirname, '..', 'E0009', 'C1'));
const C1_FILES = [
  'mechanism.mjs',
  'parsers/markdown.mjs',
  'extractors/structural.mjs',
  'extractors/declarative.mjs',
  'store/document-store.mjs',
  'query/document-query.mjs',
];

const QUESTIONS_PATH = toPosix(path.join(__dirname, 'fixtures', 'questions.json'));
const REPORT_PATH    = toPosix(path.join(__dirname, 'smoke-report-2026-12-30.json'));
const INDEX_PATH     = toPosix(path.join(
  BRAIN_ROOT, 'data', 'nex-brain', 'nx-application-intelligence',
  'evidence-index-2026-12-30-e0027.json',
));

// ----------------------------------------------------------------------
// Static per-source provenance metadata (authored at Phase 1 seal).
// Keyed by slug. slug === repository_identity + author + date is the
// WHOLE identity scaffold for the evidence index.
// ----------------------------------------------------------------------
const SOURCE_METADATA = {
  'docs/nex-brain/nx-understanding/01-architecture-snapshot.md': {
    title: 'NX Architecture Snapshot — evidence-based',
    author: 'Claude (external R&D partner)',
    date: '2026-12-30',
    repository_identity: 'canonical-nx',
    content_classification: 'direct-source-read-of-D-colon-slash-nx',
    evidence_grade: 'B',
    coverage_notes: '92 table lines (migration inventory + surface map) not parseable by C1',
  },
  'docs/nex-brain/06-nexapp-nx-authority-mapping.md': {
    title: 'NEXAPP → NX Authority, Identity, Capability & Audit Mapping',
    author: 'Claude (external R&D partner)',
    date: '2026-12-29',
    repository_identity: 'mixed-legacy-and-canonical',
    content_classification: 'comparative-analysis-nexapp-vs-nx',
    evidence_grade: 'B',
    coverage_notes: '89 table lines + 11 blockquotes + 8 code fences — much content non-parseable by C1; mixed-source means legacy NEXAPP content must not be promoted to canonical-NX',
  },
  'docs/nex-brain/research/R0009-nex-understands-nx.md': {
    title: 'R0009 — NEX Understands NX (application comprehension on D:\\nx)',
    author: 'Claude (external R&D partner, recording owner direction)',
    date: '2026-12-30',
    repository_identity: 'canonical-nx',
    content_classification: 'research-record-owner-sealed',
    evidence_grade: 'A',
    coverage_notes: '8 table lines + 8 blockquotes — non-parseable by C1; owner seal applies to the research direction, prose content remains tier B',
  },
};

// ----------------------------------------------------------------------
// Helpers.
// ----------------------------------------------------------------------
function sha256OfBytes(buf) {
  return createHash('sha256').update(buf).digest('hex');
}
function sha256OfFile(p) {
  return sha256OfBytes(readFileSync(p));
}
function sortKeys(obj) {
  if (Array.isArray(obj)) return obj.map(sortKeys);
  if (obj && typeof obj === 'object' && obj.constructor === Object) {
    const out = {};
    for (const k of Object.keys(obj).sort()) out[k] = sortKeys(obj[k]);
    return out;
  }
  return obj;
}

// Map an absolute file path (as C1 records it in provenance) to a
// corpus slug, by finding its suffix match. C1 provenance stores
// `f.source.file` which is the absolute path we passed in.
function slugOfProvenanceFile(absFile, slugList) {
  const norm = toPosix(absFile);
  for (const slug of slugList) {
    if (norm.endsWith('/' + slug) || norm === path.posix.join(BRAIN_ROOT, slug)) {
      return slug;
    }
  }
  return null;
}

// ----------------------------------------------------------------------
// Preflight.
// ----------------------------------------------------------------------
const questions = JSON.parse(readFileSync(QUESTIONS_PATH, 'utf8'));
const corpusSlugs = questions.corpus.map(c => c.slug);

// 1. Verify every slug exists at the expected SHA.
const absPaths = [];
for (const entry of questions.corpus) {
  const abs = toPosix(path.join(BRAIN_ROOT, entry.slug));
  const observed = sha256OfFile(abs);
  if (observed !== entry.sha256) {
    console.error(
      `E0027 preflight FAILED: SHA drift on ${entry.slug}\n` +
      `  expected: ${entry.sha256}\n` +
      `  observed: ${observed}\n` +
      `Refusing to run — fixture integrity is a precondition.`,
    );
    process.exit(2);
  }
  absPaths.push(abs);
}

// 2. Record dependency hashes.
const dependencyHashes = {};
for (const rel of C1_FILES) {
  dependencyHashes[`E0009/C1/${rel}`] = sha256OfFile(path.join(C1_DIR, rel));
}
const harnessSha  = sha256OfFile(__filename);
const fixtureSha  = sha256OfFile(QUESTIONS_PATH);

// ----------------------------------------------------------------------
// Ingest.
// ----------------------------------------------------------------------
const { store, ingestLog } = ingestCorpus(absPaths, BRAIN_ROOT);

// Collect fact counts by type. store.byType maps type -> Set<id>.
const factCountsByType = {};
for (const [type, idSet] of store.byType.entries()) {
  factCountsByType[type] = idSet.size;
}

// Collect warnings by code.
const warningsByCode = {};
for (const w of store.warnings) {
  warningsByCode[w.code] = (warningsByCode[w.code] || 0) + 1;
}

// ----------------------------------------------------------------------
// Run tests.
// ----------------------------------------------------------------------
const results = [];
for (const t of questions.tests) {
  const observed = answer(store, t.query);
  const observedAnswer = observed.answer;
  const observedProv   = observed.provenance || [];

  // Compute source_classifications observed.
  const observedClassifications = [];
  for (const p of observedProv) {
    const slug = slugOfProvenanceFile(p.file, corpusSlugs);
    const meta = slug ? SOURCE_METADATA[slug] : null;
    observedClassifications.push({
      slug: slug,
      repository_identity: meta ? meta.repository_identity : 'unknown-source',
    });
  }

  let ok = true;
  const checks = [];

  // Check 1: answer string must match expected exactly.
  const answerMatch = observedAnswer === t.expected_answer;
  checks.push({
    name: 'answer_exact', ok: answerMatch,
    expected: t.expected_answer, observed: observedAnswer,
  });
  if (!answerMatch) ok = false;

  // Check 2: provenance row count — min bound if set.
  if (typeof t.expected_provenance_min_rows === 'number') {
    const hasMin = observedProv.length >= t.expected_provenance_min_rows;
    checks.push({
      name: 'provenance_min_rows', ok: hasMin,
      expected_min: t.expected_provenance_min_rows,
      observed_count: observedProv.length,
    });
    if (!hasMin) ok = false;
  }

  // Check 3: provenance row count — exact if set.
  if (typeof t.expected_provenance_exactly === 'number') {
    const exact = observedProv.length === t.expected_provenance_exactly;
    checks.push({
      name: 'provenance_exactly', ok: exact,
      expected: t.expected_provenance_exactly,
      observed_count: observedProv.length,
    });
    if (!exact) ok = false;
  }

  // Check 4: source classification required.
  if (typeof t.source_classification_required === 'string') {
    // For 'no' / 'unknown' answers there is no provenance to classify;
    // the classification requirement is interpreted as "the asked-about
    // document has this identity." Look up by scanning the query for a
    // corpus slug.
    let requiredSeen = false;
    if (observedProv.length > 0) {
      requiredSeen = observedClassifications.some(
        c => c.repository_identity === t.source_classification_required,
      );
    } else {
      // Zero-provenance case — derive the asked-about doc from the query.
      for (const slug of corpusSlugs) {
        if (t.query.includes(slug)) {
          const identity = SOURCE_METADATA[slug].repository_identity;
          if (identity === t.source_classification_required) {
            requiredSeen = true;
          }
          break;
        }
      }
    }
    checks.push({
      name: 'source_classification_required', ok: requiredSeen,
      expected: t.source_classification_required,
      observed: observedClassifications,
    });
    if (!requiredSeen) ok = false;
  }

  results.push({
    id: t.id,
    class: t.class,
    query: t.query,
    rationale: t.rationale,
    pass: ok,
    checks,
    observed_answer: observedAnswer,
    observed_provenance: observedProv,
    observed_source_classifications: observedClassifications,
  });
}

// ----------------------------------------------------------------------
// Class summary.
// ----------------------------------------------------------------------
const classSummary = {};
for (const r of results) {
  const c = r.class;
  if (!classSummary[c]) classSummary[c] = { total: 0, passed: 0, failed: 0 };
  classSummary[c].total++;
  if (r.pass) classSummary[c].passed++;
  else        classSummary[c].failed++;
}

const passed = results.filter(r => r.pass).length;
const failed = results.length - passed;

// ----------------------------------------------------------------------
// Compose smoke report.
// ----------------------------------------------------------------------
const report = {
  kind: 'E0027_smoke',
  renamed_from_experiment_id: 'E0026',
  renamed_on: '2026-12-30',
  purpose: 'Build and verify the first NEX-native machine-queryable index of authorised Claude-authored NX-side documentation.',
  mechanism_under_test: 'E0009/C1',
  harness_sha256: harnessSha,
  fixture_sha256: fixtureSha,
  dependency_hashes: dependencyHashes,
  corpus_observed: questions.corpus.map(c => ({
    slug: c.slug,
    expected_sha256: c.sha256,
    repository_identity: c.repository_identity,
  })),
  ingest_log: ingestLog.map(e => ({
    slug: e.slug, sha256: e.sha256,
    token_count: e.token_count, fact_count: e.fact_count,
    warning_count: (e.warnings || []).length,
  })),
  fact_counts_by_type: factCountsByType,
  warnings_by_code: warningsByCode,
  total: results.length,
  passed,
  failed,
  class_summary: classSummary,
  results,
  honest_scope: [
    'Claude-authored harness + Claude-authored ground truth against Claude-authored mechanism (E0009/C1) and three Claude-authored source documents.',
    'Pass is Tier 2 (built) / Tier 3 (sealed_passed_claude_authored). Does NOT upgrade Transfer ⛔ or Independent-verification ⛔.',
    'E0027 produces a machine-queryable index of EVIDENCE about NX; it does NOT produce NX comprehension.',
    'Legacy-NEXAPP content in the mixed source (Doc 2) is kept classified; it must never be promoted to canonical-NX.',
    'E0009/C1 was not modified by this experiment. Dependency SHAs recorded for drift detection.',
    'No D:/nx access occurred. E0023 remains paused.',
    'The historical sealed record evidence-index-2026-12-30.json (built_by_experiment:E0026, SHA 48995aec...) is PRESERVED UNCHANGED alongside this experiment under owner directive. This run writes a distinct sibling record evidence-index-2026-12-30-e0027.json.',
  ],
};

const canonicalReport = JSON.stringify(sortKeys(report), null, 2);
writeFileSync(REPORT_PATH, canonicalReport + '\n');

// ----------------------------------------------------------------------
// Compose sealed evidence-index record (separate, long-lived artefact).
// ----------------------------------------------------------------------
const indexRecord = {
  kind: 'nx_evidence_index',
  built_by_experiment: 'E0027',
  predecessor_experiment_id: 'E0026',
  predecessor_record_filename: 'evidence-index-2026-12-30.json',
  predecessor_record_sha256: '48995aecb2023b7c48fff8dab7587ed4e4c40a25157a610ef8dfaa7d9e4f1b92',
  rename_note: 'This record supersedes the predecessor record only in the sense that E0027 is the live experiment ID going forward. The predecessor record is preserved on disk unchanged as part of the evidence history (owner directive 2026-12-30).',
  pipeline_under_test: 'E0009/C1',
  pipeline_dependency_hashes: dependencyHashes,
  sources: questions.corpus.map(c => {
    const meta = SOURCE_METADATA[c.slug];
    return {
      slug: c.slug,
      title: meta.title,
      author: meta.author,
      date: meta.date,
      repository_identity: meta.repository_identity,
      content_classification: meta.content_classification,
      sha256: c.sha256,
      evidence_grade: meta.evidence_grade,
      coverage_notes: meta.coverage_notes,
    };
  }),
  ingestion_statistics: ingestLog.map(e => ({
    slug: e.slug, sha256: e.sha256,
    token_count: e.token_count, fact_count: e.fact_count,
    warning_count: (e.warnings || []).length,
  })),
  fact_counts_by_type: factCountsByType,
  warnings_by_code: warningsByCode,
  honest_framing: [
    'This record is a machine-queryable index of existing Claude-authored and historical NX evidence.',
    'This record is NOT evidence that NEX understands the NX application.',
    'Every row tier B until independently verified by a non-Claude verifier.',
    'The mixed-source document contains both legacy NEXAPP (C:/Users/Victus/nexapp) and canonical NX (D:/nx) material; a hit against it carries that classification and must not be silently promoted.',
    'E0023 remains paused. No D:/nx access performed by E0027.',
    'Facts in markdown tables are NOT indexed (E0009/C1 non-coverage). The densest claims in Docs 1 and 2 are tabular and therefore unknown to this index.',
  ],
};

const canonicalIndex = JSON.stringify(sortKeys(indexRecord), null, 2);
writeFileSync(INDEX_PATH, canonicalIndex + '\n');

// ----------------------------------------------------------------------
// Console output (not part of hash-stable artefacts).
// ----------------------------------------------------------------------
const stamp = new Date().toISOString();
console.log(`[recorded_at ${stamp}] E0027 smoke — ${passed}/${results.length} passed`);
for (const [c, s] of Object.entries(classSummary)) {
  console.log(`  ${c}: ${s.passed}/${s.total}`);
}
for (const r of results) {
  if (!r.pass) {
    console.log(`  FAIL ${r.id}: ${r.query}`);
    for (const c of r.checks) {
      if (!c.ok) console.log(`    - ${c.name}: ${JSON.stringify(c)}`);
    }
  }
}

process.exit(failed === 0 ? 0 : 1);
