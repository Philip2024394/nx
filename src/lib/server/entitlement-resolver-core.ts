/**
 * NEX entitlement resolver — PURE CORE.
 *
 * This file contains only types, constants, and pure projections
 * from an EntitlementSnapshot. It does NOT import `server-only`,
 * does NOT touch Supabase, and does NOT depend on any runtime
 * environment — so it can be loaded from unit tests and reasoned
 * about without pulling in the service-role client chain.
 *
 * The DB-reading `resolveEntitlementSnapshot()` lives in the
 * sibling `entitlement-resolver.ts`, which is server-only.
 *
 * Grace policy (sealed 2026-12-21, DEC-GRACE):
 *   state=active      → capability is usable (reads + writes)
 *   state=grace       → read-only; writes blocked
 *   state=expired     → neither read nor write; files retained
 *   state=revoked     → neither; refund revocation
 */
import type { CapabilityCode } from '../billing/capabilities.ts';

export type GrantState = 'active' | 'grace' | 'expired' | 'revoked';

export interface CapabilityGrant {
  capabilityCode: CapabilityCode;
  state: GrantState;
  source: 'subscription' | 'purchase' | 'trial';
  sourceRef: string;
  activeUntil: string | null;
  graceUntil: string | null;
  updatedAt: string;
}

export interface EntitlementSnapshot {
  ownerId: string;
  /** Map of capability → best grant (highest precedence state). */
  byCapability: Record<string, CapabilityGrant>;
}

/**
 * State precedence for deduplication when more than one row exists
 * for the same (owner, capability). The PK enforces uniqueness in
 * practice; defensive ordering kept here for robustness.
 */
export const STATE_ORDER: Record<GrantState, number> = {
  active: 3,
  grace: 2,
  expired: 1,
  revoked: 0,
};

/** True when the capability is in `active` state (full use). */
export function hasActive(snap: EntitlementSnapshot, cap: CapabilityCode): boolean {
  return snap.byCapability[cap]?.state === 'active';
}

/** True when read-only use is allowed (active OR grace). */
export function hasReadAccess(snap: EntitlementSnapshot, cap: CapabilityCode): boolean {
  const s = snap.byCapability[cap]?.state;
  return s === 'active' || s === 'grace';
}

/** True when new writes / adds are allowed (active only). */
export function hasWriteAccess(snap: EntitlementSnapshot, cap: CapabilityCode): boolean {
  return snap.byCapability[cap]?.state === 'active';
}

// ─────────────────────────────────────────────────────────────
// Derived views
// ─────────────────────────────────────────────────────────────

export interface VaultView {
  tier: 'free' | 'business';
  state: 'active' | 'grace' | 'locked';
  graceUntil: string | null;
  canRead: boolean;
  canSave: boolean;
}

export function toVaultView(snap: EntitlementSnapshot): VaultView {
  const g = snap.byCapability['vault'] ?? snap.byCapability['business'];
  if (!g || g.state === 'expired' || g.state === 'revoked') {
    return {
      tier: 'free',
      state: 'locked',
      graceUntil: null,
      canRead: false,
      canSave: false,
    };
  }
  const state: VaultView['state'] = g.state === 'active' ? 'active' : 'grace';
  return {
    tier: 'business',
    state,
    graceUntil: g.graceUntil,
    canRead: state === 'active' || state === 'grace',
    canSave: state === 'active',
  };
}

export interface ShopView {
  productAllowance: number;
  hasPaidShop: boolean;
  inGrace: boolean;
}

export const FREE_SHOP_ALLOWANCE = 5;
export const PAID_SHOP_ALLOWANCE = 500;

export function toShopView(snap: EntitlementSnapshot): ShopView {
  const g = snap.byCapability['shop'];
  if (!g || g.state === 'expired' || g.state === 'revoked') {
    return { productAllowance: FREE_SHOP_ALLOWANCE, hasPaidShop: false, inGrace: false };
  }
  if (g.state === 'active') {
    return { productAllowance: PAID_SHOP_ALLOWANCE, hasPaidShop: true, inGrace: false };
  }
  return { productAllowance: PAID_SHOP_ALLOWANCE, hasPaidShop: true, inGrace: true };
}

export interface TranslatorView {
  enabled: boolean;
  inGrace: boolean;
}

export function toTranslatorView(snap: EntitlementSnapshot): TranslatorView {
  const g = snap.byCapability['translator'];
  if (!g || g.state === 'expired' || g.state === 'revoked') {
    return { enabled: false, inGrace: false };
  }
  return { enabled: true, inGrace: g.state === 'grace' };
}

export interface DoorKnockerView {
  activeTiers: readonly ('door_knocker_starter' | 'door_knocker_professional' | 'door_knocker_elite')[];
}

export function toDoorKnockerView(snap: EntitlementSnapshot): DoorKnockerView {
  const tiers: Array<'door_knocker_starter' | 'door_knocker_professional' | 'door_knocker_elite'> = [];
  for (const c of ['door_knocker_starter', 'door_knocker_professional', 'door_knocker_elite'] as const) {
    if (snap.byCapability[c]?.state === 'active') tiers.push(c);
  }
  return { activeTiers: tiers };
}
