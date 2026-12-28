/**
 * NEX Link Page — Featured Link resolver.
 *
 * The public renderer "lifts" a single featured link above the regular
 * list so it doesn't appear twice. This module is the single source of
 * truth for that rule so the editor preview, the public page, and any
 * future server-rendered surface all agree.
 *
 * Resolution rules (2026-12-28 owner directive):
 *   1. If `page.featuredLinkId` is null / undefined / empty → nothing
 *      is featured and the regular list is returned unchanged.
 *   2. If the referenced id does NOT exist in `visibleLinks` (either
 *      because it was deleted or because it is currently disabled),
 *      nothing is featured. There is NO empty featured state — a
 *      broken reference renders as a normal page.
 *   3. If the reference resolves, the featured entry is removed from
 *      `listLinks` so it is not displayed twice.
 *
 * `visibleLinks` is the already-sorted, enabled-only list consumed by
 * `LinkPageView`. The helper does NOT re-sort or re-filter — it trusts
 * the caller's filtering so the sort order of the main list is never
 * disturbed by featuring a link.
 */
import type { LinkEntry, LinkPage } from './types.ts';

export interface FeaturedResolution {
  /** The featured link, or null when nothing should render as featured. */
  featured: LinkEntry | null;
  /** The list to render below the featured surface (featured excluded). */
  listLinks: readonly LinkEntry[];
}

export function resolveFeaturedLink(
  page: Pick<LinkPage, 'featuredLinkId'>,
  visibleLinks: readonly LinkEntry[],
): FeaturedResolution {
  const id = page.featuredLinkId ?? null;
  if (!id) return { featured: null, listLinks: visibleLinks };
  const featured = visibleLinks.find((l) => l.id === id) ?? null;
  if (!featured) return { featured: null, listLinks: visibleLinks };
  return {
    featured,
    listLinks: visibleLinks.filter((l) => l.id !== featured.id),
  };
}
