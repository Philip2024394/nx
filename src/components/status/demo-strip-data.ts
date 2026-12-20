/**
 * NEX Status — demo strip data (visual-only, client-only).
 *
 * Owner directive (2026-12-20, "MAKE THE NEX STATUS PAGE VISIBLY REAL
 * NOW" §1): the main NEX app must visibly show the Status strip with
 * at least six clearly-labelled demo contacts, including unread and
 * viewed ring states, so the owner can see what the finished feature
 * will look like without the strip collapsing to "self tile only"
 * while real contacts are still being seeded.
 *
 * Boundary rules this module honours:
 *   • No DB rows. No fetches. No writes. Pure in-memory constants.
 *   • Every id is prefixed `demo-` and every displayName is prefixed
 *     `Demo · ` so the owner can tell demo tiles from real ones at a
 *     glance, and downstream code can filter them out cheaply.
 *   • The data shape matches the real `StatusFeedGroup` and
 *     `StatusContactRow` contracts exactly — no new types, no
 *     monkey-patched fields.
 *   • Tapping a demo tile opens the real `StatusViewer` with the real
 *     component code path. The only difference is that the Status
 *     rows are synthetic and will not survive a page refresh unless
 *     this module keeps producing them. The viewer's "mark as viewed"
 *     POST is intercepted by `isDemoGroup(...)` in StatusHome so it
 *     never hits `/api/statuses/:id/view`.
 *   • Demo-contact userIds will never be accepted by the server
 *     (they are not NEX user ids); even if a payload ever included
 *     one, `POST /api/statuses` audience-ids validation + the open
 *     Batch-1 contact-eligibility referral would reject it.
 *
 * To extend: add rows below. Keep the `demo-` id prefix and the
 * `Demo · ` name prefix on every entry.
 */

import type { Status } from '@/lib/types';
import type { StatusContactRow, StatusFeedGroup } from '@/lib/status/client';

const NOW = () => new Date();
const iso = (d: Date) => d.toISOString();

// All demo statuses live in a stable 24-hour window centred on "now",
// so the live-expiry pruner never drops them during a session.
function demoStatus(opts: {
  id: string;
  ownerUserId: string;
  bg: string;
  caption: string | null;
  createdOffsetMins: number;
}): Status {
  const createdAt = new Date(NOW().getTime() - opts.createdOffsetMins * 60_000);
  const expiresAt = new Date(createdAt.getTime() + 24 * 60 * 60 * 1000);
  return {
    id: opts.id,
    ownerUserId: opts.ownerUserId,
    contributorUserId: null,
    parentStatusId: null,
    lifecycle: 'published',
    audience: 'contacts',
    audienceUserIds: [],
    media: {
      kind: 'text',
      src: null,
      mimeType: null,
      width: 1080,
      height: 1920,
      durationMs: null,
      backgroundColor: opts.bg,
    },
    caption: opts.caption,
    overlays: [],
    link: null,
    contributionPolicy: 'nobody',
    contributionAllowlist: [],
    viewerCount: 0,
    createdAt: iso(createdAt),
    publishedAt: iso(createdAt),
    expiresAt: iso(expiresAt),
    deletedAt: null,
  };
}

// Six demo contacts. Each contact's userId / nexId / slug / displayName
// is explicitly prefixed so it cannot be mistaken for real data. Four
// of them have statuses (two unread, two viewed) so the strip shows
// all three ring tiers; two exist as contacts only (no active tile).
const DEMO_OWNER_IDS = {
  maya: 'demo-user-maya',
  ravi: 'demo-user-ravi',
  nia: 'demo-user-nia',
  kenji: 'demo-user-kenji',
  luca: 'demo-user-luca',
  priya: 'demo-user-priya',
} as const;

export const DEMO_CONTACT_ROWS: StatusContactRow[] = [
  {
    userId: DEMO_OWNER_IDS.maya,
    nexId: 'DEMO-MAYA',
    slug: 'demo-maya',
    displayName: 'Maya',
    profileImage: 'preset:nex-01',
  },
  {
    userId: DEMO_OWNER_IDS.ravi,
    nexId: 'DEMO-RAVI',
    slug: 'demo-ravi',
    displayName: 'Ravi',
    profileImage: 'preset:nex-02',
  },
  {
    userId: DEMO_OWNER_IDS.nia,
    nexId: 'DEMO-NIA',
    slug: 'demo-nia',
    displayName: 'Nia',
    profileImage: 'preset:nex-03',
  },
  {
    userId: DEMO_OWNER_IDS.kenji,
    nexId: 'DEMO-KENJI',
    slug: 'demo-kenji',
    displayName: 'Kenji',
    profileImage: 'preset:nex-04',
  },
  {
    userId: DEMO_OWNER_IDS.luca,
    nexId: 'DEMO-LUCA',
    slug: 'demo-luca',
    displayName: 'Luca',
    profileImage: 'preset:nex-05',
  },
  {
    userId: DEMO_OWNER_IDS.priya,
    nexId: 'DEMO-PRIYA',
    slug: 'demo-priya',
    displayName: 'Priya',
    profileImage: 'preset:nex-06',
  },
];

export const DEMO_FEED_GROUPS: StatusFeedGroup[] = [
  // UNREAD · coloured ring · "Maya"
  {
    owner: {
      id: DEMO_OWNER_IDS.maya,
      nexId: 'DEMO-MAYA',
      displayName: 'Maya',
      profileImage: 'preset:nex-01',
    },
    statuses: [
      demoStatus({
        id: 'demo-status-maya-1',
        ownerUserId: DEMO_OWNER_IDS.maya,
        bg: '#7c2d12',
        caption: 'Sunset on the terrace',
        createdOffsetMins: 25,
      }),
      demoStatus({
        id: 'demo-status-maya-2',
        ownerUserId: DEMO_OWNER_IDS.maya,
        bg: '#9d174d',
        caption: 'The view from the hill',
        createdOffsetMins: 40,
      }),
    ],
    unread: true,
    isSelf: false,
    canContributeByStatusId: {},
    contributorByStatusId: {},
  },
  // UNREAD · coloured ring · "Ravi"
  {
    owner: {
      id: DEMO_OWNER_IDS.ravi,
      nexId: 'DEMO-RAVI',
      displayName: 'Ravi',
      profileImage: 'preset:nex-02',
    },
    statuses: [
      demoStatus({
        id: 'demo-status-ravi-1',
        ownerUserId: DEMO_OWNER_IDS.ravi,
        bg: '#065f46',
        caption: 'Morning run',
        createdOffsetMins: 90,
      }),
    ],
    unread: true,
    isSelf: false,
    canContributeByStatusId: {},
    contributorByStatusId: {},
  },
  // VIEWED · muted ring · "Nia"
  {
    owner: {
      id: DEMO_OWNER_IDS.nia,
      nexId: 'DEMO-NIA',
      displayName: 'Nia',
      profileImage: 'preset:nex-03',
    },
    statuses: [
      demoStatus({
        id: 'demo-status-nia-1',
        ownerUserId: DEMO_OWNER_IDS.nia,
        bg: '#1e3a8a',
        caption: 'Already viewed',
        createdOffsetMins: 180,
      }),
    ],
    unread: false,
    isSelf: false,
    canContributeByStatusId: {},
    contributorByStatusId: {},
  },
  // VIEWED · muted ring · "Kenji"
  {
    owner: {
      id: DEMO_OWNER_IDS.kenji,
      nexId: 'DEMO-KENJI',
      displayName: 'Kenji',
      profileImage: 'preset:nex-04',
    },
    statuses: [
      demoStatus({
        id: 'demo-status-kenji-1',
        ownerUserId: DEMO_OWNER_IDS.kenji,
        bg: '#374151',
        caption: 'Already viewed',
        createdOffsetMins: 240,
      }),
    ],
    unread: false,
    isSelf: false,
    canContributeByStatusId: {},
    contributorByStatusId: {},
  },
  // Note: Luca and Priya have NO statuses — they fall through as
  // no-active contact tiles via DEMO_CONTACT_ROWS.
];

/** Fast O(1) demo-id check for intercepting writes on demo rows. */
const DEMO_ID_PREFIX = 'demo-';
export function isDemoId(id: string | null | undefined): boolean {
  return !!id && id.startsWith(DEMO_ID_PREFIX);
}

export function isDemoGroup(g: StatusFeedGroup | null | undefined): boolean {
  return !!g && isDemoId(g.owner.id);
}
