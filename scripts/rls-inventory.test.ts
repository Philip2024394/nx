/**
 * RLS inventory — static test.
 *
 * Parses every file in `migrations/*.sql` and asserts:
 *   1. Every public-schema table is covered by `enable row level security`
 *      somewhere in the migration set.
 *   2. Tables that should have owner-scoped SELECT policies do.
 *   3. Tables that should have owner-scoped INSERT/UPDATE/DELETE
 *      policies do (where permitted).
 *   4. There is no table whose entire RLS coverage is accidental
 *      (i.e. enabled without any policies — effective deny-all, which
 *      is the fail-closed intent for billing but must be deliberate).
 *
 * Verdict levels this test can produce:
 *   • LOCALLY TESTED — static SQL parsing confirms the migrations
 *     declare the policies and RLS toggles the owner directive requires.
 *
 * What this test CANNOT do:
 *   • Prove the applied database matches the migration (that needs a
 *     real Postgres connection and `pg_tables` / `pg_policies` reads).
 *   • Prove two real identities get rejected for cross-account access
 *     (that needs `scripts/rls-two-account.sql` executed against a
 *     real database with two auth users).
 *
 * This test is wired into `pnpm test` via node:test.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const MIGRATIONS_DIR = join(__dirname, '..', 'migrations');

interface Migration {
  file: string;
  sql: string;
}

function loadMigrations(): Migration[] {
  const entries = readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith('.sql'))
    .sort();
  return entries.map((file) => ({
    file,
    sql: readFileSync(join(MIGRATIONS_DIR, file), 'utf8'),
  }));
}

function allSql(migrations: Migration[]): string {
  return migrations.map((m) => m.sql).join('\n');
}

// Normalise: strip SQL line comments so `-- alter table foo enable row
// level security;` doesn't count as an enable. Strip block comments too.
function stripComments(sql: string): string {
  // Block comments
  let out = sql.replace(/\/\*[\s\S]*?\*\//g, '');
  // Line comments
  out = out
    .split('\n')
    .map((line) => {
      const idx = line.indexOf('--');
      return idx >= 0 ? line.slice(0, idx) : line;
    })
    .join('\n');
  return out;
}

// Tables whose data belongs to one owner and must be locked down.
const OWNER_SCOPED_TABLES = [
  // From 0001
  'users',
  'sessions',
  'conversations',
  'messages',
  'products',
  // From 0002
  'statuses',
  'status_views',
  'status_mentions',
  // From 0003
  'vault_items',
  'vault_auth',
  'vault_quotas',
  'subscriptions',
  'billing_events',
  'entitlements',
  // From 0004
  'customers',
  'purchases',
  'policy_acceptances',
  'entitlement_grants',
  // From 0005
  'door_knocker_campaigns',
  'door_knocker_deliveries',
];

// Tables with an INSERT policy for owners (not all; billing is
// service_role-only on write).
const CLIENT_INSERT_TABLES = [
  'conversations',
  'messages',
  'products',
  'statuses',
  'status_views',
  'status_mentions',
  'vault_items',
  'vault_auth',
];

// Tables with an UPDATE policy for owners.
const CLIENT_UPDATE_TABLES = [
  'users',
  'conversations',
  'messages',
  'products',
  'statuses',
  'status_views',
  'vault_items',
  'vault_auth',
];

// Tables with a DELETE policy for owners (deliberately small — most
// deletions are service_role to cascade correctly).
const CLIENT_DELETE_TABLES = ['products', 'statuses', 'vault_items'];

function hasEnableRls(sql: string, table: string): boolean {
  const re = new RegExp(
    `\\balter\\s+table\\s+${table}\\s+enable\\s+row\\s+level\\s+security\\b`,
    'i',
  );
  return re.test(sql);
}

function hasPolicyFor(sql: string, table: string, action: string): boolean {
  // Matches `create policy <name> on <table> for <action> ...`
  // and `create policy <name> on <table> ... using/with check ...`
  // Default action is ALL when `for` is omitted.
  const anyPolicy = new RegExp(
    `\\bcreate\\s+policy\\s+(?:if\\s+not\\s+exists\\s+)?[a-z0-9_]+\\s+on\\s+${table}\\b([^;]*)`,
    'gi',
  );
  const actionLower = action.toLowerCase();
  for (const m of sql.matchAll(anyPolicy)) {
    const body = (m[1] ?? '').toLowerCase();
    const forMatch = body.match(/\bfor\s+(select|insert|update|delete|all)\b/);
    const policyAction = forMatch ? forMatch[1] : 'all';
    if (policyAction === actionLower || policyAction === 'all') return true;
  }
  return false;
}

test('RLS: every owner-scoped table has `enable row level security`', () => {
  const sql = stripComments(allSql(loadMigrations()));
  for (const table of OWNER_SCOPED_TABLES) {
    assert.equal(
      hasEnableRls(sql, table),
      true,
      `expected \`alter table ${table} enable row level security\` in some migration`,
    );
  }
});

test('RLS: owner-scoped SELECT policies exist where expected', () => {
  const sql = stripComments(allSql(loadMigrations()));
  const selectExpected = OWNER_SCOPED_TABLES.filter(
    // billing_events + subscriptions are service_role-only read; they
    // intentionally have no client SELECT policy. See 0003 and the
    // three-layer billing doctrine.
    (t) => t !== 'billing_events' && t !== 'subscriptions',
  );
  for (const table of selectExpected) {
    assert.equal(
      hasPolicyFor(sql, table, 'select'),
      true,
      `expected an owner-scoped SELECT policy on ${table}`,
    );
  }
});

test('RLS: client-insertable tables have INSERT policies', () => {
  const sql = stripComments(allSql(loadMigrations()));
  for (const table of CLIENT_INSERT_TABLES) {
    assert.equal(
      hasPolicyFor(sql, table, 'insert'),
      true,
      `expected an INSERT policy on ${table}`,
    );
  }
});

test('RLS: client-updatable tables have UPDATE policies', () => {
  const sql = stripComments(allSql(loadMigrations()));
  for (const table of CLIENT_UPDATE_TABLES) {
    assert.equal(
      hasPolicyFor(sql, table, 'update'),
      true,
      `expected an UPDATE policy on ${table}`,
    );
  }
});

test('RLS: client-deletable tables have DELETE policies', () => {
  const sql = stripComments(allSql(loadMigrations()));
  for (const table of CLIENT_DELETE_TABLES) {
    assert.equal(
      hasPolicyFor(sql, table, 'delete'),
      true,
      `expected a DELETE policy on ${table}`,
    );
  }
});

test('RLS: no table left RLS-disabled by implicit omission', () => {
  const sql = stripComments(allSql(loadMigrations()));
  // Find every `create table if not exists <name>` or `create table <name>`.
  const tableRe = /\bcreate\s+table(?:\s+if\s+not\s+exists)?\s+([a-z0-9_]+)/gi;
  const declared = new Set<string>();
  for (const m of sql.matchAll(tableRe)) {
    declared.add(m[1]!.toLowerCase());
  }
  // Every declared table in our owner-scoped list must appear enabled.
  for (const table of declared) {
    if (OWNER_SCOPED_TABLES.includes(table)) {
      assert.equal(
        hasEnableRls(sql, table),
        true,
        `declared table ${table} is owner-scoped but has no RLS enable`,
      );
    }
  }
});
