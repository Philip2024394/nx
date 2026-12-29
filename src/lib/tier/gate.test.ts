/**
 * Unit tests for src/lib/tier — persistenceTarget routing and tier
 * resolution precedence (authoritative > cache > default-*).
 *
 * The `source` discriminant distinguishes three "default" failure
 * modes so callers can decide between routing a user as free vs.
 * surfacing a hard error:
 *   - default-anonymous      (no userId — anonymous caller)
 *   - default-no-admin       (admin client unbound — local dev)
 *   - default-lookup-failed  (admin bound; BOTH subscription + cache
 *                             reads errored — production failure, do
 *                             NOT silently downgrade paid → free)
 *
 * Imports from `./gate-pure` rather than `./gate` so the test runs
 * under `node --test --experimental-strip-types` without pulling in
 * the `server-only` guard.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { persistenceTarget, resolveTierWithClient } from './gate-pure.ts';

const resolveTier = (
  userId: string | null,
  opts: { adminClient?: unknown } = {},
) =>
  resolveTierWithClient(
    userId,
    (opts.adminClient ?? null) as Parameters<typeof resolveTierWithClient>[1],
  );

// ─── persistenceTarget — pure routing ──────────────────────────────────

test('persistenceTarget: always-Supabase classes ignore tier', () => {
  for (const tier of ['free', 'paid'] as const) {
    assert.equal(persistenceTarget('public-profile', tier), 'supabase');
    assert.equal(persistenceTarget('public-product', tier), 'supabase');
    assert.equal(persistenceTarget('public-live-feed', tier), 'supabase');
    assert.equal(persistenceTarget('public-link-page', tier), 'supabase');
    assert.equal(persistenceTarget('billing', tier), 'supabase');
    assert.equal(persistenceTarget('analytics', tier), 'supabase');
    assert.equal(persistenceTarget('hq', tier), 'supabase');
    assert.equal(persistenceTarget('support-request', tier), 'supabase');
  }
});

test('persistenceTarget: paid-only classes deny for free, persist for paid', () => {
  for (const cls of ['hire-enquiry', 'work-order', 'vault'] as const) {
    assert.equal(persistenceTarget(cls, 'free'), 'denied');
    assert.equal(persistenceTarget(cls, 'paid'), 'supabase');
  }
});

test('persistenceTarget: private chat classes route by tier', () => {
  for (const cls of [
    'private-chat',
    'private-chat-media',
    'call-metadata',
  ] as const) {
    assert.equal(persistenceTarget(cls, 'free'), 'device-relay');
    assert.equal(persistenceTarget(cls, 'paid'), 'supabase');
  }
});

// ─── resolveTier — precedence + safety ─────────────────────────────────

type FakeBehaviour =
  | { kind: 'subscription-paid' }
  | { kind: 'subscription-free' }
  | { kind: 'subscription-error'; cacheTier?: 'free' | 'paid' | null }
  | { kind: 'no-admin' };

type FakeAdmin = { from: (table: string) => unknown } | null;

function fakeAdmin(behaviour: FakeBehaviour): FakeAdmin {
  return makeFake(behaviour);
}

function makeFake(behaviour: FakeBehaviour): FakeAdmin {
  if (behaviour.kind === 'no-admin') return null;
  return {
    from(table: string) {
      return {
        select() {
          return this;
        },
        eq() {
          return this;
        },
        in() {
          return this;
        },
        limit() {
          return this;
        },
        maybeSingle: async () => {
          if (table === 'users' && behaviour.kind === 'subscription-error') {
            if (behaviour.cacheTier == null) {
              return { data: null, error: null };
            }
            return { data: { tier: behaviour.cacheTier }, error: null };
          }
          return { data: null, error: null };
        },
        then(resolve: (v: unknown) => void) {
          if (table === 'subscriptions') {
            if (behaviour.kind === 'subscription-paid') {
              resolve({ data: [{ status: 'active', plan: 'nx_pro' }], error: null });
            } else if (behaviour.kind === 'subscription-free') {
              resolve({ data: [], error: null });
            } else if (behaviour.kind === 'subscription-error') {
              resolve({ data: null, error: { code: 'XX000', message: 'boom' } });
            }
          } else {
            resolve({ data: null, error: null });
          }
        },
      };
    },
  } as unknown as NonNullable<FakeAdmin>;
}

test('resolveTier: null userId → free/default-anonymous (not destructiveSafe)', async () => {
  const ctx = await resolveTier(null);
  assert.equal(ctx.tier, 'free');
  assert.equal(ctx.source, 'default-anonymous');
  assert.equal(ctx.destructiveSafe, false);
});

test('resolveTier: active subscription → paid/authoritative/destructiveSafe', async () => {
  const ctx = await resolveTier('u1', {
    adminClient: fakeAdmin({ kind: 'subscription-paid' }) as never,
  });
  assert.equal(ctx.tier, 'paid');
  assert.equal(ctx.source, 'authoritative');
  assert.equal(ctx.destructiveSafe, true);
});

test('resolveTier: no subscription → free/authoritative/destructiveSafe', async () => {
  const ctx = await resolveTier('u1', {
    adminClient: fakeAdmin({ kind: 'subscription-free' }) as never,
  });
  assert.equal(ctx.tier, 'free');
  assert.equal(ctx.source, 'authoritative');
  assert.equal(ctx.destructiveSafe, true);
});

test('resolveTier: subscription query error + cache=paid → paid/cache (NOT destructiveSafe)', async () => {
  const ctx = await resolveTier('u1', {
    adminClient: fakeAdmin({
      kind: 'subscription-error',
      cacheTier: 'paid',
    }) as never,
  });
  assert.equal(ctx.tier, 'paid');
  assert.equal(ctx.source, 'cache');
  assert.equal(ctx.destructiveSafe, false);
});

test('resolveTier: subscription query error + no cache → free/default-lookup-failed', async () => {
  const ctx = await resolveTier('u1', {
    adminClient: fakeAdmin({
      kind: 'subscription-error',
      cacheTier: null,
    }) as never,
  });
  assert.equal(ctx.tier, 'free');
  assert.equal(ctx.source, 'default-lookup-failed');
  assert.equal(ctx.destructiveSafe, false);
});

test('resolveTier: no admin client → free/default-no-admin', async () => {
  const ctx = await resolveTier('u1', { adminClient: null });
  assert.equal(ctx.tier, 'free');
  assert.equal(ctx.source, 'default-no-admin');
  assert.equal(ctx.destructiveSafe, false);
});
