/**
 * HQ Managed Accounts — seed catalogue (owner-sealed 2026-12-28).
 *
 * 20 operational accounts for HQ to demonstrate the product surface with
 * populated inner tabs. Each entry is a PLAUSIBLE HUMAN IDENTITY ONLY:
 *
 *   - Display name + tagline + occupation + about + location + socials
 *   - Country + currency + preset profileImage
 *
 * Deliberately EXCLUDED to honour the no-fabrication rule (owner-sealed
 * 2026-12-28 Hard Stop):
 *
 *   - Follower counts, like counts, view counts, review counts, rating
 *   - Transactional history (orders, tips, Stripe-related rows)
 *   - "Online now" or recent-activity indicators beyond the lastSeenAt
 *     timestamp which is set from the process clock at seed time
 *
 * Alex (NX-100001) and Clare (NX-100003) are preserved — they get the
 * `managedByHq=true, accountOwner='hq', hqManagedAt=<now>` stamp without
 * changing any of their existing fields.
 *
 * The 18 additional accounts use the `NX-###### ` space starting at
 * NX-200001 to leave the NX-10xxxx band untouched for owner/manual seed.
 */
import type { NexUser } from '../../types';

export interface HqSeedProfile {
  /** Slug used in the public URL (/<slug>) and seed lookup. */
  slug: string;
  /** Stable NEX ID — NX-200xxx band is reserved for HQ seed. */
  nexId: string;
  displayName: string;
  country: 'GB' | 'ID' | 'US' | 'AU';
  currencyPref: NexUser['currencyPref'];
  profileImagePreset: string;
  tagline: string;
  occupation: string;
  about: string;
  city: string;
  region: string;
  coords: { lat: number; lng: number };
  socials: {
    instagram?: string;
    tiktok?: string;
    x?: string;
    facebook?: string;
    youtube?: string;
  };
}

export const HQ_SEED_PROFILES: readonly HqSeedProfile[] = [
  {
    slug: 'mira-maker',
    nexId: 'NX-200001',
    displayName: 'Mira Hollins',
    country: 'GB',
    currencyPref: 'GBP',
    profileImagePreset: 'preset:nex-02',
    tagline: 'Leather maker · small-batch wallets and belts',
    occupation: 'Hollins Leather Studio',
    about:
      'Vegetable-tanned leather goods, hand-stitched in a workshop in Sheffield. Commissions open — typical lead time two to three weeks depending on hide availability.',
    city: 'Sheffield',
    region: 'England',
    coords: { lat: 53.3811, lng: -1.4701 },
    socials: {
      instagram: 'https://instagram.com/hollins.leather',
      tiktok: 'https://tiktok.com/@hollins.leather',
    },
  },
  {
    slug: 'mornings-cafe',
    nexId: 'NX-200002',
    displayName: 'Mornings Café',
    country: 'GB',
    currencyPref: 'GBP',
    profileImagePreset: 'preset:nex-03',
    tagline: 'Independent café · third-wave coffee',
    occupation: 'Mornings Café, Deansgate',
    about:
      'Independent neighbourhood café in Manchester. Specialty coffee roasted locally, pastries baked each morning, soup and toasties at lunch. Table seating; dog friendly.',
    city: 'Manchester',
    region: 'England',
    coords: { lat: 53.4808, lng: -2.2426 },
    socials: {
      instagram: 'https://instagram.com/mornings.cafe.mcr',
      facebook: 'https://facebook.com/mornings.cafe.mcr',
    },
  },
  {
    slug: 'pedal-shop',
    nexId: 'NX-200003',
    displayName: 'Pedal Bike Workshop',
    country: 'GB',
    currencyPref: 'GBP',
    profileImagePreset: 'preset:nex-04',
    tagline: 'Independent bike shop · service and spares',
    occupation: 'Pedal Bike Workshop',
    about:
      'Repair-first independent bike shop in Leeds. Service bookings, parts fitted while you wait where we can, and a small stock of used frames. Message for a quote before dropping in.',
    city: 'Leeds',
    region: 'England',
    coords: { lat: 53.8008, lng: -1.5491 },
    socials: {
      instagram: 'https://instagram.com/pedal.workshop.leeds',
    },
  },
  {
    slug: 'margin-books',
    nexId: 'NX-200004',
    displayName: 'Margin Books',
    country: 'GB',
    currencyPref: 'GBP',
    profileImagePreset: 'preset:nex-05',
    tagline: 'Independent bookshop · new and secondhand',
    occupation: 'Margin Books, Totnes',
    about:
      'Independent bookshop on the high street in Totnes. Carefully chosen fiction, non-fiction, children\u2019s, and a rotating secondhand shelf. Special orders are welcome — message with the title and we\u2019ll send a quote.',
    city: 'Totnes',
    region: 'England',
    coords: { lat: 50.4320, lng: -3.6867 },
    socials: {
      instagram: 'https://instagram.com/margin.books.totnes',
    },
  },
  {
    slug: 'wildstem-florist',
    nexId: 'NX-200005',
    displayName: 'Wildstem Florist',
    country: 'GB',
    currencyPref: 'GBP',
    profileImagePreset: 'preset:nex-01',
    tagline: 'Seasonal florist · British-grown flowers',
    occupation: 'Wildstem Florist, Edinburgh',
    about:
      'Small seasonal florist in Edinburgh working almost entirely with British-grown flowers. Bouquets, wedding work, and weekly subscriptions. Message to discuss dates and budgets.',
    city: 'Edinburgh',
    region: 'Scotland',
    coords: { lat: 55.9533, lng: -3.1883 },
    socials: {
      instagram: 'https://instagram.com/wildstem.flowers',
      tiktok: 'https://tiktok.com/@wildstem.flowers',
    },
  },
  {
    slug: 'aina-photo',
    nexId: 'NX-200006',
    displayName: 'Aina Pratama',
    country: 'ID',
    currencyPref: 'IDR',
    profileImagePreset: 'preset:nex-02',
    tagline: 'Documentary photographer · Bali and beyond',
    occupation: 'Freelance photographer',
    about:
      'Documentary and portrait photographer based in Ubud. Weddings, family sessions, and small editorial commissions. Travel across Indonesia considered — message with dates and location.',
    city: 'Ubud',
    region: 'Bali',
    coords: { lat: -8.5069, lng: 115.2625 },
    socials: {
      instagram: 'https://instagram.com/ainapratama.photo',
    },
  },
  {
    slug: 'suara-podcast',
    nexId: 'NX-200007',
    displayName: 'Suara Kota Podcast',
    country: 'ID',
    currencyPref: 'IDR',
    profileImagePreset: 'preset:nex-03',
    tagline: 'Podcast · city life, Jakarta',
    occupation: 'Suara Kota',
    about:
      'A weekly conversation podcast about life in Jakarta — neighbourhoods, food, transit, and the people who keep the city running. New episodes on Sunday evenings.',
    city: 'Jakarta',
    region: 'DKI Jakarta',
    coords: { lat: -6.2088, lng: 106.8456 },
    socials: {
      instagram: 'https://instagram.com/suarakota.pod',
      youtube: 'https://youtube.com/@suarakota',
    },
  },
  {
    slug: 'chef-rafa',
    nexId: 'NX-200008',
    displayName: 'Rafa Mendes',
    country: 'US',
    currencyPref: 'USD',
    profileImagePreset: 'preset:nex-04',
    tagline: 'Private chef · small dinners',
    occupation: 'Private chef, Brooklyn',
    about:
      'Private chef based in Brooklyn. Small dinners at your place for groups of 4 to 10, menus built around the market that week. Message to discuss dates and dietary notes.',
    city: 'Brooklyn',
    region: 'New York',
    coords: { lat: 40.6782, lng: -73.9442 },
    socials: {
      instagram: 'https://instagram.com/chef.rafa.nyc',
    },
  },
  {
    slug: 'dj-selene',
    nexId: 'NX-200009',
    displayName: 'Selene Ortiz',
    country: 'US',
    currencyPref: 'USD',
    profileImagePreset: 'preset:nex-05',
    tagline: 'DJ · weddings, parties, residencies',
    occupation: 'DJ, Los Angeles',
    about:
      'Los Angeles DJ working weddings, private parties, and a weekly bar residency. Open-format sets, happy to work from a request list or build one with you. Message for availability.',
    city: 'Los Angeles',
    region: 'California',
    coords: { lat: 34.0522, lng: -118.2437 },
    socials: {
      instagram: 'https://instagram.com/selene.ortiz.dj',
      tiktok: 'https://tiktok.com/@selene.ortiz.dj',
    },
  },
  {
    slug: 'june-illustrator',
    nexId: 'NX-200010',
    displayName: 'June Takeda',
    country: 'AU',
    currencyPref: 'EUR',
    profileImagePreset: 'preset:nex-01',
    tagline: 'Illustrator · editorial and picture books',
    occupation: 'Freelance illustrator',
    about:
      'Illustrator based in Melbourne working in editorial, picture books, and small-run prints. Commissions open; message with brief, format, and deadline for a quote.',
    city: 'Melbourne',
    region: 'Victoria',
    coords: { lat: -37.8136, lng: 144.9631 },
    socials: {
      instagram: 'https://instagram.com/june.takeda.art',
    },
  },
  {
    slug: 'owen-writer',
    nexId: 'NX-200011',
    displayName: 'Owen Caldwell',
    country: 'GB',
    currencyPref: 'GBP',
    profileImagePreset: 'preset:nex-02',
    tagline: 'Copywriter · plain-English, long-form',
    occupation: 'Freelance writer',
    about:
      'Freelance writer based in Cardiff. Plain-English long-form for websites, reports, and founder pieces. Happy to work from an outline or build one with you.',
    city: 'Cardiff',
    region: 'Wales',
    coords: { lat: 51.4816, lng: -3.1791 },
    socials: {
      x: 'https://x.com/owencaldwell.writes',
    },
  },
  {
    slug: 'kaur-accounts',
    nexId: 'NX-200012',
    displayName: 'Harleen Kaur',
    country: 'GB',
    currencyPref: 'GBP',
    profileImagePreset: 'preset:nex-03',
    tagline: 'Chartered accountant · small businesses',
    occupation: 'Kaur Accountancy',
    about:
      'Chartered accountant working with small businesses and sole traders in the Midlands. Year-end, VAT, self-assessment, and advisory work. Initial chat is free — message to arrange a call.',
    city: 'Birmingham',
    region: 'England',
    coords: { lat: 52.4862, lng: -1.8904 },
    socials: {
      facebook: 'https://facebook.com/kaur.accountancy',
    },
  },
  {
    slug: 'tomek-electric',
    nexId: 'NX-200013',
    displayName: 'Tomek Wójcik',
    country: 'GB',
    currencyPref: 'GBP',
    profileImagePreset: 'preset:nex-04',
    tagline: 'Electrician · domestic and small commercial',
    occupation: 'Wójcik Electrical',
    about:
      'Domestic and small-commercial electrician covering Bristol and the surrounding area. Fuse board upgrades, EV charger installs, and fault finding. Fully qualified and insured.',
    city: 'Bristol',
    region: 'England',
    coords: { lat: 51.4545, lng: -2.5879 },
    socials: {
      facebook: 'https://facebook.com/wojcik.electrical',
    },
  },
  {
    slug: 'anja-translator',
    nexId: 'NX-200014',
    displayName: 'Anja Lindqvist',
    country: 'GB',
    currencyPref: 'GBP',
    profileImagePreset: 'preset:nex-05',
    tagline: 'Translator · Swedish ↔ English',
    occupation: 'Freelance translator',
    about:
      'Freelance translator working Swedish to English and English to Swedish. Commercial, marketing, and literary. Based in London; comfortable with tight deadlines when the source is clean.',
    city: 'London',
    region: 'England',
    coords: { lat: 51.5074, lng: -0.1278 },
    socials: {
      x: 'https://x.com/anja.translates',
    },
  },
  {
    slug: 'maths-with-leo',
    nexId: 'NX-200015',
    displayName: 'Leonie Park',
    country: 'AU',
    currencyPref: 'EUR',
    profileImagePreset: 'preset:nex-01',
    tagline: 'Maths tutor · GCSE and A-Level',
    occupation: 'Private tutor',
    about:
      'Maths tutor based in Sydney, working with students at GCSE and A-Level equivalent (NSW HSC). One-to-one online or in person around the Eastern Suburbs. Message to arrange a free first session.',
    city: 'Sydney',
    region: 'New South Wales',
    coords: { lat: -33.8688, lng: 151.2093 },
    socials: {
      instagram: 'https://instagram.com/maths.with.leo',
    },
  },
  {
    slug: 'physio-brennan',
    nexId: 'NX-200016',
    displayName: 'Brennan Doyle',
    country: 'AU',
    currencyPref: 'EUR',
    profileImagePreset: 'preset:nex-02',
    tagline: 'Physiotherapist · sport and rehab',
    occupation: 'Doyle Physiotherapy',
    about:
      'Private-practice physiotherapist in Brisbane with a sport and rehab focus. Direct booking, 45-minute sessions. Message with a brief description of what\u2019s troubling you and we\u2019ll find a slot.',
    city: 'Brisbane',
    region: 'Queensland',
    coords: { lat: -27.4698, lng: 153.0251 },
    socials: {
      facebook: 'https://facebook.com/doyle.physio',
    },
  },
  {
    // Owner-authorised 2026-12-29: in-place catalogue change. This slot
    // (NX-200017, previously "Studio Sabai") is reassigned to the shop
    // display identity "X RATED BOSS" based in Yogyakarta. The NEX ID is
    // preserved to keep the roster count at 20. Shop product listings
    // are pending owner upload — no products, prices, descriptions,
    // reviews or business claims are fabricated here.
    slug: 'x-rated-boss',
    nexId: 'NX-200017',
    displayName: 'X RATED BOSS',
    country: 'ID',
    currencyPref: 'IDR',
    profileImagePreset: 'preset:nex-03',
    tagline: 'Business based in Yogyakarta',
    occupation: 'X RATED BOSS',
    about:
      'X RATED BOSS — business based in Yogyakarta, Indonesia. Product listings pending.',
    city: 'Yogyakarta',
    region: 'DI Yogyakarta',
    coords: { lat: -7.7956, lng: 110.3695 },
    socials: {},
  },
  {
    slug: 'citywide-lock',
    nexId: 'NX-200018',
    displayName: 'Citywide Locksmith',
    country: 'US',
    currencyPref: 'USD',
    profileImagePreset: 'preset:nex-04',
    tagline: 'Locksmith · residential and auto',
    occupation: 'Citywide Locksmith, Chicago',
    about:
      'Family-run locksmith covering the Chicago metro. Residential lockouts, lock changes, and auto key programming. Message or call for a quote — upfront pricing before any work starts.',
    city: 'Chicago',
    region: 'Illinois',
    coords: { lat: 41.8781, lng: -87.6298 },
    socials: {
      facebook: 'https://facebook.com/citywide.lock.chi',
    },
  },
];

/**
 * Preserved existing demo accounts — these ARE marked HQ-managed on seed
 * but we DO NOT overwrite any of their fields.
 */
export const HQ_PRESERVED_ACCOUNTS = [
  { slug: 'alex', nexId: 'NX-100001' },
  { slug: 'clare', nexId: 'NX-100003' },
] as const;

/** Total count including preserved accounts. */
export const HQ_SEED_TOTAL_COUNT = HQ_SEED_PROFILES.length + HQ_PRESERVED_ACCOUNTS.length;
