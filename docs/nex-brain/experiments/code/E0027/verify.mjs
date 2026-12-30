// E0027 — independent-verification harness.
//
// Purpose: give a non-author verifier a single command that proves
// the E0027 record chain is intact and reproducible:
//
//   1. Every pinned SHA in PRESERVATION-LOG.md matches the file on
//      disk.
//   2. The three source documents still hash to the sealed values.
//   3. The E0009/C1 dependency files still hash to the sealed values.
//   4. Running smoke.mjs fresh reproduces the sealed report + live
//      index SHAs exactly.
//   5. Running probes/run-probes.mjs fresh reproduces the dated probe
//      report SHA exactly.
//   6. The historical predecessor record SHA (48995aec...) is
//      unchanged.
//
// This harness is itself Claude-authored. An independent verifier
// still needs to (a) read this file and satisfy themselves that the
// checks are honest, and (b) re-hash the pinned values from the
// on-disk PRESERVATION-LOG to confirm the SHAs in this file match
// the written record. The harness does NOT substitute for an
// independent audit; it only reduces the mechanical surface area the
// auditor needs to cover.
//
// Deterministic. No network. No LLM. No shell. Pure node.

import { createHash, timingSafeEqual } from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname  = path.dirname(__filename);
const toPosix    = (p) => p.replace(/\\/g, '/');
const BRAIN_ROOT = toPosix(path.resolve(__dirname, '..', '..', '..', '..', '..'));
const E0027_DIR  = toPosix(__dirname);

function sha256(p) {
  if (!existsSync(p)) return null;
  return createHash('sha256').update(readFileSync(p)).digest('hex');
}
function cmp(label, expected, observed) {
  const ok = expected === observed;
  console.log(`  ${ok ? 'OK  ' : 'FAIL'}  ${label}`);
  if (!ok) {
    console.log(`         expected: ${expected}`);
    console.log(`         observed: ${observed}`);
  }
  return ok;
}

// ----------------------------------------------------------------------
// Pinned SHAs. Copied from PRESERVATION-LOG.md. If the PRESERVATION-LOG
// is amended, these values MUST be updated to match.
// ----------------------------------------------------------------------
const PINS = {
  // E0027 artefacts
  'docs/nex-brain/experiments/code/E0027/PHASE-1-AUDIT.md':
    '7f6fe007800066ea86ac79fc07c580d83eb698ae75ab1926bf70ee4d8e9b97b1',
  'docs/nex-brain/experiments/code/E0027/COLLISION-RECORD.md':
    'a6e33d4b078895fbb1610fb503c39ce602fc330d5c5783d4a7633d677f4927e5',
  'docs/nex-brain/experiments/code/E0027/fixtures/questions.json':
    'b8359f2a6680120bcbb5ac1281223b367e276edd9df8cd47fe5f05ae37775de6',
  'docs/nex-brain/experiments/code/E0027/smoke.mjs':
    '6bac0517d2a690615c0823f83b60ade0942e7b8bfe45a1cf1e30fb98ff7d81bc',
  'docs/nex-brain/experiments/code/E0027/smoke-report-2026-12-30.json':
    '7d30c31f2ea2ba57647acdf3f6c3ba0198b86b47284a34ef9e6e2cba24918857',
  'docs/nex-brain/experiments/code/E0027/probes/additional-queries.json':
    '11eca77abb2a1260fdb91448d6eaad0d8c76c3f0a0366b66127fdd07907371b9',
  'docs/nex-brain/experiments/code/E0027/probes/run-probes.mjs':
    '72d0d4e225bb3ede2c5107a3e927fec1d5004ce44b687dbe42e237b7b2b3fc5b',
  'docs/nex-brain/experiments/code/E0027/probes/probe-report-2026-12-31.json':
    '4ff87ffe10c83b34e2738c21a6d59847026947b20ddea1bea51c2b8cba0f9b54',

  // Sealed index records
  'data/nex-brain/nx-application-intelligence/evidence-index-2026-12-30-e0027.json':
    'f90b98775bbb44aaa9825fe1d45088d2f279c422e6c5a370440cc47daed283db',
  'data/nex-brain/nx-application-intelligence/evidence-index-2026-12-30.json':
    '48995aecb2023b7c48fff8dab7587ed4e4c40a25157a610ef8dfaa7d9e4f1b92',

  // Source documents (sealed corpus)
  'docs/nex-brain/nx-understanding/01-architecture-snapshot.md':
    '29ed52e014cf0b91251b9630ff93bfef90f5355f8b17e471d3da581dde5884ff',
  'docs/nex-brain/06-nexapp-nx-authority-mapping.md':
    '1844e9ec1db45dd487ee9dcb223dd1f67ef2d21a8a3b2348b330231e6939ef04',
  'docs/nex-brain/research/R0009-nex-understands-nx.md':
    '9bfcdcd8b32f0609a5c5643ab51bfbce2bc3c46519a5d6653525cfb5dcc7747b',

  // E0009/C1 dependency files (sealed pipeline)
  'docs/nex-brain/experiments/code/E0009/C1/mechanism.mjs':
    'a9fc10720bf59144bbff665e602a13ace2ec0d71032464a8bff8a85cf090dc47',
  'docs/nex-brain/experiments/code/E0009/C1/parsers/markdown.mjs':
    'e8d7598bafa55c93fefb5a31cf7f67bea636cc5e1f907aef30339732eebbf4c6',
  'docs/nex-brain/experiments/code/E0009/C1/extractors/structural.mjs':
    'ccd33313b9f8e41213f703461de61868ca202fad0ad4f51e93a48454181d8511',
  'docs/nex-brain/experiments/code/E0009/C1/extractors/declarative.mjs':
    '10bf2c577a05563eab0bc56612097a05b5b5f075ca118138a60faf28647f4b8d',
  'docs/nex-brain/experiments/code/E0009/C1/store/document-store.mjs':
    '96a4f819586c79373dec964fb003f44573cd90a6bb1167611410b1cdc41edda3',
  'docs/nex-brain/experiments/code/E0009/C1/query/document-query.mjs':
    '4b8bd8528f43ea293e7dc8019c36a29a3c6feaf4a35a7fc06a6e31e095f63205',
};

const PREDECESSOR_PINNED = '48995aecb2023b7c48fff8dab7587ed4e4c40a25157a610ef8dfaa7d9e4f1b92';

// ----------------------------------------------------------------------
// Phase A — static SHA audit.
// ----------------------------------------------------------------------
console.log('[E0027 verify] Phase A — pinned-SHA audit');
let allOk = true;
for (const [rel, pin] of Object.entries(PINS)) {
  const abs = path.join(BRAIN_ROOT, rel);
  const obs = sha256(abs);
  if (obs === null) {
    console.log(`  MISS  ${rel}  (file not found)`);
    allOk = false;
    continue;
  }
  if (!cmp(rel, pin, obs)) allOk = false;
}

// Extra-strong check on the predecessor record — the preservation
// rule says this SHA must never change.
console.log('\n[E0027 verify] Phase A.2 — predecessor-record preservation');
const predecessorAbs = path.join(
  BRAIN_ROOT,
  'data/nex-brain/nx-application-intelligence/evidence-index-2026-12-30.json',
);
const predecessorObs = sha256(predecessorAbs);
if (!cmp('predecessor sealed index (MUST NOT CHANGE)', PREDECESSOR_PINNED, predecessorObs)) {
  allOk = false;
  console.log('  !! EVIDENCE INTEGRITY ALERT: predecessor record has drifted. STOP.');
}

// ----------------------------------------------------------------------
// Phase B — reproduce smoke fresh and compare SHAs.
// ----------------------------------------------------------------------
console.log('\n[E0027 verify] Phase B — reproduce smoke.mjs');
try {
  execFileSync(process.execPath, ['smoke.mjs'], { cwd: E0027_DIR, stdio: 'pipe' });
} catch (err) {
  console.log('  FAIL  smoke.mjs non-zero exit');
  allOk = false;
}
const smokeReportSha = sha256(path.join(E0027_DIR, 'smoke-report-2026-12-30.json'));
if (!cmp('smoke-report-2026-12-30.json reproduced', PINS['docs/nex-brain/experiments/code/E0027/smoke-report-2026-12-30.json'], smokeReportSha)) allOk = false;

const liveIndexSha = sha256(path.join(
  BRAIN_ROOT,
  'data/nex-brain/nx-application-intelligence/evidence-index-2026-12-30-e0027.json',
));
if (!cmp('evidence-index-2026-12-30-e0027.json reproduced', PINS['data/nex-brain/nx-application-intelligence/evidence-index-2026-12-30-e0027.json'], liveIndexSha)) allOk = false;

// ----------------------------------------------------------------------
// Phase C — reproduce probes fresh and compare SHAs.
// ----------------------------------------------------------------------
console.log('\n[E0027 verify] Phase C — reproduce probes/run-probes.mjs');
try {
  execFileSync(process.execPath, ['run-probes.mjs'], { cwd: path.join(E0027_DIR, 'probes'), stdio: 'pipe' });
} catch (err) {
  console.log('  FAIL  probes/run-probes.mjs non-zero exit');
  allOk = false;
}
const probeReportSha = sha256(path.join(E0027_DIR, 'probes', 'probe-report-2026-12-31.json'));
if (!cmp('probe-report-2026-12-31.json reproduced', PINS['docs/nex-brain/experiments/code/E0027/probes/probe-report-2026-12-31.json'], probeReportSha)) allOk = false;

// ----------------------------------------------------------------------
// Phase D — final predecessor check (nothing in this session's runs
// should have touched the predecessor; this is a belt-and-braces re-check).
// ----------------------------------------------------------------------
console.log('\n[E0027 verify] Phase D — final predecessor re-check');
const predecessorFinal = sha256(predecessorAbs);
if (!cmp('predecessor sealed index (final)', PREDECESSOR_PINNED, predecessorFinal)) allOk = false;

// ----------------------------------------------------------------------
console.log('\n' + (allOk
  ? '[E0027 verify] ALL CHECKS PASSED — E0027 record chain intact.'
  : '[E0027 verify] FAILURES REPORTED ABOVE — investigate before trusting the record chain.'));
process.exit(allOk ? 0 : 1);
