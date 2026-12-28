/**
 * Idempotent application of the HQ Managed Accounts seed to the live store.
 *
 * Safe to call on every cold boot. It only ADDS missing seed rows and
 * flips Alex/Clare/each seed row to `managedByHq=true` once. Existing
 * user-authored content on any row is preserved; profile fields on the
 * 18 synthesised accounts are only filled when currently null/absent.
 *
 * Call sites:
 *   • boot: via the data store's load() path (see store.ts)
 *   • CLI: scripts/hq-seed-accounts.ts
 */
import type { NexUser } from '../../types.ts';
import { internalId } from '../../ids.ts';
import {
  __unsafe_loadStore,
  __unsafe_persistSoon,
} from '../../data/store.ts';
import { HQ_PRESERVED_ACCOUNTS, HQ_SEED_PROFILES, HQ_SEED_TOTAL_COUNT } from './seed.ts';

export interface SeedReport {
  preservedMarked: number;
  newlyCreated: number;
  existingBackfilled: number;
  totalManaged: number;
  expectedManaged: number;
}

const HQ_SEED_ACTOR_ID = 'hq-seed';

export async function applyHqSeed(): Promise<SeedReport> {
  const s = await __unsafe_loadStore();
  const now = new Date().toISOString();
  let preservedMarked = 0;
  let newlyCreated = 0;
  let existingBackfilled = 0;

  // 1. Mark Alex + Clare HQ-managed without touching any other field.
  for (const preserved of HQ_PRESERVED_ACCOUNTS) {
    const existing = Object.values(s.users).find(
      (u) => u.slug === preserved.slug && u.nexId === preserved.nexId,
    );
    if (!existing) continue;
    if (existing.managedByHq !== true) {
      existing.managedByHq = true;
      existing.accountOwner = 'hq';
      existing.hqManagedAt = existing.hqManagedAt ?? now;
      existing.hqLastActorNexId = existing.hqLastActorNexId ?? HQ_SEED_ACTOR_ID;
      preservedMarked++;
    }
  }

  // 2. Insert the 18 additional HQ-managed accounts if not already present.
  for (const p of HQ_SEED_PROFILES) {
    const existing = Object.values(s.users).find(
      (u) => u.slug === p.slug || u.nexId === p.nexId,
    );
    if (existing) {
      // Row already there — only backfill HQ ownership fields.
      let changed = false;
      if (existing.managedByHq !== true) {
        existing.managedByHq = true;
        changed = true;
      }
      if (existing.accountOwner !== 'hq') {
        existing.accountOwner = 'hq';
        changed = true;
      }
      if (!existing.hqManagedAt) {
        existing.hqManagedAt = now;
        changed = true;
      }
      if (!existing.hqLastActorNexId) {
        existing.hqLastActorNexId = HQ_SEED_ACTOR_ID;
        changed = true;
      }
      if (changed) existingBackfilled++;
      continue;
    }
    const user: NexUser = {
      id: internalId(),
      nexId: p.nexId,
      slug: p.slug,
      state: 'claimed',
      displayName: p.displayName,
      country: p.country,
      currencyPref: p.currencyPref,
      profileImage: p.profileImagePreset,
      about: p.about,
      tagline: p.tagline,
      occupation: p.occupation,
      location: {
        city: p.city,
        region: p.region,
        enabled: true,
        coords: p.coords,
      },
      hideOnline: false,
      socials: {
        instagram: p.socials.instagram ?? null,
        tiktok: p.socials.tiktok ?? null,
        x: p.socials.x ?? null,
        facebook: p.socials.facebook ?? null,
        youtube: p.socials.youtube ?? null,
      },
      createdAt: now,
      lastSeenAt: now,
      managedByHq: true,
      accountOwner: 'hq',
      hqManagedAt: now,
      hqLastActorNexId: HQ_SEED_ACTOR_ID,
    };
    s.users[user.id] = user;
    // Seed a Free non-entitled subscription so public shop surfaces resolve.
    s.subscriptions[user.id] = {
      userId: user.id,
      planId: 'free',
      market: null,
      status: 'none',
      billingActive: false,
    };
    newlyCreated++;
  }

  if (preservedMarked > 0 || newlyCreated > 0 || existingBackfilled > 0) {
    await __unsafe_persistSoon();
  }

  const totalManaged = Object.values(s.users).filter(
    (u) => u.managedByHq === true && u.accountOwner === 'hq',
  ).length;

  return {
    preservedMarked,
    newlyCreated,
    existingBackfilled,
    totalManaged,
    expectedManaged: HQ_SEED_TOTAL_COUNT,
  };
}
