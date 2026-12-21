/**
 * NEX Banner Studio — template registry.
 *
 * Owner directive (via Phase 1 frames registry precedent, carried over
 * from owner's 2026-12-20 artwork rule): "Do not create placeholder
 * artwork that could be mistaken for final NEX templates."
 *
 * This file declares the ten category stubs and a single trivially-
 * typed starter template per category so the picker renders and tests
 * have a selectable row. Starter templates use only text + solid
 * backgrounds + NEX-approved fonts — no imagery, no promotional claims,
 * no third-party sourced content.
 *
 * Replace each starter with owner-authored JSON when the owner signs
 * off on specific template compositions.
 */

import { newProject, newTextLayer, newShapeLayer, type BannerProject } from './project';

export const TEMPLATE_CATEGORIES = [
  'food',
  'retail',
  'fashion',
  'construction',
  'beauty',
  'promotions',
  'events',
  'services',
  'general',
  'blank',
] as const;

export type TemplateCategory = (typeof TEMPLATE_CATEGORIES)[number];

export const CATEGORY_LABELS: Record<TemplateCategory, string> = {
  food:          'Food & restaurants',
  retail:        'Retail & products',
  fashion:       'Fashion',
  construction:  'Construction & trades',
  beauty:        'Beauty & lifestyle',
  promotions:    'Promotions',
  events:        'Events',
  services:      'Services',
  general:       'General business',
  blank:         'Blank canvas',
};

export type TemplateEntry = {
  id: string;
  name: string;
  category: TemplateCategory;
  /** Factory so each pick produces a fresh BannerProject with a new id. */
  build: () => BannerProject;
  /** Short description for the picker card. */
  blurb: string;
};

/* ------------------------------------------------------------------ */
/* Factory helpers — minimal compositions only                         */
/* ------------------------------------------------------------------ */

function makeTypographicStarter(args: {
  name: string;
  bg: string;
  title: string;
  subtitle: string;
  titleColor: string;
  accentColor: string;
}): BannerProject {
  const p = newProject(args.name);
  p.master.background = { kind: 'color', value: args.bg };
  p.master.layers = [
    newShapeLayer({
      shape: 'rounded',
      box: { x: 0.08, y: 0.72, w: 0.3, h: 0.1 },
      fill: args.accentColor,
      cornerRadius: 24,
      name: 'Accent bar',
    }),
    newTextLayer({
      text: args.title,
      box: { x: 0.08, y: 0.22, w: 0.84, h: 0.4 },
      color: args.titleColor,
      fontSizePx: 160,
      fontWeight: 800,
      alignment: 'left',
      lineHeight: 1.0,
      name: 'Title',
    }),
    newTextLayer({
      text: args.subtitle,
      box: { x: 0.08, y: 0.62, w: 0.84, h: 0.1 },
      color: args.titleColor,
      fontSizePx: 48,
      fontWeight: 400,
      alignment: 'left',
      name: 'Subtitle',
    }),
  ];
  return p;
}

/* ------------------------------------------------------------------ */
/* Registry                                                            */
/* ------------------------------------------------------------------ */

export const TEMPLATE_REGISTRY: TemplateEntry[] = [
  {
    id: 'blank-canvas',
    name: 'Blank 16:9',
    category: 'blank',
    blurb: 'Start from an empty canvas.',
    build: () => newProject('Untitled banner'),
  },
  {
    id: 'food-today-special',
    name: "Today's Special",
    category: 'food',
    blurb: 'Bold headline on a warm background.',
    build: () => makeTypographicStarter({
      name: "Today's Special",
      bg: '#7C2D12',
      title: "Today's\nspecial",
      subtitle: 'Edit this card with your dish and price',
      titleColor: '#FFF7ED',
      accentColor: '#FFD84D',
    }),
  },
  {
    id: 'retail-new-arrival',
    name: 'New Arrival',
    category: 'retail',
    blurb: 'Clean typographic promo, replace with your photo.',
    build: () => makeTypographicStarter({
      name: 'New Arrival',
      bg: '#0F172A',
      title: 'New\narrival',
      subtitle: 'Swap this text for your product name',
      titleColor: '#F8FAFC',
      accentColor: '#38BDF8',
    }),
  },
  {
    id: 'fashion-lookbook',
    name: 'Lookbook title card',
    category: 'fashion',
    blurb: 'Editorial title card — add your image behind.',
    build: () => makeTypographicStarter({
      name: 'Lookbook',
      bg: '#1F2937',
      title: 'Lookbook\n2026',
      subtitle: 'Seasonal styling',
      titleColor: '#F9FAFB',
      accentColor: '#F472B6',
    }),
  },
  {
    id: 'construction-services',
    name: 'Trades & services',
    category: 'construction',
    blurb: 'Clear headline for service listings.',
    build: () => makeTypographicStarter({
      name: 'Trades & services',
      bg: '#0B132B',
      title: 'Call us\ntoday',
      subtitle: 'Add your phone number and service area',
      titleColor: '#E5E7EB',
      accentColor: '#FB923C',
    }),
  },
  {
    id: 'beauty-booking',
    name: 'Booking card',
    category: 'beauty',
    blurb: 'Soft, invitation-style card.',
    build: () => makeTypographicStarter({
      name: 'Booking',
      bg: '#FDF2F8',
      title: 'Book now',
      subtitle: 'Add service, time and price',
      titleColor: '#4A044E',
      accentColor: '#EC4899',
    }),
  },
  {
    id: 'promotions-flash-sale',
    name: 'Flash sale',
    category: 'promotions',
    blurb: 'High-contrast promo — add your discount.',
    build: () => makeTypographicStarter({
      name: 'Flash sale',
      bg: '#111827',
      title: 'Flash\nsale',
      subtitle: 'Swap this line for the offer',
      titleColor: '#FEF3C7',
      accentColor: '#EF4444',
    }),
  },
  {
    id: 'events-invite',
    name: 'Event invite',
    category: 'events',
    blurb: 'Date-forward event card.',
    build: () => makeTypographicStarter({
      name: 'Event invite',
      bg: '#0C4A6E',
      title: 'Save the\ndate',
      subtitle: 'Add place and time here',
      titleColor: '#F0F9FF',
      accentColor: '#A5F3FC',
    }),
  },
  {
    id: 'services-generic',
    name: 'Service listing',
    category: 'services',
    blurb: 'Neutral starter for any service business.',
    build: () => makeTypographicStarter({
      name: 'Service listing',
      bg: '#1E293B',
      title: 'How can\nwe help?',
      subtitle: 'Add service and contact',
      titleColor: '#F8FAFC',
      accentColor: '#22D3EE',
    }),
  },
  {
    id: 'general-announcement',
    name: 'Announcement',
    category: 'general',
    blurb: 'A clean, general-purpose announcement card.',
    build: () => makeTypographicStarter({
      name: 'Announcement',
      bg: '#0a0a1a',
      title: 'We have\nnews',
      subtitle: 'Edit this with your announcement',
      titleColor: '#ffffff',
      accentColor: '#FF7200',
    }),
  },
];

export function templatesByCategory(cat: TemplateCategory): TemplateEntry[] {
  return TEMPLATE_REGISTRY.filter((t) => t.category === cat);
}
