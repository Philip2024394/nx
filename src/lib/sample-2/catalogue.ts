/**
 * Sample 2 — static product catalogue for the Scaffolders Tool Belts
 * dev mockup. Not part of the NEX Shop; not wired into any entitlement
 * or inventory system. Purely a design preview.
 */

import type { CommercialModes } from '../commerce/commercial-modes.ts';

export type Sample2Category = 'standard' | 'pro' | 'specialist';
export type Sample2Stock = 'in_stock' | 'low_stock' | 'made_to_order';

export interface Sample2Product {
  slug: string;
  name: string;
  tagline: string;
  /** Price in pence (£). */
  priceMinor: number;
  category: Sample2Category;
  features: readonly string[];
  description: string;
  stock: Sample2Stock;
  /** CSS radial-gradient placeholder — standing in for a real product photo. */
  gradient: string;
  /**
   * Optional product image. For owner-uploaded products this is a data
   * URL (the owner-upload slice persists images as base64 in localStorage
   * or IndexedDB — see productStorage); for static catalogue entries
   * this is omitted and the {@link gradient} is used as the fallback.
   */
  imageDataUrl?: string | null;
  /**
   * Optional secondary photos. Up to 4 square thumbnails shown beneath
   * the hero image. Owner-upload only; static catalogue entries omit.
   */
  thumbnailDataUrls?: readonly string[];
  /**
   * Optional short-form video (≤ 20s) rendered via a play button over the
   * hero image. Owner-upload only.
   */
  videoDataUrl?: string | null;
  /**
   * Commercial-modes vector (retail / wholesale / dropship / reseller /
   * private-label). Absent on the static scaffolder fallback catalogue;
   * populated for owner-authored products. Destination pages read this
   * via the shared eligibility library.
   */
  commercialModes?: CommercialModes;
}

export const PANEL_PRO_GRADIENT =
  'radial-gradient(120% 90% at 30% 20%, rgba(220,230,240,0.55) 0%, rgba(80,95,115,0.70) 45%, #0f1319 100%)';
export const PANEL_STANDARD_GRADIENT =
  'radial-gradient(120% 90% at 30% 20%, rgba(210,220,230,0.40) 0%, rgba(70,82,98,0.55) 45%, #0d1117 100%)';
export const PANEL_SPECIALIST_GRADIENT =
  'radial-gradient(120% 90% at 30% 20%, rgba(230,215,240,0.32) 0%, rgba(70,65,90,0.55) 45%, #0b0c14 100%)';

/**
 * Low-contrast concrete-wall noise overlay. Applied above the tier gradient
 * at render time to give the panel a tactile industrial texture that suits
 * the X-Rated Boss workwear brand. Inline SVG `feTurbulence` kept subtle
 * (~8% alpha) so transparent-PNG product photos read cleanly on top.
 * Tile size 160x160 keeps the pattern invisible even on tiny thumbnails.
 */
export const PANEL_CONCRETE_TEXTURE =
  "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 0.08 0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>\")";

/**
 * Convenience helper — composite the concrete noise over any tier gradient.
 * Noise sits on top (first in the comma list per CSS multiple-background
 * stacking order) so it reads as surface texture rather than being washed
 * out by the gradient's bright highlight.
 */
export function panelBackground(gradient: string): string {
  return `${PANEL_CONCRETE_TEXTURE}, ${gradient}`;
}

export const SAMPLE_2_CURRENCY = 'GBP' as const;
export const SAMPLE_2_LOCALE = 'en-GB' as const;

export const SAMPLE_2_PRODUCTS: ReadonlyArray<Sample2Product> = [
  {
    slug: 'premium-belt',
    name: 'Premium Belt',
    tagline: 'Ultimate Performance.',
    priceMinor: 12999,
    category: 'pro',
    features: [
      'Full-grain leather chassis',
      'Six-pouch drop-forged rig',
      'Hot-swap buckle, lifetime warranty',
    ],
    description:
      'Our flagship scaffolder belt. Hand-stitched full-grain leather, tested to 40kg sustained load across the hip plate, with a six-pouch rig sized for standard spanners, ratchets, chalk line, pins and keys. Hot-swap buckle lets you swap out the base belt without re-rigging your pouches.',
    stock: 'in_stock',
    gradient: PANEL_PRO_GRADIENT,
  },
  {
    slug: 'pro-scaffolder-belt',
    name: 'Pro Scaffolder Belt',
    tagline: 'Strong. Durable. Reliable.',
    priceMinor: 8999,
    category: 'pro',
    features: [
      'Reinforced spanner loops',
      'Double-stitched pouch seams',
      'Quick-release hip clip',
    ],
    description:
      'The everyday workhorse: reinforced spanner loops at the primary and secondary draw positions, double-stitched pouches rated for daily impact, and a quick-release hip clip so you can drop the rig at the end of a shift without unthreading the belt.',
    stock: 'in_stock',
    gradient: PANEL_PRO_GRADIENT,
  },
  {
    slug: 'classic-belt',
    name: 'Classic Belt',
    tagline: 'Timeless Quality.',
    priceMinor: 5499,
    category: 'standard',
    features: [
      'Core 4-pouch rig',
      'Brass buckle, brass keepers',
      '10-year hide guarantee',
    ],
    description:
      'The entry point into the Scaffolders range. A clean four-pouch rig, solid brass hardware and a 10-year hide guarantee — kit you can put on an apprentice without worrying about it.',
    stock: 'in_stock',
    gradient: PANEL_STANDARD_GRADIENT,
  },
  {
    slug: 'heavy-duty-belt',
    name: 'Heavy-Duty Belt',
    tagline: 'Built for the long shift.',
    priceMinor: 14999,
    category: 'pro',
    features: [
      '50mm reinforced core',
      'Padded lumbar panel',
      'Modular tool loop array',
    ],
    description:
      'A wider 50mm core for high-load days, with a padded lumbar panel that cuts hip bruising on 10-hour shifts. Modular MOLLE-style loops let you re-rig the belt for ratchets, spud wrenches or spirit levels depending on the job.',
    stock: 'in_stock',
    gradient: PANEL_PRO_GRADIENT,
  },
  {
    slug: 'compact-belt',
    name: 'Compact Belt',
    tagline: 'Lean rig for tight work.',
    priceMinor: 4499,
    category: 'standard',
    features: [
      'Low-profile 3-pouch rig',
      'Fits under harnesses',
      'Nickel hardware',
    ],
    description:
      'Designed for close work and scaffolds where you need to move through gaps. Low-profile three-pouch rig fits cleanly under a fall-arrest harness without the pouches catching on the straps.',
    stock: 'in_stock',
    gradient: PANEL_STANDARD_GRADIENT,
  },
  {
    slug: 'rigging-belt',
    name: 'Rigging Tool Belt',
    tagline: 'For riggers & erectors.',
    priceMinor: 11999,
    category: 'specialist',
    features: [
      'Dedicated spud wrench holster',
      'Twin podger loops',
      'Reinforced bull-pin slot',
    ],
    description:
      'Rig-focused layout. Dedicated spud wrench holster on the right hip, twin podger loops angled forward for a clean draw, and a reinforced bull-pin slot that will not splay out after a season of use.',
    stock: 'low_stock',
    gradient: PANEL_SPECIALIST_GRADIENT,
  },
  {
    slug: 'weatherproof-belt',
    name: 'Weatherproof Belt',
    tagline: 'All-weather rig.',
    priceMinor: 9999,
    category: 'specialist',
    features: [
      'Waxed hide, rain-shed stitching',
      'Stainless hardware',
      'Antimicrobial lining',
    ],
    description:
      'Waxed hide and rain-shed stitching push water off the pouches so your tools are not sitting in a puddle at the bottom of the rig. Stainless hardware throughout so it does not seize up on a wet winter site.',
    stock: 'made_to_order',
    gradient: PANEL_SPECIALIST_GRADIENT,
  },
  {
    slug: 'apprentice-belt',
    name: 'Apprentice Belt',
    tagline: 'Starter kit, ready to roll.',
    priceMinor: 3499,
    category: 'standard',
    features: [
      'Two-pouch starter rig',
      'Soft-break-in leather',
      'Includes chalk-line pouch',
    ],
    description:
      'Our value starter. A simple two-pouch rig on soft-break-in leather so a first-year apprentice is not fighting a stiff belt on day one. Chalk-line pouch included.',
    stock: 'in_stock',
    gradient: PANEL_STANDARD_GRADIENT,
  },
];

export function findSample2Product(slug: string): Sample2Product | null {
  return SAMPLE_2_PRODUCTS.find((p) => p.slug === slug) ?? null;
}

export function formatSample2Price(priceMinor: number): string {
  return new Intl.NumberFormat(SAMPLE_2_LOCALE, {
    style: 'currency',
    currency: SAMPLE_2_CURRENCY,
  }).format(priceMinor / 100);
}

export function stockLabel(stock: Sample2Stock): string {
  switch (stock) {
    case 'in_stock':
      return 'In stock · ready to dispatch';
    case 'low_stock':
      return 'Low stock · order soon';
    case 'made_to_order':
      return 'Made to order · 10–14 days';
  }
}

export function stockTone(stock: Sample2Stock): string {
  switch (stock) {
    case 'in_stock':
      return 'text-emerald-300';
    case 'low_stock':
      return 'text-amber-300';
    case 'made_to_order':
      return 'text-sky-300';
  }
}
