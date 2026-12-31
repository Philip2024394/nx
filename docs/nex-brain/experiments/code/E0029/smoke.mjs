// E0029 — Zero-LLM Dependency Audit Harness
//
// Purpose: deterministically prove that NEX carries no runtime LLM
// dependencies. Guards the foundational zero-LLM invariant by
// scanning every code tree for banned module imports, env-var reads,
// and API endpoint strings.
//
// NEX-native, zero-LLM, zero-network, pure Node.js stdlib.
// No imports from NEX internals — keep the auditor independent of
// what it audits.
//
// Four checks:
//   C1 — package.json dependency scan (dependencies + devDependencies)
//   C2 — import-graph scan for ES imports, dynamic imports, CJS require()
//   C3 — process.env.* reads of LLM API-key names (comments & strings stripped)
//   C4 — raw endpoint strings for known LLM providers (full text, strict)
//
// Bit-reproducibility: the output report contains no wall-clock
// timestamps and no absolute paths. File lists, blocklists, and
// findings are sorted. Re-runs produce identical SHA-256 on an
// unchanged tree.
//
// Exit codes: 0 if every check passes, 1 if any check finds a hit.

import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname  = path.dirname(__filename);
const toPosix    = (p) => p.replace(/\\/g, '/');

// D:/nx-brain is five levels up from this file:
//   docs/nex-brain/experiments/code/E0029/smoke.mjs
const BRAIN_ROOT  = toPosix(path.resolve(__dirname, '..', '..', '..', '..', '..'));
const REPORT_PATH = toPosix(path.join(__dirname, 'report-2026-12-31.json'));

// ----------------------------------------------------------------------
// Blocklists. Pinned in the harness. Extensible only by explicit edit.
// ----------------------------------------------------------------------
const MODULE_BLOCKLIST = [
  'anthropic',
  '@anthropic-ai/sdk',
  '@anthropic-ai/bedrock-sdk',
  '@anthropic-ai/vertex-sdk',
  'openai',
  '@openai/api',
  'cohere-ai',
  '@cohere-ai/sdk',
  'mistralai',
  '@mistralai/mistralai',
  'together-ai',
  'replicate',
  '@huggingface/inference',
  '@huggingface/transformers',
  'langchain',
  '@langchain/core',
  '@langchain/openai',
  '@langchain/anthropic',
  '@langchain/google-genai',
  'llamaindex',
  'ollama',
  '@google/generative-ai',
  '@google-ai/generativelanguage',
  'groq-sdk',
];

const ENV_KEY_BLOCKLIST = [
  'ANTHROPIC_API_KEY',
  'CLAUDE_API_KEY',
  'OPENAI_API_KEY',
  'COHERE_API_KEY',
  'MISTRAL_API_KEY',
  'TOGETHER_API_KEY',
  'REPLICATE_API_TOKEN',
  'HUGGINGFACE_API_KEY',
  'HF_TOKEN',
  'GOOGLE_GENAI_API_KEY',
  'GEMINI_API_KEY',
  'GROQ_API_KEY',
];

const ENDPOINT_BLOCKLIST = [
  'api.anthropic.com',
  'api.openai.com',
  'api.cohere.ai',
  'api.mistral.ai',
  'api.together.xyz',
  'api.replicate.com',
  'api-inference.huggingface.co',
  'generativelanguage.googleapis.com',
  'api.groq.com',
];

// ----------------------------------------------------------------------
// Scan configuration.
// ----------------------------------------------------------------------
const SCAN_ROOTS = [
  'src',
  'scripts',
  'docs/nex-brain/experiments/code',
  'data/nex-brain/self-knowledge',
];

const SKIP_DIR_NAMES = new Set([
  'node_modules',
  '.next',
  '.git',
  'dist',
  'build',
  '.vercel',
  '.wrangler',
  'coverage',
  '.turbo',
]);

const CODE_EXTENSIONS = new Set(['.js', '.mjs', '.cjs', '.ts', '.tsx', '.jsx']);

// The auditor itself must reference the blocklist strings to do its
// job. Exclude it from all scans — any OTHER file that mentions a
// blocked module or endpoint is still flagged.
const SELF_EXCLUDE_POSIX = toPosix(__filename);

// ----------------------------------------------------------------------
// Helpers.
// ----------------------------------------------------------------------
function sha256(buf) {
  return createHash('sha256').update(buf).digest('hex');
}

function walkCodeFiles(root) {
  const results = [];
  function recurse(dir) {
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const e of entries) {
      if (e.isDirectory()) {
        if (SKIP_DIR_NAMES.has(e.name)) continue;
        recurse(path.join(dir, e.name));
      } else if (e.isFile()) {
        const ext = path.extname(e.name).toLowerCase();
        if (CODE_EXTENSIONS.has(ext)) {
          const full = toPosix(path.join(dir, e.name));
          if (full === SELF_EXCLUDE_POSIX) continue;
          results.push(full);
        }
      }
    }
  }
  recurse(root);
  return results.sort();
}

function extractImports(text) {
  const mods = new Set();
  // ES static import: `import X from 'mod'`, `import 'mod'`, `import {a} from 'mod'`
  const importRe = /^\s*import\s+(?:[^'";\n]+?\s+from\s+)?['"]([^'"]+)['"]/gm;
  // Dynamic import: `import('mod')`
  const dynImportRe = /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g;
  // CommonJS require: `require('mod')`
  const requireRe = /\brequire\s*\(\s*['"]([^'"]+)['"]\s*\)/g;
  let m;
  while ((m = importRe.exec(text)) !== null) mods.add(m[1]);
  while ((m = dynImportRe.exec(text)) !== null) mods.add(m[1]);
  while ((m = requireRe.exec(text)) !== null) mods.add(m[1]);
  return [...mods].sort();
}

// Normalise a module path for blocklist comparison.
//   '@anthropic-ai/sdk/core' -> '@anthropic-ai/sdk'
//   'openai/resources' -> 'openai'
//   './local-file' -> './local-file'  (relative, never a blocklist hit)
function normaliseModule(mod) {
  if (mod.startsWith('.') || mod.startsWith('/') || mod.startsWith('node:')) return mod;
  if (mod.startsWith('@')) {
    const parts = mod.split('/');
    return parts.slice(0, 2).join('/');
  }
  return mod.split('/')[0];
}

// Strip comments and string-literal contents to reduce false positives
// for the env-var scan. (A comment saying "set ANTHROPIC_API_KEY to X"
// is not a runtime dependency.)
function stripCommentsAndStrings(text) {
  let s = text;
  s = s.replace(/\/\*[\s\S]*?\*\//g, ' ');
  s = s.replace(/\/\/[^\n]*/g, ' ');
  s = s.replace(/"(?:\\.|[^"\\])*"/g, '""');
  s = s.replace(/'(?:\\.|[^'\\])*'/g, "''");
  s = s.replace(/`(?:\\.|[^`\\])*`/g, '``');
  return s;
}

// ----------------------------------------------------------------------
// Checks.
// ----------------------------------------------------------------------
function checkPackageJson() {
  const pkgPath = path.join(BRAIN_ROOT, 'package.json');
  let pkg;
  try {
    pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
  } catch (e) {
    return {
      ok: false,
      scanned: 0,
      findings: [{ error: 'package.json unreadable', detail: e.message }],
    };
  }
  const deps    = pkg.dependencies    || {};
  const devDeps = pkg.devDependencies || {};
  const findings = [];
  for (const [name] of Object.entries(deps).sort()) {
    const n = normaliseModule(name);
    if (MODULE_BLOCKLIST.includes(n) || MODULE_BLOCKLIST.includes(name)) {
      findings.push({ dep: name, kind: 'dependency' });
    }
  }
  for (const [name] of Object.entries(devDeps).sort()) {
    const n = normaliseModule(name);
    if (MODULE_BLOCKLIST.includes(n) || MODULE_BLOCKLIST.includes(name)) {
      findings.push({ dep: name, kind: 'devDependency' });
    }
  }
  return {
    ok: findings.length === 0,
    scanned: Object.keys(deps).length + Object.keys(devDeps).length,
    findings,
  };
}

function checkImports(files) {
  const findings = [];
  for (const file of files) {
    let text;
    try { text = readFileSync(file, 'utf8'); } catch { continue; }
    const mods = extractImports(text);
    for (const mod of mods) {
      const n = normaliseModule(mod);
      if (MODULE_BLOCKLIST.includes(n) || MODULE_BLOCKLIST.includes(mod)) {
        findings.push({
          file: toPosix(path.relative(BRAIN_ROOT, file)),
          module: mod,
          normalised: n,
        });
      }
    }
  }
  findings.sort((a, b) => a.file.localeCompare(b.file) || a.module.localeCompare(b.module));
  return { ok: findings.length === 0, scanned: files.length, findings };
}

function checkEnvKeys(files) {
  const findings = [];
  const envDotRe     = /\bprocess\.env\.([A-Z0-9_]+)/g;
  const envBracketRe = /\bprocess\.env\[\s*["']([A-Z0-9_]+)["']\s*\]/g;
  for (const file of files) {
    let text;
    try { text = readFileSync(file, 'utf8'); } catch { continue; }
    const stripped = stripCommentsAndStrings(text);
    let m;
    while ((m = envDotRe.exec(stripped)) !== null) {
      if (ENV_KEY_BLOCKLIST.includes(m[1])) {
        findings.push({ file: toPosix(path.relative(BRAIN_ROOT, file)), key: m[1], form: 'dot' });
      }
    }
    while ((m = envBracketRe.exec(stripped)) !== null) {
      if (ENV_KEY_BLOCKLIST.includes(m[1])) {
        findings.push({ file: toPosix(path.relative(BRAIN_ROOT, file)), key: m[1], form: 'bracket' });
      }
    }
  }
  findings.sort((a, b) => a.file.localeCompare(b.file) || a.key.localeCompare(b.key));
  return { ok: findings.length === 0, scanned: files.length, findings };
}

function checkEndpoints(files) {
  const findings = [];
  for (const file of files) {
    let text;
    try { text = readFileSync(file, 'utf8'); } catch { continue; }
    for (const ep of ENDPOINT_BLOCKLIST) {
      if (text.includes(ep)) {
        findings.push({ file: toPosix(path.relative(BRAIN_ROOT, file)), endpoint: ep });
      }
    }
  }
  findings.sort((a, b) => a.file.localeCompare(b.file) || a.endpoint.localeCompare(b.endpoint));
  return { ok: findings.length === 0, scanned: files.length, findings };
}

// ----------------------------------------------------------------------
// Main.
// ----------------------------------------------------------------------
function main() {
  console.log('E0029 — Zero-LLM Dependency Audit');
  console.log('----------------------------------');
  console.log(`Brain root: ${BRAIN_ROOT}`);
  console.log('');

  // Collect code files from every scan root.
  const allFiles = [];
  const scannedRoots = [];
  for (const root of SCAN_ROOTS) {
    const abs = path.join(BRAIN_ROOT, root);
    const files = walkCodeFiles(abs);
    scannedRoots.push({ root, code_files: files.length });
    allFiles.push(...files);
  }
  allFiles.sort();

  console.log('Scanned roots:');
  for (const sr of scannedRoots) {
    console.log(`  ${sr.root}: ${sr.code_files} code files`);
  }
  console.log(`  TOTAL: ${allFiles.length} code files`);
  console.log('');

  // Run all four checks.
  const c1 = checkPackageJson();
  const c2 = checkImports(allFiles);
  const c3 = checkEnvKeys(allFiles);
  const c4 = checkEndpoints(allFiles);

  const checks = [
    { id: 'C1', name: 'package.json dependency scan',         result: c1 },
    { id: 'C2', name: 'Import-graph scan',                    result: c2 },
    { id: 'C3', name: 'LLM API-key env-var read scan',        result: c3 },
    { id: 'C4', name: 'LLM endpoint string-literal scan',     result: c4 },
  ];

  let anyFail = false;
  for (const c of checks) {
    const status = c.result.ok ? 'PASS' : 'FAIL';
    if (!c.result.ok) anyFail = true;
    console.log(`  [${status}] ${c.id} ${c.name} (${c.result.scanned} scanned, ${c.result.findings.length} findings)`);
    for (const f of c.result.findings) {
      console.log(`           - ${JSON.stringify(f)}`);
    }
  }

  const report = {
    record_type: 'zero_llm_audit_report',
    record_version: 1,
    experiment_id: 'E0029',
    harness: 'docs/nex-brain/experiments/code/E0029/smoke.mjs',
    blocklists: {
      modules:   [...MODULE_BLOCKLIST].sort(),
      env_keys:  [...ENV_KEY_BLOCKLIST].sort(),
      endpoints: [...ENDPOINT_BLOCKLIST].sort(),
    },
    scan_roots: SCAN_ROOTS,
    skip_directory_names: [...SKIP_DIR_NAMES].sort(),
    code_extensions: [...CODE_EXTENSIONS].sort(),
    scanned_roots: scannedRoots,
    total_code_files_scanned: allFiles.length,
    checks: checks.map(c => ({
      id: c.id,
      name: c.name,
      ok: c.result.ok,
      scanned: c.result.scanned,
      findings: c.result.findings,
    })),
    overall_pass: !anyFail,
  };

  writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2) + '\n', 'utf8');
  const reportSha = sha256(readFileSync(REPORT_PATH));

  console.log('');
  console.log(`Report: ${toPosix(path.relative(BRAIN_ROOT, REPORT_PATH))}`);
  console.log(`Report SHA-256: ${reportSha}`);
  console.log('');
  console.log(anyFail
    ? 'FAIL — zero-LLM invariant violated.'
    : 'PASS — zero LLM runtime dependencies detected.');

  process.exit(anyFail ? 1 : 0);
}

main();
