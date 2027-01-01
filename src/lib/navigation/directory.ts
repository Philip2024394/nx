/**
 * NEX Directory — single source of truth for the two-level nav.
 *
 * Owner directive 2026-12-22: the hamburger entry point opens the
 * NEX Directory (compact icon grid), and each directory entry opens
 * its own Category Container showing sub-section rows. This file
 * owns the category list, each category's sub-sections, and the
 * entitlement predicate used to hide capability-gated entries.
 *
 * Deliberate design choices:
 *   - No icons are inlined here. Icons are chosen at the component
 *     layer (NexDirectory / CategoryContainer) so this module stays
 *     a pure data module and can be unit-tested without React.
 *   - Entitlement is an abstract predicate — this module never reads
 *     the entitlement snapshot itself. The host (PersonalDestination)
 *     resolves the snapshot and passes a predicate so this module
 *     has no server dependency and can be tested in isolation.
 *   - Sub-section targets are either an absolute route `href`
 *     (`/me/shop`, `/support`) OR a chassis overlay token (menuPage:
 *     'account' | 'inbox' | …) that the host already understands.
 *     Mixing the two lets this ride the existing MenuPageWhich
 *     overlay without reinventing the navigation chassis.
 *
 * NOT a replacement for the existing hamburger — the host still owns
 * the overlay root, back history and chassis clipping. This module
 * only tells the host *what* to display at each level.
 */

/** Which pre-existing in-chassis overlay to open. Mirrors
 *  MenuPageWhich in PersonalDestination.tsx. */
export type DirectoryOverlayTarget =
  | 'account'
  | 'inbox'
  | 'claim'
  | 'packages'
  | 'link-page-packages'
  | 'terms'
  | 'privacy'
  | 'vault';

/** Where a sub-section goes when the user taps it. */
export type DirectorySubTarget =
  | { kind: 'route'; href: string }
  | { kind: 'overlay'; which: DirectoryOverlayTarget }
  | { kind: 'action'; action: 'open-translator' | 'add-to-home' | 'copy-share' };

/** Which capability gates a category or sub-section, if any. */
export type DirectoryCapability =
  | 'vault'      // Business/Bisnis — hide for free personal accounts
  | 'claimed';   // Only for claimed accounts (hides for guests)

export interface DirectorySubSection {
  id: string;
  label: string;
  description?: string;
  target: DirectorySubTarget;
  requires?: DirectoryCapability;
}

export type DirectoryCategoryId =
  | 'chat'
  | 'contacts'
  | 'shop'
  | 'marketplace'
  | 'status'
  | 'live'
  | 'link-page'
  | 'nex-city'
  | 'vault'
  | 'profile'
  | 'translate'
  | 'packages'
  | 'settings'
  | 'help';

export interface DirectoryCategory {
  id: DirectoryCategoryId;
  label: string;
  description: string;
  /** Hide the whole tile when this capability predicate is false. */
  requires?: DirectoryCapability;
  /** Sub-sections rendered inside the category container. */
  subsections: readonly DirectorySubSection[];
}

/**
 * The catalogue. Ordering is the ordering shown in the grid.
 *
 * Every `target.href` here must point at a real, already-shipped page
 * — the directory never advertises unavailable features as working
 * destinations.
 */
export const DIRECTORY_CATEGORIES: readonly DirectoryCategory[] = [
  {
    id: 'chat',
    label: 'Chat',
    description: 'Messages, contacts and inbox.',
    subsections: [
      { id: 'inbox',    label: 'Inbox',          description: 'Your conversations and quote requests.', target: { kind: 'overlay', which: 'inbox' } },
      { id: 'chat-settings', label: 'Chat settings', description: 'Message preferences and auto-translate.', target: { kind: 'route', href: '/settings/chat' } },
    ],
  },
  {
    id: 'profile',
    label: 'Profile',
    description: 'Your public NEX destination.',
    subsections: [
      { id: 'my-account',  label: 'Account settings', description: 'Name, photo, country and preferences.',     target: { kind: 'overlay', which: 'account' } },
      { id: 'profile-page', label: 'Profile page',    description: 'Edit your bio and social links.',           target: { kind: 'route', href: '/me/account' } },
      { id: 'share-link',   label: 'Share NEX link',  description: 'Copy your public destination URL.',         target: { kind: 'action', action: 'copy-share' } },
    ],
  },
  {
    id: 'shop',
    label: 'Shop',
    description: 'Products, enquiries and growth.',
    subsections: [
      { id: 'my-shop',          label: 'Open my shop',       description: 'View your public shop.',                    target: { kind: 'route', href: '/me/shop' } },
      { id: 'shop-stats',       label: 'Shop statistics',    description: 'Listings, enquiries, activity this month.', target: { kind: 'route', href: '/me/shop/stats' } },
      { id: 'shop-enquiries',   label: 'Shop enquiries',     description: 'Respond to potential customers.',           target: { kind: 'overlay', which: 'inbox' } },
      { id: 'shop-packages',    label: 'Shop packages',      description: 'Manage your shop subscription.',            target: { kind: 'route', href: '/plans' } },
      { id: 'marketing',        label: 'Marketing packages', description: 'Door Knocker, promotion.',                  target: { kind: 'route', href: '/door-knocker' } },
    ],
  },
  {
    id: 'status',
    label: 'Status',
    description: 'Your daily broadcast feed.',
    subsections: [
      { id: 'my-status',       label: 'Manage status',      description: 'View, create and edit your status posts.', target: { kind: 'route', href: '/me/status' } },
    ],
  },
  {
    id: 'live',
    label: 'NEX Live',
    description: 'Public creator posts and discovery.',
    subsections: [
      { id: 'live-feed',   label: 'Open Live feed',   description: 'Browse public posts from creators.', target: { kind: 'route', href: '/live' } },
      { id: 'live-help',   label: 'How NEX Live works', description: 'What NEX Live is and who can see what.', target: { kind: 'route', href: '/live/how-it-works' } },
    ],
  },
  {
    id: 'link-page',
    label: 'Link Page',
    description: 'Your public link-in-bio page.',
    subsections: [
      // All entries point to `/me/link-page` today. That editor is the
      // single surface for create / manage / design / preview / stats /
      // packages / settings — we deliberately don't invent per-section
      // routes that would 404 or duplicate the editor's tabs.
      { id: 'link-open',     label: 'Open Link Page editor',  description: 'Create or edit your public /link/<you>.',    target: { kind: 'route', href: '/me/link-page' } },
      { id: 'link-packages', label: 'Link Page packages',     description: 'Compare Creator, Business and Pro.',         target: { kind: 'overlay', which: 'link-page-packages' } },
    ],
  },
  {
    id: 'nex-city',
    label: 'NEX City',
    description: 'The visual front door to NEX shopping.',
    subsections: [
      { id: 'city-index',    label: 'Open NEX City',    description: 'Streets, districts, malls and neighbourhoods.', target: { kind: 'route', href: '/nex-city' } },
      { id: 'city-explore',  label: 'Explore City',     description: 'Illustrative immersive mode.',                    target: { kind: 'route', href: '/nex-city/explore' } },
      { id: 'city-map',      label: 'Real Map',         description: 'Verified business locations (coming soon).',     target: { kind: 'route', href: '/nex-city/map' } },
    ],
  },
  {
    id: 'vault',
    label: 'Vault',
    description: 'Private media, PIN-protected.',
    requires: 'vault', // hidden entirely for free personal accounts
    subsections: [
      { id: 'vault-open', label: 'Open Vault', description: 'Enter your PIN to view private media.', target: { kind: 'overlay', which: 'vault' }, requires: 'vault' },
    ],
  },
  {
    id: 'translate',
    label: 'Translate',
    description: 'Auto-translate incoming messages.',
    subsections: [
      { id: 'translator-toggle', label: 'Auto translate', description: 'Turn translation on or off.', target: { kind: 'action', action: 'open-translator' } },
    ],
  },
  {
    id: 'packages',
    label: 'Packages',
    description: 'Plans, subscriptions and add-ons.',
    subsections: [
      { id: 'packages-overview', label: 'Available plans', description: 'See every NEX plan and package.',  target: { kind: 'overlay', which: 'packages' } },
      { id: 'billing-history',   label: 'Billing',         description: 'Your invoices and subscriptions.', target: { kind: 'route', href: '/billing' } },
    ],
  },
  {
    id: 'settings',
    label: 'Settings',
    description: 'Account, security and app preferences.',
    subsections: [
      { id: 'account-settings', label: 'Account',         description: 'Your display name, country and preferences.', target: { kind: 'overlay', which: 'account' } },
      { id: 'security',         label: 'Security',        description: 'Report a security or privacy concern.',       target: { kind: 'route', href: '/me/security' } },
      { id: 'chat-settings-s',  label: 'Chat',            description: 'Message preferences and auto-translate.',     target: { kind: 'route', href: '/settings/chat' } },
      { id: 'add-home',         label: 'Add to home',     description: 'Install NEX on your device.',                 target: { kind: 'action', action: 'add-to-home' } },
    ],
  },
  {
    id: 'help',
    label: 'Help',
    description: 'Support, legal and policy.',
    subsections: [
      { id: 'support',       label: 'Contact support',   description: 'Account, security and paid-plan support.', target: { kind: 'route', href: '/support' } },
      { id: 'billing-help',  label: 'Billing help',      description: 'Refunds, cancellations, payment info.',    target: { kind: 'route', href: '/legal/payment-billing' } },
      { id: 'terms',         label: 'Terms of service',  description: 'How NEX works for you and us.',             target: { kind: 'overlay', which: 'terms' } },
      { id: 'privacy',       label: 'Privacy policy',    description: 'What we hold and how we treat it.',        target: { kind: 'overlay', which: 'privacy' } },
      { id: 'how-nex-works', label: 'How NEX works',     description: 'A short tour of the product.',              target: { kind: 'route', href: '/how-nex-works' } },
    ],
  },
];

export const DIRECTORY_CATEGORY_IDS = DIRECTORY_CATEGORIES.map(
  (c) => c.id,
) as readonly DirectoryCategoryId[];

export function getDirectoryCategory(id: unknown): DirectoryCategory | null {
  if (typeof id !== 'string') return null;
  return DIRECTORY_CATEGORIES.find((c) => c.id === id) ?? null;
}

/**
 * Entitlement predicate — the host supplies this, this module never
 * reads the entitlement snapshot itself. This keeps the data module
 * dependency-free and lets the UI render identically on the preview
 * chassis (where no live snapshot is available) by passing a
 * conservative "free personal + claimed" predicate.
 */
export type HasCapabilityPredicate = (cap: DirectoryCapability) => boolean;

/**
 * Filter the catalogue for a given predicate. Returns a list where:
 *   - each hidden category is dropped,
 *   - each visible category retains only its allowed sub-sections.
 * A category with all sub-sections hidden is dropped too — never
 * render an empty container.
 */
export function visibleCategoriesFor(
  has: HasCapabilityPredicate,
): DirectoryCategory[] {
  const visible: DirectoryCategory[] = [];
  for (const cat of DIRECTORY_CATEGORIES) {
    if (cat.requires && !has(cat.requires)) continue;
    const subs = cat.subsections.filter((s) => !s.requires || has(s.requires));
    if (subs.length === 0) continue;
    visible.push({ ...cat, subsections: subs });
  }
  return visible;
}
