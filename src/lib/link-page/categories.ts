/**
 * NEX Link Page — link category presets.
 *
 * A category drives three things:
 *   1. the icon the public page renders next to the button,
 *   2. the editor's "Add a link" picker ordering,
 *   3. optional URL hints in the editor (eg. "your Instagram URL").
 *
 * Kept as data (not JSX) so the server + the editor + tests can share
 * one source. The component layer (editor + public renderer) maps a
 * category id to its SVG. No icons are embedded here.
 */
import type { LinkCategoryId } from './types.ts';

export interface LinkCategoryDefinition {
  id: LinkCategoryId;
  label: string;
  description: string;
  /** Placeholder shown in the URL input for this category. */
  urlPlaceholder: string;
}

export const LINK_CATEGORIES: readonly LinkCategoryDefinition[] = [
  { id: 'website', label: 'Website',    description: 'Any URL on the open web.',            urlPlaceholder: 'https://example.com' },
  { id: 'social',  label: 'Social',     description: 'Instagram, X, TikTok, Facebook…',     urlPlaceholder: 'https://instagram.com/yourname' },
  { id: 'music',   label: 'Music',      description: 'Spotify, Apple Music, SoundCloud…',    urlPlaceholder: 'https://open.spotify.com/artist/…' },
  { id: 'video',   label: 'Video',      description: 'YouTube, Vimeo, Twitch…',              urlPlaceholder: 'https://youtube.com/@yourname' },
  { id: 'shop',    label: 'Shop',       description: 'Online store, product page, catalogue.', urlPlaceholder: 'https://yourshop.example' },
  { id: 'contact', label: 'Contact',    description: 'WhatsApp, email, phone sign-up.',       urlPlaceholder: 'https://wa.me/44…' },
  { id: 'booking', label: 'Booking',    description: 'Calendar, reservation, tickets.',       urlPlaceholder: 'https://calendly.com/…' },
  { id: 'other',   label: 'Other',      description: 'Anything that doesn\'t fit above.',    urlPlaceholder: 'https://…' },
];

const BY_ID: Record<LinkCategoryId, LinkCategoryDefinition> = Object.fromEntries(
  LINK_CATEGORIES.map((c) => [c.id, c]),
) as Record<LinkCategoryId, LinkCategoryDefinition>;

export function getLinkCategoryDefinition(id: LinkCategoryId): LinkCategoryDefinition {
  return BY_ID[id] ?? BY_ID.other;
}
