/**
 * NEX ecosystem badges — a sealed catalogue of NEX product surfaces an
 * owner can advertise on their Link Page.
 *
 * Owner directive 2026-12-28: a Link Page should be able to surface the
 * owner's presence on other NEX products (Shop, Chat, Live, Hire,
 * Creator) with a short canonical badge row. URLs are resolved HERE at
 * render time — never stored on the page record — so a rename of the
 * canonical URL scheme (eg /shop → /store) is a one-file change rather
 * than a data migration.
 *
 * Canonical-domain rule 2026-12-28 (sealed): the public NEX domain is
 * `https://nexapp.id`. Badge URLs compose off the same resolver used for
 * the Link Page QR code so a change to the domain never leaves badges
 * pointing at a stale origin.
 */

import type { LinkPageEcosystemBadgeId } from './types.ts';
import { getLinkPageCanonicalOrigin } from './canonical-origin.ts';

export interface EcosystemBadgeDescriptor {
  id: LinkPageEcosystemBadgeId;
  /** Short owner-facing label used in the editor. */
  label: string;
  /** Public-facing description shown on hover / tap. */
  description: string;
  /**
   * Relative path appended to the canonical origin. Builder adds the
   * owner's public slug when `withSlug` is true.
   */
  path: string;
  withSlug: boolean;
}

export const LINK_PAGE_ECOSYSTEM_BADGES: readonly EcosystemBadgeDescriptor[] = [
  {
    id: 'shop',
    label: 'Shop',
    description: 'See my shop on NEX',
    path: '/shop',
    withSlug: true,
  },
  {
    id: 'chat',
    label: 'Chat',
    description: 'Message me on NEX chat',
    path: '/chat',
    withSlug: true,
  },
  {
    id: 'live',
    label: 'Live',
    description: 'Catch me live on NEX',
    path: '/live',
    withSlug: true,
  },
  {
    id: 'hire',
    label: 'Hire',
    description: 'Hire me through NEX',
    path: '/hire',
    withSlug: true,
  },
  {
    id: 'creator',
    label: 'Creator',
    description: 'Follow my creator profile on NEX',
    path: '/creator',
    withSlug: true,
  },
] as const;

const DESCRIPTOR_BY_ID = new Map<LinkPageEcosystemBadgeId, EcosystemBadgeDescriptor>(
  LINK_PAGE_ECOSYSTEM_BADGES.map((b) => [b.id, b] as const),
);

export function getEcosystemBadgeDescriptor(
  id: LinkPageEcosystemBadgeId,
): EcosystemBadgeDescriptor | null {
  return DESCRIPTOR_BY_ID.get(id) ?? null;
}

/**
 * Resolve a badge id to its canonical URL for an owner. `slug` is the
 * owner's public NEX slug — the same value a Link Page is published
 * under. If the badge requires a slug but none is given, returns null
 * (caller should skip the badge rather than emit a broken link).
 */
export function resolveEcosystemBadgeUrl(
  id: LinkPageEcosystemBadgeId,
  slug: string | null,
  origin: string = getLinkPageCanonicalOrigin(),
): string | null {
  const d = DESCRIPTOR_BY_ID.get(id);
  if (!d) return null;
  if (d.withSlug && (!slug || !slug.trim())) return null;
  const tail = d.withSlug ? `/${encodeURIComponent(slug!.trim())}` : '';
  return `${origin}${d.path}${tail}`;
}

/**
 * Deduplicate + whitelist a stored list. Defensive — if a legacy badge
 * id survives a catalogue removal, it's filtered out here so the public
 * page never crashes.
 */
export function resolveEcosystemBadges(
  stored: readonly LinkPageEcosystemBadgeId[] | null | undefined,
): readonly LinkPageEcosystemBadgeId[] {
  if (!stored) return [];
  const seen = new Set<LinkPageEcosystemBadgeId>();
  const out: LinkPageEcosystemBadgeId[] = [];
  for (const id of stored) {
    if (!DESCRIPTOR_BY_ID.has(id)) continue;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}
