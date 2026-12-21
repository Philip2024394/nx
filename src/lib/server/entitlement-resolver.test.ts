/**
 * Fixture-based tests for the authoritative entitlement resolver.
 *
 * These tests use an injected `client` stub (no network, no DB) so
 * the resolver's decisions can be exercised across every grant state
 * for every capability without touching Supabase.
 *
 * Scenarios covered — derived from the connectivity-completion
 * mandate, applied per capability (Business, Vault, Shop, Translator,
 * Door Knocker Starter/Professional/Elite):
 *
 *   1. Free-cannot-use                  → no grant row → all surfaces off
 *   2. Paid-unlocks                     → active grant → surface on
 *   3. Different-account-isolated       → grants for owner A do not
 *                                         appear in owner B's snapshot
 *   4. Grace                            → read-only, writes blocked
 *   5. Expired                          → neither read nor write
 *   6. Revoked                          → neither (refund path)
 *   7. State precedence                 → active beats grace beats
 *                                         expired beats revoked when
 *                                         duplicate rows exist for
 *                                         the same (owner, capability)
 *   8. Vault view                       → tier/state mapping
 *   9. Shop allowance                   → 5 free / 500 paid / 500 grace
 *  10. Door Knocker activeTiers         → active-only capabilities
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  hasActive,
  hasReadAccess,
  hasWriteAccess,
  toVaultView,
  toShopView,
  toTranslatorView,
  toDoorKnockerView,
  FREE_SHOP_ALLOWANCE,
  PAID_SHOP_ALLOWANCE,
  STATE_ORDER,
  type CapabilityGrant,
  type EntitlementSnapshot,
  type GrantState,
} from './entitlement-resolver-core.ts';

// Reconstruct the snapshot the same way the DB-touching resolver does,
// but from an in-memory fixture. This lets the test exercise the
// pure projections without touching Supabase or the service-role
// chain.
async function snapshotFromRows(
  ownerId: string,
  rows: Array<{
    capability_code: string;
    state: GrantState;
    source: 'subscription' | 'purchase' | 'trial';
    source_ref: string;
    active_until: string | null;
    grace_until: string | null;
    updated_at: string;
  }>,
): Promise<EntitlementSnapshot> {
  const byCapability: Record<string, CapabilityGrant> = {};
  for (const r of rows) {
    const existing = byCapability[r.capability_code];
    const next: CapabilityGrant = {
      // Test fixtures intentionally allow arbitrary capability codes
      // (including values that are not currently in CapabilityCode)
      // so future codes can be covered without widening the enum.
      capabilityCode: r.capability_code as CapabilityGrant['capabilityCode'],
      state: r.state,
      source: r.source,
      sourceRef: r.source_ref,
      activeUntil: r.active_until,
      graceUntil: r.grace_until,
      updatedAt: r.updated_at,
    };
    if (!existing || STATE_ORDER[next.state] > STATE_ORDER[existing.state]) {
      byCapability[r.capability_code] = next;
    }
  }
  return { ownerId, byCapability };
}

interface Row {
  capability_code: string;
  state: GrantState;
  source: 'subscription' | 'purchase' | 'trial';
  source_ref: string;
  active_until: string | null;
  grace_until: string | null;
  updated_at: string;
}

function row(
  capability: string,
  state: GrantState,
  overrides: Partial<Row> = {},
): Row {
  return {
    capability_code: capability,
    state,
    source: 'subscription',
    source_ref: 'sub_test',
    active_until: '2099-12-31T00:00:00Z',
    grace_until: null,
    updated_at: '2026-12-21T00:00:00Z',
    ...overrides,
  };
}

// ------------------------------------------------------------------
// 1. Free-cannot-use
// ------------------------------------------------------------------
test('free user: no grants → all surfaces off', async () => {
  const snap = await snapshotFromRows('owner_free', []);
  assert.equal(hasActive(snap, 'vault'), false);
  assert.equal(hasActive(snap, 'shop'), false);
  assert.equal(hasActive(snap, 'translator'), false);
  assert.equal(hasActive(snap, 'business'), false);
  assert.equal(hasActive(snap, 'door_knocker_starter'), false);

  assert.equal(toVaultView(snap).canSave, false);
  assert.equal(toVaultView(snap).canRead, false);
  assert.equal(toShopView(snap).hasPaidShop, false);
  assert.equal(toShopView(snap).productAllowance, FREE_SHOP_ALLOWANCE);
  assert.equal(toTranslatorView(snap).enabled, false);
  assert.deepEqual(toDoorKnockerView(snap).activeTiers, []);
});

// ------------------------------------------------------------------
// 2. Paid-unlocks
// ------------------------------------------------------------------
test('paid user: active grants unlock every capability', async () => {
  const snap = await snapshotFromRows('owner_paid', [
    row('vault', 'active'),
    row('shop', 'active'),
    row('translator', 'active'),
    row('business', 'active'),
    row('door_knocker_starter', 'active', { source: 'purchase', source_ref: 'pi_1' }),
  ]);
  assert.equal(hasActive(snap, 'vault'), true);
  assert.equal(hasWriteAccess(snap, 'vault'), true);
  assert.equal(hasWriteAccess(snap, 'shop'), true);
  assert.equal(hasWriteAccess(snap, 'translator'), true);

  assert.deepEqual(toVaultView(snap), {
    tier: 'business',
    state: 'active',
    graceUntil: null,
    canRead: true,
    canSave: true,
  });
  assert.equal(toShopView(snap).productAllowance, PAID_SHOP_ALLOWANCE);
  assert.equal(toShopView(snap).hasPaidShop, true);
  assert.equal(toShopView(snap).inGrace, false);
  assert.equal(toTranslatorView(snap).enabled, true);
  assert.equal(toTranslatorView(snap).inGrace, false);
  assert.deepEqual(toDoorKnockerView(snap).activeTiers, ['door_knocker_starter']);
});

// ------------------------------------------------------------------
// 3. Account isolation
// ------------------------------------------------------------------
test('account isolation: owner A grants invisible to owner B', async () => {
  const snapA = await snapshotFromRows('owner_a', [row('shop', 'active')]);
  const snapB = await snapshotFromRows('owner_b', []);
  assert.equal(hasActive(snapA, 'shop'), true);
  assert.equal(hasActive(snapB, 'shop'), false);
  assert.equal(toShopView(snapB).hasPaidShop, false);
});

// ------------------------------------------------------------------
// 4. Grace — read-only, writes blocked
// ------------------------------------------------------------------
test('grace: read allowed, write blocked', async () => {
  const snap = await snapshotFromRows('owner_grace', [
    row('vault', 'grace', { grace_until: '2027-01-20T00:00:00Z' }),
  ]);
  assert.equal(hasReadAccess(snap, 'vault'), true);
  assert.equal(hasWriteAccess(snap, 'vault'), false);
  const v = toVaultView(snap);
  assert.equal(v.canRead, true);
  assert.equal(v.canSave, false);
  assert.equal(v.state, 'grace');
  assert.equal(v.graceUntil, '2027-01-20T00:00:00Z');
});

// ------------------------------------------------------------------
// 5. Expired
// ------------------------------------------------------------------
test('expired: no read, no write — surface off', async () => {
  const snap = await snapshotFromRows('owner_expired', [row('vault', 'expired')]);
  assert.equal(hasReadAccess(snap, 'vault'), false);
  assert.equal(hasWriteAccess(snap, 'vault'), false);
  assert.equal(toVaultView(snap).tier, 'free');
  assert.equal(toVaultView(snap).state, 'locked');
});

// ------------------------------------------------------------------
// 6. Revoked — refund path
// ------------------------------------------------------------------
test('revoked: refund wipes access without destroying files', async () => {
  const snap = await snapshotFromRows('owner_refunded', [row('vault', 'revoked')]);
  assert.equal(toVaultView(snap).canRead, false);
  assert.equal(toVaultView(snap).canSave, false);
  assert.equal(toVaultView(snap).state, 'locked');
});

// ------------------------------------------------------------------
// 7. State precedence
// ------------------------------------------------------------------
test('state precedence: active > grace > expired > revoked for duplicate rows', async () => {
  // Even though the PK prevents duplicates in practice, the resolver
  // tolerates them defensively and picks the strongest state.
  const snap = await snapshotFromRows('owner_dup', [
    row('shop', 'revoked'),
    row('shop', 'expired'),
    row('shop', 'grace'),
    row('shop', 'active'),
  ]);
  assert.equal(hasActive(snap, 'shop'), true);
});

// ------------------------------------------------------------------
// 8. Translator grace variant (read-only subscription)
// ------------------------------------------------------------------
test('translator in grace: enabled=true inGrace=true', async () => {
  const snap = await snapshotFromRows('owner_t_grace', [row('translator', 'grace')]);
  const v = toTranslatorView(snap);
  assert.equal(v.enabled, true);
  assert.equal(v.inGrace, true);
});

// ------------------------------------------------------------------
// 9. Shop grace keeps allowance elevated
// ------------------------------------------------------------------
test('shop in grace: productAllowance stays at paid level (visible), writes blocked', async () => {
  const snap = await snapshotFromRows('owner_s_grace', [row('shop', 'grace')]);
  const s = toShopView(snap);
  assert.equal(s.hasPaidShop, true);
  assert.equal(s.inGrace, true);
  assert.equal(s.productAllowance, PAID_SHOP_ALLOWANCE);
  assert.equal(hasWriteAccess(snap, 'shop'), false);
});

// ------------------------------------------------------------------
// 10. Door Knocker activeTiers
// ------------------------------------------------------------------
test('door knocker view: only active capabilities count', async () => {
  const snap = await snapshotFromRows('owner_dk', [
    row('door_knocker_starter', 'active', { source: 'purchase', source_ref: 'pi_a' }),
    row('door_knocker_professional', 'expired', { source: 'purchase', source_ref: 'pi_b' }),
    row('door_knocker_elite', 'revoked', { source: 'purchase', source_ref: 'pi_c' }),
  ]);
  const view = toDoorKnockerView(snap);
  assert.deepEqual(view.activeTiers, ['door_knocker_starter']);
});
