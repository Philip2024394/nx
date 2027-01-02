#!/usr/bin/env node
/**
 * Parse prod + sandbox PostgREST OpenAPI JSON and emit a machine-readable
 * diff of exposed tables, columns, types, and RPCs.
 *
 * READ-ONLY. Operates on the already-saved OpenAPI JSON files under
 * docs/artefacts/production-readiness/.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';

const prodPath = 'docs/artefacts/production-readiness/prod-openapi.json';
const sandPath = 'docs/artefacts/production-readiness/sandbox-openapi.json';
const prod = JSON.parse(readFileSync(prodPath, 'utf8'));
const sand = JSON.parse(readFileSync(sandPath, 'utf8'));

function collect(doc) {
  const out = { tables: {}, rpcs: [] };
  const defs = doc.definitions ?? {};
  const paths = doc.paths ?? {};
  for (const [name, def] of Object.entries(defs)) {
    // PostgREST definitions are tables/views exposed.
    const cols = {};
    for (const [colName, colSchema] of Object.entries(def.properties ?? {})) {
      cols[colName] = {
        type: colSchema.type ?? colSchema.format ?? 'unknown',
        format: colSchema.format,
        nullable: !((def.required ?? []).includes(colName)),
        default: colSchema.default,
        description: colSchema.description,
      };
    }
    out.tables[name] = { columns: cols };
  }
  for (const p of Object.keys(paths)) {
    if (p.startsWith('/rpc/')) out.rpcs.push(p.slice(5));
  }
  return out;
}

const prodShape = collect(prod);
const sandShape = collect(sand);

const prodTables = new Set(Object.keys(prodShape.tables));
const sandTables = new Set(Object.keys(sandShape.tables));
const prodRpcs = new Set(prodShape.rpcs);
const sandRpcs = new Set(sandShape.rpcs);

const onlyInProd = [...prodTables].filter((t) => !sandTables.has(t)).sort();
const onlyInSand = [...sandTables].filter((t) => !prodTables.has(t)).sort();
const inBoth = [...prodTables].filter((t) => sandTables.has(t)).sort();

const rpcOnlyProd = [...prodRpcs].filter((r) => !sandRpcs.has(r)).sort();
const rpcOnlySand = [...sandRpcs].filter((r) => !prodRpcs.has(r)).sort();
const rpcBoth = [...prodRpcs].filter((r) => sandRpcs.has(r)).sort();

const columnDiffs = [];
for (const t of inBoth) {
  const pCols = prodShape.tables[t].columns;
  const sCols = sandShape.tables[t].columns;
  const pNames = new Set(Object.keys(pCols));
  const sNames = new Set(Object.keys(sCols));
  const colsOnlyProd = [...pNames].filter((n) => !sNames.has(n));
  const colsOnlySand = [...sNames].filter((n) => !pNames.has(n));
  const typeMismatches = [];
  for (const n of [...pNames].filter((n) => sNames.has(n))) {
    const p = pCols[n];
    const s = sCols[n];
    if ((p.type ?? p.format) !== (s.type ?? s.format) || (p.format ?? '') !== (s.format ?? '')) {
      typeMismatches.push({
        col: n,
        prod: { type: p.type, format: p.format, default: p.default },
        sandbox: { type: s.type, format: s.format, default: s.default },
      });
    }
  }
  if (colsOnlyProd.length || colsOnlySand.length || typeMismatches.length) {
    columnDiffs.push({ table: t, colsOnlyProd, colsOnlySand, typeMismatches });
  }
}

const report = {
  generatedAt: new Date().toISOString(),
  summary: {
    prodTables: prodTables.size,
    sandTables: sandTables.size,
    commonTables: inBoth.length,
    onlyInProd: onlyInProd.length,
    onlyInSand: onlyInSand.length,
    prodRpcs: prodRpcs.size,
    sandRpcs: sandRpcs.size,
    rpcsOnlyProd: rpcOnlyProd.length,
    rpcsOnlySand: rpcOnlySand.length,
    tablesWithColumnDiffs: columnDiffs.length,
  },
  tablesOnlyInProd: onlyInProd,
  tablesOnlyInSandbox: onlyInSand,
  rpcsOnlyInProd: rpcOnlyProd,
  rpcsOnlyInSandbox: rpcOnlySand,
  commonRpcs: rpcBoth,
  columnDiffs,
};

mkdirSync('docs/artefacts/production-readiness', { recursive: true });
writeFileSync(
  'docs/artefacts/production-readiness/openapi-diff.json',
  JSON.stringify(report, null, 2),
);
console.log('summary:', JSON.stringify(report.summary, null, 2));
console.log('\ntablesOnlyInProd:', report.tablesOnlyInProd);
console.log('\ntablesOnlyInSandbox:', report.tablesOnlyInSandbox.slice(0, 40));
console.log('\nrpcsOnlyInProd:', report.rpcsOnlyInProd);
console.log('\nrpcsOnlyInSandbox:', report.rpcsOnlyInSandbox.slice(0, 40));
console.log('\ntables with column diffs:', report.tablesWithColumnDiffs);
console.log('\nartefact: docs/artefacts/production-readiness/openapi-diff.json');
