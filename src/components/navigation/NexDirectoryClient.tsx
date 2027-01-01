'use client';

/**
 * NexDirectoryClient — standalone-page host for the two-level nav.
 *
 * The in-chassis NEX Directory has historically lived inside
 * PersonalDestination's hamburger overlay (DirectoryBody). Owner
 * directive 2026-12-29 promotes the directory to a first-class route
 * (`/nex-directory`) reached from the global PageShell hamburger, so
 * every surface in the app can jump straight to it without going
 * through Home.
 *
 * Two levels:
 *   Level 1 → NexDirectory tile grid
 *   Level 2 → CategoryContainer rows for the chosen category
 *
 * Because this host is a plain page (not the chassis overlay), it
 * cannot open in-chassis overlays. The sub-section targets are mapped
 * to real routes:
 *
 *   overlay 'account'            → /me
 *   overlay 'inbox'              → /inbox
 *   overlay 'claim'              → /claim
 *   overlay 'packages'           → /packages
 *   overlay 'link-page-packages' → /me/link-page
 *   overlay 'terms'              → /terms
 *   overlay 'privacy'            → /privacy
 *   overlay 'vault'              → /me/vault
 *
 *   action  'open-translator'    → /settings/chat
 *   action  'add-to-home'        → /install
 *   action  'copy-share'         → navigator.clipboard with /${slug}
 */
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import NexDirectory from './NexDirectory';
import CategoryContainer from './CategoryContainer';
import {
  type DirectoryCategoryId,
  type DirectoryOverlayTarget,
  type HasCapabilityPredicate,
  getDirectoryCategory,
} from '@/lib/navigation/directory';

interface Props {
  /** True when the viewer has claimed (non-guest) status. Drives the
   *  `claimed` capability predicate. */
  isClaimed: boolean;
  /** Public slug used to build the share URL for copy-share. Null when
   *  the viewer has not claimed yet. */
  slug: string | null;
}

export default function NexDirectoryClient({ isClaimed, slug }: Props) {
  const router = useRouter();
  const [openCategory, setOpenCategory] = useState<DirectoryCategoryId | null>(null);

  // Conservative capability predicate — free personal accounts never
  // see vault; claimed gate drives the claim/profile asymmetry. Kept
  // in sync with the host predicate inside PersonalDestination.
  const has: HasCapabilityPredicate = (cap) => {
    switch (cap) {
      case 'vault':   return false;
      case 'claimed': return isClaimed;
    }
  };

  function handleOpenRoute(href: string) {
    router.push(href);
  }

  function handleOpenOverlay(which: DirectoryOverlayTarget) {
    switch (which) {
      case 'account':            return router.push('/me');
      case 'inbox':              return router.push('/inbox');
      case 'claim':              return router.push('/claim');
      case 'packages':           return router.push('/packages');
      case 'link-page-packages': return router.push('/me/link-page');
      case 'terms':              return router.push('/terms');
      case 'privacy':            return router.push('/privacy');
      case 'vault':              return router.push('/me/vault');
    }
  }

  function handleAction(action: 'open-translator' | 'add-to-home' | 'copy-share') {
    switch (action) {
      case 'open-translator': return router.push('/settings/chat');
      case 'add-to-home':     return router.push('/install');
      case 'copy-share': {
        if (!slug) {
          router.push('/claim');
          return;
        }
        const url = `${window.location.origin}/${slug}`;
        void navigator.clipboard?.writeText(url).catch(() => {});
        return;
      }
    }
  }

  if (openCategory) {
    const category = getDirectoryCategory(openCategory);
    if (!category) {
      setOpenCategory(null);
      return null;
    }
    // Back-to-directory affordance removed per owner directive
    // 2026-12-30 — users return to the grid via the hamburger or
    // browser back navigation. CategoryContainer still receives
    // `onBack` so the chassis-embedded callers (PersonalDestination)
    // can supply their own back UI.
    return (
      <CategoryContainer
        category={category}
        onBack={() => setOpenCategory(null)}
        onOpenRoute={handleOpenRoute}
        onOpenOverlay={handleOpenOverlay}
        onAction={handleAction}
      />
    );
  }

  return (
    <NexDirectory
      has={has}
      onOpenCategory={(id) => setOpenCategory(id)}
    />
  );
}
