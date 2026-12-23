/**
 * NEX Live footer — slot composition (pure).
 *
 * Takes:
 *   - `paid`:    paid cards (already sorted `confirmedAt` ASC by caller)
 *   - `organic`: active organic placement cards (sorted by caller)
 *   - `maxSlots`: FOOTER_MAX_SLOTS from config
 *
 * Returns a `FooterSlot[]`:
 *   - Paid first, up to `maxSlots`.
 *   - Organic fills remaining slots.
 *   - If total === 0 and nothing eligible anywhere, returns a SINGLE
 *     discovery sentinel (never zero slots — the owner-binding rule).
 *
 * Pure. Testable in isolation. Does not touch the store, does not run IO.
 */

import { FOOTER_SOURCE_ORGANIC, FOOTER_SOURCE_PAID } from './config.ts';
import type { FooterCardView, FooterSlot, PlacementId } from './types.ts';

export interface PaidInput {
  readonly card: FooterCardView;
}

export interface OrganicInput {
  readonly placementId: PlacementId;
  readonly card: FooterCardView;
}

export interface ComposeArgs {
  readonly paid: readonly PaidInput[];
  readonly organic: readonly OrganicInput[];
  readonly maxSlots: number;
}

export function composeFooterSlots(args: ComposeArgs): readonly FooterSlot[] {
  const { paid, organic, maxSlots } = args;
  if (maxSlots <= 0) return [{ kind: 'discovery' }];

  const slots: FooterSlot[] = [];

  for (const p of paid) {
    if (slots.length >= maxSlots) break;
    slots.push({ kind: 'paid', card: p.card, source: FOOTER_SOURCE_PAID });
  }

  for (const o of organic) {
    if (slots.length >= maxSlots) break;
    slots.push({
      kind: 'organic',
      card: o.card,
      placementId: o.placementId,
      source: FOOTER_SOURCE_ORGANIC,
    });
  }

  if (slots.length === 0) {
    // Owner-binding: the footer is NEVER empty. Zero paid + zero organic
    // yields a purposeful discovery state, not a blank area.
    return [{ kind: 'discovery' }];
  }

  return slots;
}
