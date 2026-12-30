// E0027 — additional probes harness.
//
// Runs engineering-relevant and expanded-rejection queries against
// the same three source documents through the unchanged E0009/C1
// pipeline. DOES NOT re-produce the sealed evidence-index record —
// that record stays identical to the smoke run. This harness only
// writes a dated probe report.
//
// Bit-reproducible: no wall-clock timestamp enters the JSON.
//
// Imports E0009/C1 UNCHANGED.

import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  ingestCorpus,
  answer,
} from '../../E0009/C1/mechanism.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname  = path.dirname(__filename);
const toPosix    = (p) => p.replace(/\\/g, '/');

// Probes live under E0027/probes/ — BRAIN_ROOT is six levels up.
const BRAIN_ROOT = toPosix(path.resolve(__dirname, '..', '..', '..', '..', '..', '..'));
const E0027_DIR  = toPosix(path.resolve(__dirname, '..'));

const C1_DIR = toPosix(path.resolve(__dirname, '..', '..', 'E0009', 'C1'));
const C1_FILES = [
  'mechanism.mjs',
  'parsers/markdown.mjs',
  'extractors/structural.mjs',
  'extractors/declarative.mjs',
  'store/document-store.mjs',
  'query/document-query.mjs',
];

const QUESTIONS_PATH = toPosix(path.join(__dirname, 'additional-queries.json'));
const REPORT_PATH    = toPosix(path.join(__dirname, 'probe-report-2026-12-31.json'));

// Classify each source by repository_identity. Same identity table
// as smoke.mjs — copied to keep probes self-contained.
const SOURCE_METADATA = {
  'docs/nex-brain/nx-understanding/01-architecture-snapshot.md': { repository_identity: 'canonical-nx' },
  'docs/nex-brain/06-nexapp-nx-authority-mapping.md':            { repository_identity: 'mixed-legacy-and-canonical' },
  'docs/nex-brain/research/R0009-nex-understands-nx.md':         { repository_identity: 'canonical-nx' },
};

function sha256OfBytes(buf) { return createHash('sha256').update(buf).digest('hex'); }
function sha256OfFile(p)    { return sha256OfBytes(readFileSync(p)); }
function sortKeys(obj) {
  if (Array.isArray(obj)) return obj.map(sortKeys);
  if (obj && typeof obj === 'object' && obj.constructor === Object) {
    const out = {};
    for (const k of Object.keys(obj).sort()) out[k] = sortKeys(obj[k]);
    return out;
  }
  return obj;
}
function slugOfProvenanceFile(absFile, slugList) {
  const norm = toPosix(absFile);
  for (const slug of slugList) {
    if (norm.endsWith('/' + slug) || norm === path.posix.join(BRAIN_ROOT, slug)) return slug;
  }
  return null;
}

// --- preflight ---
const questions = JSON.parse(readFileSync(QUESTIONS_PATH, 'utf8'));
const corpusSlugs = questions.corpus.map(c => c.slug);

const absPaths = [];
for (const entry of questions.corpus) {
  const abs = toPosix(path.join(BRAIN_ROOT, entry.slug));
  const observed = sha256OfFile(abs);
  if (observed !== entry.sha256) {
    console.error(`E0027 probes preflight FAILED: SHA drift on ${entry.slug}\n  expected: ${entry.sha256}\n  observed: ${observed}`);
    process.exit(2);
  }
  absPaths.push(abs);
}

// Record dependency + harness + fixture SHAs.
const dependencyHashes = {};
for (const rel of C1_FILES) {
  dependencyHashes[`E0009/C1/${rel}`] = sha256OfFile(path.join(C1_DIR, rel));
}
const harnessSha = sha256OfFile(__filename);
const fixtureSha = sha256OfFile(QUESTIONS_PATH);

// Pin the live sealed index record's SHA so the report proves the
// probes interrogate the same corpus that produced the sealed index.
const INDEX_PATH = toPosix(path.join(
  BRAIN_ROOT, 'data', 'nex-brain', 'nx-application-intelligence',
  'evidence-index-2026-12-30-e0027.json',
));
const PREDECESSOR_PATH = toPosix(path.join(
  BRAIN_ROOT, 'data', 'nex-brain', 'nx-application-intelligence',
  'evidence-index-2026-12-30.json',
));
const liveIndexSha        = sha256OfFile(INDEX_PATH);
const predecessorIndexSha = sha256OfFile(PREDECESSOR_PATH);

// --- ingest ---
const { store, ingestLog } = ingestCorpus(absPaths, BRAIN_ROOT);

// --- run tests ---
const results = [];
for (const t of questions.tests) {
  const obs = answer(store, t.query);
  const observedAnswer = obs.answer;
  const observedProv   = obs.provenance || [];

  const observedClassifications = [];
  for (const p of observedProv) {
    const slug = slugOfProvenanceFile(p.file, corpusSlugs);
    const meta = slug ? SOURCE_METADATA[slug] : null;
    observedClassifications.push({
      slug, repository_identity: meta ? meta.repository_identity : 'unknown-source',
    });
  }

  let ok = true;
  const checks = [];

  const answerMatch = observedAnswer === t.expected_answer;
  checks.push({ name: 'answer_exact', ok: answerMatch, expected: t.expected_answer, observed: observedAnswer });
  if (!answerMatch) ok = false;

  if (typeof t.expected_provenance_min_rows === 'number') {
    const hasMin = observedProv.length >= t.expected_provenance_min_rows;
    checks.push({ name: 'provenance_min_rows', ok: hasMin, expected_min: t.expected_provenance_min_rows, observed_count: observedProv.length });
    if (!hasMin) ok = false;
  }
  if (typeof t.expected_provenance_exactly === 'number') {
    const exact = observedProv.length === t.expected_provenance_exactly;
    checks.push({ name: 'provenance_exactly', ok: exact, expected: t.expected_provenance_exactly, observed_count: observedProv.length });
    if (!exact) ok = false;
  }
  if (typeof t.source_classification_required === 'string') {
    let requiredSeen = false;
    if (observedProv.length > 0) {
      requiredSeen = observedClassifications.some(c => c.repository_identity === t.source_classification_required);
    } else {
      for (const slug of corpusSlugs) {
        if (t.query.includes(slug)) {
          if (SOURCE_METADATA[slug].repository_identity === t.source_classification_required) requiredSeen = true;
          break;
        }
      }
    }
    checks.push({ name: 'source_classification_required', ok: requiredSeen, expected: t.source_classification_required, observed: observedClassifications });
    if (!requiredSeen) ok = false;
  }

  results.push({
    id: t.id, class: t.class, query: t.query, rationale: t.rationale,
    pass: ok, checks,
    observed_answer: observedAnswer,
    observed_provenance: observedProv,
    observed_source_classifications: observedClassifications,
  });
}

// --- summarise ---
const classSummary = {};
for (const r of results) {
  const c = r.class;
  if (!classSummary[c]) classSummary[c] = { total: 0, passed: 0, failed: 0 };
  classSummary[c].total++;
  r.pass ? classSummary[c].passed++ : classSummary[c].failed++;
}
const passed = results.filter(r => r.pass).length;
const failed = results.length - passed;

const report = {
  kind: 'E0027_additional_probes',
  purpose: 'Exercise the E0027 evidence index with engineering-relevant queries and expanded legacy-NEXAPP rejection. The sealed index record is NOT regenerated by this harness.',
  mechanism_under_test: 'E0009/C1',
  harness_sha256: harnessSha,
  fixture_sha256: fixtureSha,
  dependency_hashes: dependencyHashes,
  live_sealed_index_sha256_observed: liveIndexSha,
  predecessor_sealed_index_sha256_observed: predecessorIndexSha,
  predecessor_integrity_check: predecessorIndexSha === '48995aecb2023b7c48fff8dab7587ed4e4c40a25157a610ef8dfaa7d9e4f1b92' ? 'ok' : 'DRIFT',
  corpus_observed: questions.corpus.map(c => ({
    slug: c.slug, expected_sha256: c.sha256, repository_identity: c.repository_identity,
  })),
  ingest_log: ingestLog.map(e => ({
    slug: e.slug, sha256: e.sha256, token_count: e.token_count, fact_count: e.fact_count, warning_count: (e.warnings || []).length,
  })),
  total: results.length, passed, failed,
  class_summary: classSummary,
  results,
  honest_scope: [
    'These probes do NOT change the sealed E0027 evidence-index record.',
    'Pass is tier B (Claude-authored queries over Claude-authored source).',
    'Each rejection probe is anchored by a grep-confirmed zero count in the target document.',
    'This file is growable: new engineering-relevant probes may be appended without affecting the sealed index.',
  ],
};

writeFileSync(REPORT_PATH, JSON.stringify(sortKeys(report), null, 2) + '\n');

const stamp = new Date().toISOString();
console.log(`[recorded_at ${stamp}] E0027 probes — ${passed}/${results.length} passed`);
for (const [c, s] of Object.entries(classSummary)) console.log(`  ${c}: ${s.passed}/${s.total}`);
for (const r of results) {
  if (!r.pass) {
    console.log(`  FAIL ${r.id}: ${r.query}`);
    for (const c of r.checks) if (!c.ok) console.log(`    - ${c.name}: ${JSON.stringify(c)}`);
  }
}
process.exit(failed === 0 ? 0 : 1);
