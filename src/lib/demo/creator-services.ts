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

/** Demo creator identity — minimal shape the Creator Services UI reads. */
export interface DemoCreatorIdentity {
  id: string;
  displayName: string;
  handle: string;
  tagline: string;
  profileImage: string;
  intro: string;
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

// ─── Creator 1: Alex — maker / video edits ─────────────────────────────

const CREATOR_ALEX: DemoCreatorIdentity = {
  id: 'demo_alex',
  displayName: 'Alex Whitford',
  handle: '@alex.makes',
  tagline: 'Workshop builds · short-form video',
  profileImage: '/avatar-presets/av2.webp',
  intro:
    "I turn workshop footage into clean, punchy edits for makers and small studios. If you've got hours of raw clips sitting on a drive, I can make a reel out of them.",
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
  intro:
    'I shoot on-location for small hotels, guesthouses and travel brands. The video is from last week in the mountains — the kind of unhurried footage I get for clients.',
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
  intro:
    "I run a small studio for product shots. If you're a shop owner on NEX and you want clean, consistent product images, this is what I offer.",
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
