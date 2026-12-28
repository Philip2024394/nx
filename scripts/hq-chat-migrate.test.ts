/**
 * Tests for the C-2 chat-plane data migration tool.
 *
 * Exercises the pure validator + SQL emitters against a synthetic
 * store so we can assert the invariants without touching real data.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseArgs, runMigrate } from './hq-chat-migrate.ts';

function withFixture(
  store: Record<string, unknown>,
  fn: (path: string) => void,
): void {
  const dir = mkdtempSync(join(tmpdir(), 'nx-mig-'));
  const path = join(dir, 'store.json');
  try {
    writeFileSync(path, JSON.stringify(store), 'utf8');
    fn(path);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe('parseArgs', () => {
  it('rejects when no mode is given', () => {
    const r = parseArgs([]);
    assert.ok('error' in r);
  });

  it('parses --dry-run', () => {
    const r = parseArgs(['--dry-run']);
    assert.ok(!('error' in r));
    if (!('error' in r)) assert.equal(r.mode, 'dry-run');
  });

  it('parses --emit-sql with --out', () => {
    const r = parseArgs(['--emit-sql', '--out', 'foo.sql']);
    assert.ok(!('error' in r));
    if (!('error' in r)) {
      assert.equal(r.mode, 'emit-sql');
      assert.ok(r.out?.endsWith('foo.sql'));
    }
  });

  it('rejects unknown flag', () => {
    const r = parseArgs(['--pretend']);
    assert.ok('error' in r);
  });
});

describe('runMigrate dry-run', () => {
  it('normalises 32-char hex user ids to uuid shape', () => {
    withFixture(
      {
        users: {
          '886fbf085da23391319a31c843b449b7': {
            id: '886fbf085da23391319a31c843b449b7',
            nexId: 'NX-100001',
            state: 'claimed',
            displayName: 'Alex',
            createdAt: '2026-01-01T00:00:00Z',
            lastSeenAt: '2026-01-01T00:00:00Z',
          },
        },
        conversations: {},
        messages: {},
      },
      (path) => {
        const r = runMigrate({ mode: 'dry-run', storePath: path });
        assert.equal(r.ok, true);
        assert.equal(r.report?.users.valid, 1);
        assert.equal(r.report?.users.excludedNonUuid.length, 0);
      },
    );
  });

  it('excludes dev-smoke ids and reports them', () => {
    withFixture(
      {
        users: {
          '__smoke_A_123': {
            id: '__smoke_A_123',
            nexId: 'NX-900001',
            state: 'claimed',
            displayName: 'Smoke',
            createdAt: '2026-01-01T00:00:00Z',
            lastSeenAt: '2026-01-01T00:00:00Z',
          },
        },
        conversations: {},
        messages: {},
      },
      (path) => {
        const r = runMigrate({ mode: 'dry-run', storePath: path });
        assert.equal(r.report?.users.excludedNonUuid.length, 1);
        assert.equal(r.report?.users.valid, 0);
      },
    );
  });

  it('excludes conversations whose party is missing', () => {
    withFixture(
      {
        users: {
          '886fbf085da23391319a31c843b449b7': {
            id: '886fbf085da23391319a31c843b449b7',
            nexId: 'NX-100001',
            state: 'claimed',
            displayName: 'Alex',
            createdAt: '2026-01-01T00:00:00Z',
            lastSeenAt: '2026-01-01T00:00:00Z',
          },
        },
        conversations: {
          c1: {
            id: 'c1',
            ownerUserId: '886fbf085da23391319a31c843b449b7',
            visitorUserId: '__smoke_X_missing',
            status: 'pending',
            firstMessagePreview: 'hi',
            createdAt: '2026-01-01T00:00:00Z',
            updatedAt: '2026-01-01T00:00:00Z',
            lastMessageAt: '2026-01-01T00:00:00Z',
          },
        },
        messages: {},
      },
      (path) => {
        const r = runMigrate({ mode: 'dry-run', storePath: path });
        assert.equal(r.report?.conversations.valid, 0);
        assert.equal(r.report?.conversations.excludedMissingParty.length, 1);
      },
    );
  });

  it('excludes messages whose sender is not a conversation participant', () => {
    const uA = '886fbf085da23391319a31c843b449b7';
    const uB = 'a19c4f1df27e466de0aec1af567b4982';
    const uC = '5083aefb8f88ce2623f9d910e06c2da9';
    withFixture(
      {
        users: {
          [uA]: { id: uA, nexId: 'NX-100001', state: 'claimed', displayName: 'A', createdAt: '2026-01-01T00:00:00Z', lastSeenAt: '2026-01-01T00:00:00Z' },
          [uB]: { id: uB, nexId: 'NX-100002', state: 'claimed', displayName: 'B', createdAt: '2026-01-01T00:00:00Z', lastSeenAt: '2026-01-01T00:00:00Z' },
          [uC]: { id: uC, nexId: 'NX-100003', state: 'claimed', displayName: 'C', createdAt: '2026-01-01T00:00:00Z', lastSeenAt: '2026-01-01T00:00:00Z' },
        },
        conversations: {
          c1: {
            id: 'c1', ownerUserId: uA, visitorUserId: uB, status: 'accepted',
            firstMessagePreview: 'hi',
            createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z', lastMessageAt: '2026-01-01T00:00:00Z',
          },
        },
        messages: {
          m1: { id: 'm1', conversationId: 'c1', senderUserId: uA, body: 'from A', createdAt: '2026-01-01T00:00:01Z', readAt: null },
          m2: { id: 'm2', conversationId: 'c1', senderUserId: uC, body: 'from C (not a participant)', createdAt: '2026-01-01T00:00:02Z', readAt: null },
        },
      },
      (path) => {
        const r = runMigrate({ mode: 'dry-run', storePath: path });
        assert.equal(r.report?.messages.valid, 1);
        assert.equal(r.report?.messages.excludedOrphan.length, 1);
        assert.ok(r.report?.messages.excludedOrphan[0]?.reason.includes('participant'));
      },
    );
  });

  it('counts valid reactions and ignores orphan reactor ids', () => {
    const uA = '886fbf085da23391319a31c843b449b7';
    const uB = 'a19c4f1df27e466de0aec1af567b4982';
    withFixture(
      {
        users: {
          [uA]: { id: uA, nexId: 'NX-100001', state: 'claimed', displayName: 'A', createdAt: '2026-01-01T00:00:00Z', lastSeenAt: '2026-01-01T00:00:00Z' },
          [uB]: { id: uB, nexId: 'NX-100002', state: 'claimed', displayName: 'B', createdAt: '2026-01-01T00:00:00Z', lastSeenAt: '2026-01-01T00:00:00Z' },
        },
        conversations: {
          c1: {
            id: 'c1', ownerUserId: uA, visitorUserId: uB, status: 'accepted',
            firstMessagePreview: 'hi',
            createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z', lastMessageAt: '2026-01-01T00:00:00Z',
          },
        },
        messages: {
          m1: {
            id: 'm1', conversationId: 'c1', senderUserId: uA, body: 'hi',
            createdAt: '2026-01-01T00:00:01Z', readAt: null,
            reactions: { '👍': [uB, '__ghost_user__'] },
          },
        },
      },
      (path) => {
        const r = runMigrate({ mode: 'dry-run', storePath: path });
        assert.equal(r.report?.reactions.total, 2);
        assert.equal(r.report?.reactions.valid, 1);
        assert.equal(r.report?.reactions.excludedOrphan, 1);
      },
    );
  });
});

describe('runMigrate emit-sql', () => {
  it('emits a BEGIN/COMMIT block with all four tables', () => {
    const uA = '886fbf085da23391319a31c843b449b7';
    const uB = 'a19c4f1df27e466de0aec1af567b4982';
    withFixture(
      {
        users: {
          [uA]: { id: uA, nexId: 'NX-100001', state: 'claimed', displayName: 'A', createdAt: '2026-01-01T00:00:00Z', lastSeenAt: '2026-01-01T00:00:00Z', managedByHq: true, accountOwner: 'hq' },
          [uB]: { id: uB, nexId: 'NX-100002', state: 'claimed', displayName: 'B', createdAt: '2026-01-01T00:00:00Z', lastSeenAt: '2026-01-01T00:00:00Z' },
        },
        conversations: {
          c1: {
            id: 'c1', ownerUserId: uA, visitorUserId: uB, status: 'accepted',
            firstMessagePreview: 'hi',
            createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z', lastMessageAt: '2026-01-01T00:00:00Z',
          },
        },
        messages: {
          m1: {
            id: 'm1', conversationId: 'c1', senderUserId: uA, body: 'hi',
            createdAt: '2026-01-01T00:00:01Z', readAt: null,
            reactions: { '👍': [uB] },
          },
        },
      },
      (path) => {
        const dir = mkdtempSync(join(tmpdir(), 'nx-out-'));
        const out = join(dir, 'out.sql');
        try {
          const r = runMigrate({ mode: 'emit-sql', storePath: path, out });
          assert.ok(r.sql);
          const sql = r.sql ?? '';
          assert.ok(sql.includes('BEGIN;'));
          assert.ok(sql.includes('COMMIT;'));
          assert.ok(sql.includes('INSERT INTO users'));
          assert.ok(sql.includes('INSERT INTO conversations'));
          assert.ok(sql.includes('INSERT INTO messages'));
          assert.ok(sql.includes('INSERT INTO message_reactions'));
          // Hex → UUID shape converted.
          assert.ok(sql.includes('886fbf08-5da2-3391-319a-31c843b449b7'));
          // HQ columns carried through.
          assert.ok(sql.includes("'hq'"));
          // ON CONFLICT clauses present (safe re-run semantics).
          assert.ok(sql.includes('ON CONFLICT'));
        } finally {
          rmSync(dir, { recursive: true, force: true });
        }
      },
    );
  });

  it('quotes embedded apostrophes correctly in SQL strings', () => {
    const uA = '886fbf085da23391319a31c843b449b7';
    const uB = 'a19c4f1df27e466de0aec1af567b4982';
    withFixture(
      {
        users: {
          [uA]: { id: uA, nexId: 'NX-100001', state: 'claimed', displayName: "O'Brien", createdAt: '2026-01-01T00:00:00Z', lastSeenAt: '2026-01-01T00:00:00Z' },
          [uB]: { id: uB, nexId: 'NX-100002', state: 'claimed', displayName: 'B', createdAt: '2026-01-01T00:00:00Z', lastSeenAt: '2026-01-01T00:00:00Z' },
        },
        conversations: {},
        messages: {},
      },
      (path) => {
        const r = runMigrate({ mode: 'emit-sql', storePath: path });
        assert.ok(r.sql?.includes("O''Brien"));
        assert.ok(!r.sql?.includes("O'Brien'")); // bare apostrophe would corrupt SQL
      },
    );
  });
});
