/**
 * Unit tests for the Supabase support adapter.
 *
 * The adapter in src/lib/support/store-supabase.ts imports
 * `server-only`, which is a no-op at runtime in Node — it only throws
 * when bundled for a browser. These tests therefore run under Node's
 * test runner directly.
 *
 * All tests inject a fake Supabase-shaped client; no network traffic
 * is generated and `admin()` is never called. This is exactly the
 * boundary the acceptance tests require: the adapter is unit-testable
 * in isolation of the real database.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
// Import from the pure core so Node's test runner does not evaluate
// the `server-only` guard. The thin wrapper at ./store-supabase.ts
// re-exports the same symbol; the production route goes through it.
import {
  createSupabaseSupportAdapterCore as createSupabaseSupportAdapter,
  type SupportInsertableClient,
  type SupportPersistenceRecord,
} from './store-supabase-core.ts';

function makeRecord(
  overrides: Partial<SupportPersistenceRecord> = {},
): SupportPersistenceRecord {
  return {
    reference: 'NXSUP-20261226-TEST01',
    receivedAt: '2026-12-26T10:00:00.000Z',
    nexId: 'nx-test-user-id',
    slug: 'test-slug',
    tier: 'free',
    planId: 'free',
    email: 'tester@example.com',
    categoryId: 'account',
    transactionReference: null,
    description: 'Testing the adapter path.',
    ...overrides,
  };
}

interface Captured { table: string; row: Record<string, unknown> }

function mockClient(
  response: { error: { code?: string; message: string } | null } = { error: null },
): { client: SupportInsertableClient; calls: Captured[] } {
  const calls: Captured[] = [];
  const client: SupportInsertableClient = {
    from(table: string) {
      return {
        async insert(row: Record<string, unknown>) {
          calls.push({ table, row });
          return response;
        },
      };
    },
  };
  return { client, calls };
}

test('append inserts into the support_requests table with snake_case columns', async () => {
  const { client, calls } = mockClient();
  const adapter = createSupabaseSupportAdapter(client);

  await adapter.append(makeRecord());

  assert.equal(calls.length, 1);
  assert.equal(calls[0]!.table, 'support_requests');
  const row = calls[0]!.row;
  // Snake-case contract matches migration 0033.
  assert.equal(row.reference, 'NXSUP-20261226-TEST01');
  assert.equal(row.received_at, '2026-12-26T10:00:00.000Z');
  assert.equal(row.nex_id, 'nx-test-user-id');
  assert.equal(row.slug, 'test-slug');
  assert.equal(row.tier, 'free');
  assert.equal(row.plan_id, 'free');
  assert.equal(row.email, 'tester@example.com');
  assert.equal(row.category_id, 'account');
  assert.equal(row.transaction_reference, null);
  assert.equal(row.description, 'Testing the adapter path.');
});

test('append preserves identity verbatim — the adapter does not rewrite nex_id', async () => {
  // Owner-sealed invariant: the adapter is a pass-through for identity.
  // If a future edit injects a derived value here, this test must fail.
  const { client, calls } = mockClient();
  const adapter = createSupabaseSupportAdapter(client);

  await adapter.append(makeRecord({ nexId: 'deadbeef-cafefeed-f00d-face' }));
  assert.equal(calls[0]!.row.nex_id, 'deadbeef-cafefeed-f00d-face');
});

test('append throws on Supabase error — the error code is included for server-side logging', async () => {
  const { client } = mockClient({
    error: { code: '23505', message: 'duplicate key value violates unique constraint' },
  });
  const adapter = createSupabaseSupportAdapter(client);

  await assert.rejects(
    () => adapter.append(makeRecord()),
    (err: Error) => {
      // The thrown message is deliberately opaque to clients; the
      // route handler maps this to a generic 500. But server-side
      // logs can read the code suffix if needed.
      assert.match(err.message, /^supabase_support_insert_failed:/);
      assert.match(err.message, /23505/);
      return true;
    },
  );
});

test('append throws with unknown-code sentinel when Supabase returns a code-less error', async () => {
  const { client } = mockClient({
    error: { message: 'network blip' },
  });
  const adapter = createSupabaseSupportAdapter(client);

  await assert.rejects(
    () => adapter.append(makeRecord()),
    /supabase_support_insert_failed:unknown/,
  );
});

test('concurrent appends all land — adapter does not serialise or batch', async () => {
  // The whole point of migrating off the JSON append is race-free
  // concurrent writes. With a mock client we can prove the adapter
  // issues one insert per call, in parallel, without a shared lock.
  const { client, calls } = mockClient();
  const adapter = createSupabaseSupportAdapter(client);

  const refs = ['R1', 'R2', 'R3', 'R4', 'R5'];
  await Promise.all(refs.map((r) => adapter.append(makeRecord({ reference: r }))));

  assert.equal(calls.length, 5);
  const seen = calls.map((c) => c.row.reference).sort();
  assert.deepEqual(seen, [...refs].sort());
});
