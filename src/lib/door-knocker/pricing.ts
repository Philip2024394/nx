/**
 * Door Knocker — package catalogue.
 *
 * Indicative pricing only. Owner directive 2026-12-19: these prices are
 * placeholders for the public-facing preview. They are NOT commercially
 * binding and MUST be labelled as such at every surface they render on.
 * `isAvailableForPurchase` is hard-coded to `false` here so no code path
 * can accidentally treat the catalogue as live.
 *
 * Package shape (owner-authorised 2026-12-19):
 *   - Each tier has a KNOCK count — 100 / 200 / 300 — which is the
 *     promise. We guarantee that many doors open. We do NOT promise the
 *     person behind the door wants to chat; when they do, they get
 *     direct chat and full shop access via the NEX destination.
 *
 * Why this file lives in src/lib (not src/app or a JSON blob):
 *   - Pages, components and the entitlement API route all need the same
 *     list; a module keeps them in sync with one edit.
 *   - Types travel with the data — a tier added here lights up every
 *     consumer.
 *
 * This file is pure data + pure functions. It MUST NOT import from the
 * store, session, or any I/O module.
 */

export type DoorKnockerPackageId = 'starter' | 'professional' | 'elite';

export interface DoorKnockerPackage {
  id: DoorKnockerPackageId;
  /** Display name as shown on cards. */
  name: string;
  /** Short one-line hook under the name. */
  tagline: string;
  /** Indicative headline price in minor units (USD cents). NOT binding. */
  priceMinor: number;
  currency: 'USD';
  /** Number of doors NEX guarantees to knock for this tier. */
  knocks: number;
  /** Public asset path for the tier's hero image. */
  imageSrc: string;
  /** Short alt text for screen readers. */
  imageAlt: string;
  /** What the owner gets. Two-ish sentences per bullet max. */
  inclusions: readonly string[];
  /** Operational envelope copy, rendered under the inclusions. */
  envelope: string;
  /** Marketing-style ordering hint; lower first. */
  order: number;
}

/**
 * The three tiers. Indicative prices + door-knock counts confirmed by
 * owner 2026-12-19 as non-binding placeholders. May be changed at any
 * time without commercial impact while `isAvailableForPurchase` is false.
 */
export const DOOR_KNOCKER_PACKAGES: Record<DoorKnockerPackageId, DoorKnockerPackage> = {
  starter: {
    id: 'starter',
    name: 'Starter',
    tagline: '100 doors knocked. 100 chances to start a conversation.',
    priceMinor: 5500,
    currency: 'USD',
    knocks: 100,
    imageSrc: '/door-knocker/door-knock.png',
    imageAlt: 'Fist knocking on a wooden door — Door Knocker Starter package illustration',
    inclusions: [
      '100 targeted door knocks in the market you choose.',
      'Every door we open is a direct chat line into your NEX destination.',
      'Full shop access for anyone who wants to continue the conversation.',
      'Written recap of outcomes at the end of the campaign window.',
    ],
    envelope: 'Short campaign. Ideal for a first try or a single product focus.',
    order: 1,
  },
  professional: {
    id: 'professional',
    name: 'Professional',
    tagline: '200 doors knocked. Twice the reach, same direct chat connection.',
    priceMinor: 9500,
    currency: 'USD',
    knocks: 200,
    imageSrc: '/door-knocker/door-knock.png',
    imageAlt: 'Fist knocking on a wooden door — Door Knocker Professional package illustration',
    inclusions: [
      '200 targeted door knocks across a wider segment of your market.',
      'Every opened door lands straight in your NEX destination chat.',
      'Mid-campaign check-in with the NEX team to adjust messaging.',
      'Shareable summary you can take to your own community after the window closes.',
    ],
    envelope: 'Longer campaign. Suits shops with several products and some early traction.',
    order: 2,
  },
  elite: {
    id: 'elite',
    name: 'Elite',
    tagline: '300 doors knocked. Signature-launch reach with priority handling.',
    priceMinor: 12500,
    currency: 'USD',
    knocks: 300,
    imageSrc: '/door-knocker/door-knock.png',
    imageAlt: 'Fist knocking on a wooden door — Door Knocker Elite package illustration',
    inclusions: [
      '300 targeted door knocks — our highest tier.',
      'Every opened door opens a direct chat into your NEX destination.',
      'Dedicated NEX point of contact for the duration of the campaign.',
      'Priority slot in the NEX operations queue.',
    ],
    envelope: 'Flagship campaign. Best for a signature launch or a brand moment.',
    order: 3,
  },
};

/** Catalogue is never purchasable until Stripe integration is authorised. */
export const DOOR_KNOCKER_IS_AVAILABLE_FOR_PURCHASE = false as const;

/** Stable, order-sorted list for rendering. */
export function listDoorKnockerPackages(): readonly DoorKnockerPackage[] {
  return Object.values(DOOR_KNOCKER_PACKAGES).sort((a, b) => a.order - b.order);
}

export function getDoorKnockerPackage(id: unknown): DoorKnockerPackage | null {
  if (id !== 'starter' && id !== 'professional' && id !== 'elite') return null;
  return DOOR_KNOCKER_PACKAGES[id];
}

/** Format minor-unit price for the catalogue currency. */
export function formatDoorKnockerPrice(pkg: DoorKnockerPackage): string {
  const major = (pkg.priceMinor / 100).toFixed(0);
  const symbol = pkg.currency === 'USD' ? '$' : '';
  return `${symbol}${major}`;
}
