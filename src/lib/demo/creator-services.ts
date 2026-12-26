/**
 * NEX Creator Services — DEMO catalogue.
 *
 * Mock service + package data used ONLY by the `/demo/creator-services`
 * demonstration route. Isolation guarantees (mirrors `src/lib/live/demo/registry.ts`):
 *
 *   - Every id in this file starts with `demo_`.
 *   - Nothing here is persisted to `data/store.json`.
 *   - Prices are illustrative examples, NOT real NEX offers.
 *   - No creator in this file is a real NEX user.
 *   - Nothing here books, charges, or guarantees anything.
 *
 * Reuses the established `Product` model from `@/lib/types` — each service
 * is a Product with `productKind: 'creator_service'` and up to 3
 * ProductVariants acting as packages (migration 0014's shape). That way
 * the Creator Services experience rides on top of the existing product
 * model instead of inventing a parallel catalogue.
 */
import type { Product, ProductVariant } from '@/lib/types';
import type { CreatorTier } from './creator-entitlements';

/**
 * Illustrative trust & performance data for the right-side popup panel
 * (owner directive 2026-12-26).
 *
 * NEX trust rules enforced by the UI that reads this shape:
 *   1. Every stat must come from NEX records — nothing invented at
 *      display time. Here the data is seeded as illustrative demo data
 *      and labelled as such.
 *   2. Percentages are shown with the number of projects behind them
 *      (so the UI must render "96% (124 of 129 projects)" rather than
 *      bare "96%").
 *   3. Verified reviews are separated from unverified feedback
 *      (`verifiedReviewCount` vs `reviewCount`).
 *   4. Unresolved disputes are tracked separately from resolved ones.
 *   5. When `isNewCreator` is true, the UI shows a "New creator —
 *      building track record" card instead of misleading percentages
 *      derived from one or two jobs.
 *   6. `lastUpdated` is displayed on every popup so customers can see
 *      the recency of the figures.
 */
export interface DemoCreatorTrust {
  /**
   * When true, the panel shows a "New creator — building track record"
   * card instead of percentages. Satisfies rule 5: new creators are
   * not penalised for having little history.
   */
  isNewCreator: boolean;
  /** ISO date — when these stats were last recomputed from NEX records. */
  lastUpdated: string;
  /** Total completed projects — denominator behind most percentages. */
  totalProjects: number;
  performance: {
    onTimeDeliveredCount: number;
    completedCount: number;
    disputeFreeCount: number;
  };
  reviews: {
    averageRating: number;
    reviewCount: number;
    verifiedReviewCount: number;
    /** 1★, 2★, 3★, 4★, 5★ counts in that order. */
    distribution: [number, number, number, number, number];
    /** A short, representative verified review quote (illustrative). */
    featuredQuote?: { text: string; author: string };
  };
  delivery: {
    onTimeCount: number;
    averageDeliveryDays: number;
    lateCount: number;
    /** Average time to first reply to an enquiry, in hours. */
    responseHours: number;
  };
  trust: {
    disputesRaised: number;
    disputesResolved: number;
    disputesUnresolved: number;
    cancellationsByCreator: number;
    cancellationsByCustomer: number;
  };
  projects: {
    totalCompleted: number;
    currentlyActive: number;
    repeatCustomers: number;
  };
  about: {
    /** Months on NEX. Displayed as "X months" or "Y years X months". */
    monthsOnNex: number;
    skills: string[];
    languages: string[];
    /** Empty array when none verified. */
    verifiedCredentials: string[];
    portfolioVerified: boolean;
  };
}

/** Demo creator identity — minimal shape the Creator Services UI reads. */
export interface DemoCreatorIdentity {
  id: string;
  displayName: string;
  handle: string;
  tagline: string;
  profileImage: string;
  intro: string;
  /**
   * Illustrative star rating shown on the creator footer card (e.g.
   * `4.9`). This is example data — it is NOT a verified aggregate and
   * the creator footer displays an illustrative caveat accordingly.
   */
  rating: number;
  /**
   * Illustrative titles of other gigs this creator offers, rendered
   * under "MORE FROM THIS CREATOR" when the footer card is expanded.
   * This is example data — real creator feed content comes from NEX
   * once creators are live. Footer card displays an illustrative
   * caveat.
   */
  otherGigs: string[];
  /**
   * Country label shown next to the map pin in the video header
   * overlay (owner directive 2026-12-26). Short form — e.g.
   * "London, UK". Illustrative; in production this is a verified
   * creator-provided field.
   */
  country: string;
  /**
   * Online status — when true, the square profile picture in the
   * header overlay gets a green `rim-pulse` heartbeat rim. When
   * false, no rim. Illustrative; in production this is a derived
   * signal.
   */
  online: boolean;
  /**
   * Illustrative trust & performance data for the right-side popup
   * panel. Marked clearly as demo data in every view that reads it.
   */
  trust: DemoCreatorTrust;
  /**
   * Subscription tier. Owner-approved commercial direction 2026-12-26:
   *   - Tier is the SOLE driver of paid-feature entitlements (see
   *     `creator-entitlements.ts`).
   *   - Tier is NOT read by `isCreatorVerified` — verification is
   *     earned from trust evidence, never purchased.
   *   - Default is `'free'` for all demo creators today. Billing and
   *     real tier assignment remain REMAINING/BLOCKED.
   */
  tier: CreatorTier;
}

/** A package == a ProductVariant with the 0014 extension fields filled. */
export interface DemoServicePackage extends ProductVariant {
  /** Short description of what's in this package. Required for services. */
  description: string;
  /** Turnaround copy ("5 days", "2 weeks"). Required for services. */
  turnaround: string;
  /** What's included — bullet points. Shown under the package body. */
  includes: string[];
  /** Price in minor units; services use this instead of parent priceMinor. */
  priceMinor: number;
}

/** Service == Product with `productKind: 'creator_service'` + packages. */
export interface DemoCreatorService {
  product: Product & { productKind: 'creator_service' };
  packages: DemoServicePackage[];
  creator: DemoCreatorIdentity;
  /** Feed asset — the hero video shown above the service container. */
  feedPost: {
    id: string;
    videoSrc: string;
    posterSrc: string;
    caption: string;
    backgroundColor: string;
    likeCount: number;
    commentCount: number;
    viewCount: number;
  };
  /** Explicit demo flag — surfaced in the UI so there's no confusion. */
  __demo: true;
}

// Locally hosted demo videos under /public/demo/videos/. Satisfies the
// media-src 'self' CSP directive and the owner-sealed "demo data must
// be isolated + unmistakable" rule (no third-party demo dependencies).
// The previous gtv-videos-bucket URLs 403 as of 2026-12-25.
const VIDEO_BBB = '/demo/videos/bbb-720-2mb.mp4';
const VIDEO_ELEPHANTS = '/demo/videos/bbb-720-5mb.mp4';
const VIDEO_SINTEL = '/demo/videos/bbb-360-2mb.mp4';

const NOW = '2026-12-25T10:00:00.000Z';

function buildService(args: {
  creator: DemoCreatorIdentity;
  serviceId: string;
  serviceTitle: string;
  serviceDescription: string;
  serviceImage: string;
  packages: DemoServicePackage[];
  feedPost: DemoCreatorService['feedPost'];
}): DemoCreatorService {
  const product: Product & { productKind: 'creator_service' } = {
    id: args.serviceId,
    shopUserId: args.creator.id,
    name: args.serviceTitle,
    description: args.serviceDescription,
    priceMinor: args.packages[0]?.priceMinor ?? 0, // "from" price
    currency: 'GBP',
    images: [args.serviceImage],
    published: true,
    status: 'published',
    productKind: 'creator_service',
    variants: args.packages,
    createdAt: NOW,
    updatedAt: NOW,
  };
  return {
    product,
    packages: args.packages,
    creator: args.creator,
    feedPost: args.feedPost,
    __demo: true,
  };
}

// ─── Creator 0: Jamie — hero example (added 2026-12-26) ────────────────
//
// Owner directive 2026-12-26: add and seed one mock creator feed post
// fully listed like a real creator post. Placed first so it is the hero
// of `/creator`. Every field the shape allows is populated: full creator
// identity, polished caption with hashtags, realistic four-figure
// counters, three packages across small/mid/large prices with
// descriptions + turnaround + includes bullets.

const CREATOR_JAMIE: DemoCreatorIdentity = {
  id: 'demo_jamie',
  displayName: 'Jamie Okafor',
  handle: '@jamieo.styled',
  tagline: 'London stylist · short-form styling reels',
  profileImage: '/avatar-presets/av5.webp',
  tier: 'free',
  intro:
    "I'm a London-based stylist working with independent menswear brands and musicians. I turn a single garment into three looks you can actually post — fit, story, and payoff shot included. Full creative direction, not just a flat lay.",
  rating: 4.9,
  otherGigs: ['Styling session', 'Editorial work', 'Lookbook direction'],
  country: 'London, UK',
  online: true,
  trust: {
    isNewCreator: false,
    lastUpdated: '2026-12-25',
    totalProjects: 129,
    performance: {
      onTimeDeliveredCount: 124,
      completedCount: 127,
      disputeFreeCount: 125,
    },
    reviews: {
      averageRating: 4.9,
      reviewCount: 118,
      verifiedReviewCount: 112,
      distribution: [1, 0, 2, 11, 104],
      featuredQuote: {
        text: 'Jamie turned our single sample garment into three looks that all felt on-brand. Shot list arrived before the shoot; edit came in a day early.',
        author: 'Verified · Menswear brand, London',
      },
    },
    delivery: {
      onTimeCount: 124,
      averageDeliveryDays: 6,
      lateCount: 5,
      responseHours: 2,
    },
    trust: {
      disputesRaised: 4,
      disputesResolved: 4,
      disputesUnresolved: 0,
      cancellationsByCreator: 1,
      cancellationsByCustomer: 3,
    },
    projects: {
      totalCompleted: 129,
      currentlyActive: 3,
      repeatCustomers: 38,
    },
    about: {
      monthsOnNex: 22,
      skills: ['Styling', 'Creative direction', 'On-set edit review'],
      languages: ['English', 'French'],
      verifiedCredentials: ['ID verified', 'Portfolio verified'],
      portfolioVerified: true,
    },
  },
};

const SERVICE_JAMIE = buildService({
  creator: CREATOR_JAMIE,
  serviceId: 'demo_service_jamie_styling',
  serviceTitle: 'Short-form styling reels',
  serviceDescription:
    "One garment, three looks, one ready-to-post vertical reel. I handle styling, direction, shot list and on-set edit review. Perfect for independent menswear brands and musicians who want styled content that doesn't look like a flat lay.",
  serviceImage: '/landing-shop/shirt-designer.webp',
  packages: [
    {
      id: 'demo_pkg_jamie_1',
      label: 'Single Look',
      attributes: [],
      axis: 'package',
      value: 'single',
      priceMinor: 14500,
      description: 'One styled look, one vertical reel, one turnaround.',
      turnaround: '4 business days',
      includes: [
        'One styled look (bring the garment)',
        'Shot list + mood board before the shoot',
        '45–60s vertical reel delivered',
        '1 revision round on the edit',
      ],
    },
    {
      id: 'demo_pkg_jamie_2',
      label: 'Three-Look Reel',
      attributes: [],
      axis: 'package',
      value: 'triple',
      priceMinor: 28500,
      description: 'One garment, three looks, one cohesive reel.',
      turnaround: '7 business days',
      includes: [
        'Three styled looks around one garment',
        'Full creative direction on set',
        '60–90s vertical reel + 3 still frames',
        '2 revision rounds',
        'Captions + two music options',
      ],
    },
    {
      id: 'demo_pkg_jamie_3',
      label: 'Campaign Day',
      attributes: [],
      axis: 'package',
      value: 'campaign',
      priceMinor: 65000,
      description: 'Full day on set, full campaign deliverables.',
      turnaround: '14 business days',
      includes: [
        'Full day on set (up to 8 hours)',
        'Five styled looks for a small capsule',
        'One hero reel + three cutdowns',
        'Twelve edited stills with commercial licence',
        'Unlimited revision passes on selects',
        'Priority delivery',
      ],
    },
  ],
  feedPost: {
    id: 'demo_feedpost_jamie_hero',
    videoSrc: VIDEO_BBB,
    posterSrc: '/landing-shop/shirt-designer.webp',
    caption:
      'Three ways to style a single oversized shirt — menswear fits, tailored layering, and the evening restyle. Full breakdown pinned below. #londonstyle #menswear #styling',
    backgroundColor: '#181410',
    likeCount: 4812,
    commentCount: 164,
    viewCount: 38297,
  },
});

// ─── Creator 1: Alex — maker / video edits ─────────────────────────────

const CREATOR_ALEX: DemoCreatorIdentity = {
  id: 'demo_alex',
  displayName: 'Alex Whitford',
  handle: '@alex.makes',
  tagline: 'Workshop builds · short-form video',
  profileImage: '/avatar-presets/av2.webp',
  tier: 'free',
  intro:
    "I turn workshop footage into clean, punchy edits for makers and small studios. If you've got hours of raw clips sitting on a drive, I can make a reel out of them.",
  rating: 4.8,
  otherGigs: ['Reel edit', 'Motion graphics', 'YouTube cutdown'],
  country: 'Bristol, UK',
  online: true,
  trust: {
    isNewCreator: false,
    lastUpdated: '2026-12-25',
    totalProjects: 86,
    performance: {
      onTimeDeliveredCount: 80,
      completedCount: 84,
      disputeFreeCount: 82,
    },
    reviews: {
      averageRating: 4.8,
      reviewCount: 74,
      verifiedReviewCount: 70,
      distribution: [1, 1, 3, 12, 57],
      featuredQuote: {
        text: 'Turned around a 3-minute cut in 4 days. Captions were already set the way I wanted them.',
        author: 'Verified · Independent maker',
      },
    },
    delivery: {
      onTimeCount: 80,
      averageDeliveryDays: 5,
      lateCount: 6,
      responseHours: 3,
    },
    trust: {
      disputesRaised: 4,
      disputesResolved: 3,
      disputesUnresolved: 1,
      cancellationsByCreator: 2,
      cancellationsByCustomer: 2,
    },
    projects: {
      totalCompleted: 86,
      currentlyActive: 2,
      repeatCustomers: 21,
    },
    about: {
      monthsOnNex: 15,
      skills: ['Video editing', 'Motion graphics', 'Colour grading'],
      languages: ['English'],
      verifiedCredentials: ['ID verified'],
      portfolioVerified: true,
    },
  },
};

const SERVICE_ALEX = buildService({
  creator: CREATOR_ALEX,
  serviceId: 'demo_service_alex_edit',
  serviceTitle: 'Short-form video editing',
  serviceDescription:
    'Send me your raw workshop footage and I will deliver a finished vertical reel ready for Live, Instagram or TikTok. Colour-corrected, captioned, music-licensed.',
  serviceImage: '/landing-shop/jean-patches.webp',
  packages: [
    {
      id: 'demo_pkg_alex_1',
      label: 'Starter Reel',
      attributes: [],
      axis: 'package',
      value: 'starter',
      priceMinor: 9500,
      description: 'Up to 60 seconds. One round of revisions.',
      turnaround: '3 business days',
      includes: [
        '60s vertical edit (9:16)',
        'Automatic captions + manual polish',
        'One music track from royalty-free library',
        '1 revision round',
      ],
    },
    {
      id: 'demo_pkg_alex_2',
      label: 'Signature Reel',
      attributes: [],
      axis: 'package',
      value: 'signature',
      priceMinor: 19500,
      description: 'Up to 3 minutes with light motion graphics.',
      turnaround: '5 business days',
      includes: [
        '3 min vertical edit (9:16)',
        'Lower-thirds + simple motion graphics',
        'Captions + two music options',
        '2 revision rounds',
        'Thumbnail still provided',
      ],
    },
    {
      id: 'demo_pkg_alex_3',
      label: 'Premium Story',
      attributes: [],
      axis: 'package',
      value: 'premium',
      priceMinor: 39500,
      description: 'Up to 5 minutes, documentary pacing, licensed track.',
      turnaround: '10 business days',
      includes: [
        '5 min documentary edit',
        'Advanced colour grade',
        'Licensed music track included',
        '3 revision rounds',
        'Short + long cut deliverables',
      ],
    },
  ],
  feedPost: {
    id: 'demo_feedpost_alex_workshop',
    videoSrc: VIDEO_ELEPHANTS,
    posterSrc: '/landing-shop/jean-patches.webp',
    caption:
      "Workshop build log #7 — a quick look at how I edit these down. If you've got footage sitting around, I can turn it into something you'll actually post.",
    backgroundColor: '#1a1a1a',
    likeCount: 2103,
    commentCount: 72,
    viewCount: 15402,
  },
});

// ─── Creator 2: Sarah — travel / lifestyle shoots ───────────────────────

const CREATOR_SARAH: DemoCreatorIdentity = {
  id: 'demo_sarah',
  displayName: 'Sarah Blake',
  handle: '@sarahblake',
  tagline: 'Travel + lifestyle photography',
  profileImage: '/avatar-presets/av1.webp',
  tier: 'free',
  intro:
    'I shoot on-location for small hotels, guesthouses and travel brands. The video is from last week in the mountains — the kind of unhurried footage I get for clients.',
  rating: 4.9,
  otherGigs: ['Hotel photography', 'Travel lifestyle', 'Brand trip coverage'],
  country: 'Edinburgh, UK',
  online: false,
  trust: {
    isNewCreator: false,
    lastUpdated: '2026-12-24',
    totalProjects: 54,
    performance: {
      onTimeDeliveredCount: 52,
      completedCount: 53,
      disputeFreeCount: 53,
    },
    reviews: {
      averageRating: 4.9,
      reviewCount: 48,
      verifiedReviewCount: 48,
      distribution: [0, 0, 1, 6, 41],
      featuredQuote: {
        text: 'Sarah arrived on-site prepared, directed the pace of the whole day, and delivered a set we have been using across our site ever since.',
        author: 'Verified · Guesthouse owner',
      },
    },
    delivery: {
      onTimeCount: 52,
      averageDeliveryDays: 9,
      lateCount: 2,
      responseHours: 5,
    },
    trust: {
      disputesRaised: 1,
      disputesResolved: 1,
      disputesUnresolved: 0,
      cancellationsByCreator: 0,
      cancellationsByCustomer: 1,
    },
    projects: {
      totalCompleted: 54,
      currentlyActive: 1,
      repeatCustomers: 19,
    },
    about: {
      monthsOnNex: 30,
      skills: ['Photography', 'Travel/lifestyle direction', 'Location scouting'],
      languages: ['English', 'Spanish'],
      verifiedCredentials: ['ID verified', 'Portfolio verified', 'Insurance verified'],
      portfolioVerified: true,
    },
  },
};

const SERVICE_SARAH = buildService({
  creator: CREATOR_SARAH,
  serviceId: 'demo_service_sarah_shoot',
  serviceTitle: 'On-location destination shoot',
  serviceDescription:
    "A full location shoot for your property, brand or trip. I bring my own gear, direct the pace, and deliver a usable set of images. Video add-on available on the longer packages.",
  serviceImage: '/nex-wallpaper.webp',
  packages: [
    {
      id: 'demo_pkg_sarah_1',
      label: 'Half-day',
      attributes: [],
      axis: 'duration',
      value: 'half_day',
      priceMinor: 18000,
      description: '4 hours at one location.',
      turnaround: 'Delivered in 7 days',
      includes: [
        '4 hours on location (single site)',
        '30+ edited images delivered',
        'Commercial usage licence for your own channels',
        '1 revision pass on selects',
      ],
    },
    {
      id: 'demo_pkg_sarah_2',
      label: 'Full-day',
      attributes: [],
      axis: 'duration',
      value: 'full_day',
      priceMinor: 32000,
      description: '8 hours, up to two locations.',
      turnaround: 'Delivered in 10 days',
      includes: [
        '8 hours on location (up to 2 sites)',
        '60+ edited images delivered',
        'Short vertical video clip included',
        '2 revision passes',
        'Extended usage licence',
      ],
    },
    {
      id: 'demo_pkg_sarah_3',
      label: 'Destination week',
      attributes: [],
      axis: 'duration',
      value: 'week',
      priceMinor: 120000,
      description: '5 days on location, image + video deliverables.',
      turnaround: 'Delivered in 21 days',
      includes: [
        '5 days on location',
        '150+ edited images',
        '2 short-form vertical videos',
        '1 long-form video (3–5 min)',
        'Unlimited revision passes on selects',
        'Full commercial licence',
      ],
    },
  ],
  feedPost: {
    id: 'demo_feedpost_sarah_morning',
    videoSrc: VIDEO_BBB,
    posterSrc: '/nex-wallpaper-phone.webp',
    caption:
      'Morning in the mountains. Unhurried, warm light, no rush. This is the pace I shoot at when I get to go on-location.',
    backgroundColor: '#0f2a2e',
    likeCount: 1247,
    commentCount: 38,
    viewCount: 9821,
  },
});

// ─── Creator 3: Maya — product photography ──────────────────────────────

const CREATOR_MAYA: DemoCreatorIdentity = {
  id: 'demo_maya',
  displayName: 'Maya Chen',
  handle: '@maya.studio',
  tagline: 'Product photography · still life',
  profileImage: '/avatar-presets/av3.webp',
  tier: 'free',
  intro:
    "I run a small studio for product shots. If you're a shop owner on NEX and you want clean, consistent product images, this is what I offer.",
  rating: 4.7,
  otherGigs: ['Product set', 'Lifestyle still', 'Shop catalogue'],
  country: 'Manchester, UK',
  online: true,
  // Maya is the "New creator — building track record" case. Panels
  // show the new-creator card instead of percentages (NEX trust rule 5:
  // never derive misleading percentages from one or two jobs).
  trust: {
    isNewCreator: true,
    lastUpdated: '2026-12-26',
    totalProjects: 2,
    performance: {
      onTimeDeliveredCount: 2,
      completedCount: 2,
      disputeFreeCount: 2,
    },
    reviews: {
      averageRating: 5.0,
      reviewCount: 2,
      verifiedReviewCount: 2,
      distribution: [0, 0, 0, 0, 2],
    },
    delivery: {
      onTimeCount: 2,
      averageDeliveryDays: 4,
      lateCount: 0,
      responseHours: 1,
    },
    trust: {
      disputesRaised: 0,
      disputesResolved: 0,
      disputesUnresolved: 0,
      cancellationsByCreator: 0,
      cancellationsByCustomer: 0,
    },
    projects: {
      totalCompleted: 2,
      currentlyActive: 1,
      repeatCustomers: 0,
    },
    about: {
      monthsOnNex: 1,
      skills: ['Product photography', 'Still life', 'Studio lighting'],
      languages: ['English', 'Mandarin'],
      verifiedCredentials: ['ID verified'],
      portfolioVerified: false,
    },
  },
};

const SERVICE_MAYA = buildService({
  creator: CREATOR_MAYA,
  serviceId: 'demo_service_maya_product',
  serviceTitle: 'Studio product photography',
  serviceDescription:
    'Clean, consistent product images for your Shop listings. Send me the items and I photograph them against a plain background with controlled light. Lifestyle add-ons available.',
  serviceImage: '/landing-shop/gap-trainers.webp',
  packages: [
    {
      id: 'demo_pkg_maya_1',
      label: 'Starter Set',
      attributes: [],
      axis: 'pack_size',
      value: 'starter',
      priceMinor: 12000,
      description: '10 edited images on plain background.',
      turnaround: '4 business days',
      includes: [
        '10 edited product images',
        'Clean white or plain background',
        'Front + two angles per item',
        '1 revision pass',
      ],
    },
    {
      id: 'demo_pkg_maya_2',
      label: 'Brand Set',
      attributes: [],
      axis: 'pack_size',
      value: 'brand',
      priceMinor: 28500,
      description: '25 edited images + 3 lifestyle shots.',
      turnaround: '7 business days',
      includes: [
        '25 edited product images',
        '3 lifestyle / in-use shots',
        'Multiple angles per item',
        '2 revision passes',
        'NEX Shop sizing + export preset',
      ],
    },
    {
      id: 'demo_pkg_maya_3',
      label: 'Catalogue',
      attributes: [],
      axis: 'pack_size',
      value: 'catalogue',
      priceMinor: 65000,
      description: '60 edited images + full usage licence.',
      turnaround: '14 business days',
      includes: [
        '60 edited product images',
        '8 lifestyle shots across 2 scenes',
        'All angles + detail shots',
        'Unlimited revision passes on selects',
        'Full commercial + print licence',
      ],
    },
  ],
  feedPost: {
    id: 'demo_feedpost_maya_sneakers',
    videoSrc: VIDEO_SINTEL,
    posterSrc: '/landing-shop/gap-trainers.webp',
    caption:
      "Sneaker still life, window light, no flash. Behind-the-scenes from today's shoot.",
    backgroundColor: '#8a7a6a',
    likeCount: 318,
    commentCount: 9,
    viewCount: 1420,
  },
});

// ─── Public API ─────────────────────────────────────────────────────────

export const DEMO_CREATOR_SERVICES: DemoCreatorService[] = [
  SERVICE_JAMIE,
  SERVICE_ALEX,
  SERVICE_SARAH,
  SERVICE_MAYA,
];

export function getDemoServiceById(id: string): DemoCreatorService | null {
  return DEMO_CREATOR_SERVICES.find((s) => s.product.id === id) ?? null;
}

export function getDemoPackageById(
  serviceId: string,
  packageId: string,
): { service: DemoCreatorService; pkg: DemoServicePackage } | null {
  const service = getDemoServiceById(serviceId);
  if (!service) return null;
  const pkg = service.packages.find((p) => p.id === packageId);
  if (!pkg) return null;
  return { service, pkg };
}

/** Format a minor-unit price as "GBP 95.00". Mirrors ListingCard. */
export function formatDemoPrice(minor: number, currency: string = 'GBP'): string {
  const whole = Math.floor(minor / 100);
  const frac = String(minor % 100).padStart(2, '0');
  return `${currency} ${whole}.${frac}`;
}

/** "from GBP 95" — used in the compact strip. */
export function formatDemoPriceFrom(minor: number, currency: string = 'GBP'): string {
  const whole = Math.floor(minor / 100);
  return `from ${currency} ${whole}`;
}
