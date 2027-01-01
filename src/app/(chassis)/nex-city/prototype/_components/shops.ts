// Prototype-only fictional demonstration businesses for the NEX City street
// prototype. These are NOT real merchants. All names, products, prices and
// imagery are sample data for visual evaluation only.

export type PrototypeProduct = {
  id: string;
  name: string;
  description: string;
  sampleGbp: number;
  swatch: string; // hex for the product card illustration
};

export type PrototypeShop = {
  id: string;
  name: string;
  tagline: string;
  /** centre X on the street (X axis runs along the road) */
  x: number;
  /** which side: -1 = north (camera-back side), +1 = south */
  side: -1 | 1;
  /** primary facade colour (hex) */
  facade: string;
  /** awning / trim colour (hex) */
  accent: string;
  /** sign background (hex) */
  sign: string;
  /** sign text (short) */
  signText: string;
  products: PrototypeProduct[];
};

// Eight fictional scaffolding-belt / construction-equipment businesses.
// Names are invented for prototype purposes. Clearly labelled PROTOTYPE on
// all in-scene signage.
export const PROTOTYPE_SHOPS: PrototypeShop[] = [
  {
    id: 'ironhart',
    name: 'Ironhart Scaffold Supply',
    tagline: 'Load-rated belts & couplers since (prototype)',
    x: -50,
    side: -1,
    facade: '#8a6a4a',
    accent: '#c94a2b',
    sign: '#1a1a1a',
    signText: 'IRONHART',
    products: [
      { id: 'ih-01', name: 'Mk IV Scaffold Tool Belt', description: 'Four-pocket leather belt, 42mm buckle, chrome D-rings.', sampleGbp: 129, swatch: '#6b3f1d' },
      { id: 'ih-02', name: 'Spanner Holster (pair)', description: 'Quick-draw holsters sized for 19/21mm podgers.', sampleGbp: 38, swatch: '#3b2a1a' },
      { id: 'ih-03', name: 'Double Clip-Hook Harness Belt', description: 'Fall-arrest compatible. Webbing in hi-vis yellow.', sampleGbp: 184, swatch: '#caa73a' },
    ],
  },
  {
    id: 'beltcraft',
    name: 'BeltCraft Rigging Co.',
    tagline: 'Hand-stitched rigging belts',
    x: -30,
    side: -1,
    facade: '#d7c9a7',
    accent: '#2b5b8a',
    sign: '#0f2a3f',
    signText: 'BELTCRAFT',
    products: [
      { id: 'bc-01', name: 'Artisan Rigger Belt 45mm', description: 'Full-grain tan leather, brass roller buckle.', sampleGbp: 96, swatch: '#a87246' },
      { id: 'bc-02', name: 'Compact Tool Pouch', description: 'Two-pocket pouch, solid brass rivets.', sampleGbp: 44, swatch: '#7a4b22' },
      { id: 'bc-03', name: 'Master Rigger Belt Set', description: 'Belt + pouch + hammer loop bundle.', sampleGbp: 212, swatch: '#5b3616' },
    ],
  },
  {
    id: 'northquay',
    name: 'North Quay Safety Harness Works',
    tagline: 'Fall-arrest systems, dockside-tested',
    x: 30,
    side: -1,
    facade: '#cfd5d8',
    accent: '#e0a400',
    sign: '#14303f',
    signText: 'NORTH QUAY',
    products: [
      { id: 'nq-01', name: 'FA-7 Full Body Harness', description: 'Five-point harness, padded shoulders, dorsal D-ring.', sampleGbp: 168, swatch: '#e0a400' },
      { id: 'nq-02', name: 'Shock-Absorbing Lanyard 2m', description: 'Energy-absorbing webbing, twin snap hooks.', sampleGbp: 74, swatch: '#b16a00' },
      { id: 'nq-03', name: 'Retractable Fall Arrester 6m', description: 'Galvanised housing, automatic lock-off.', sampleGbp: 249, swatch: '#3a3f44' },
    ],
  },
  {
    id: 'summitridge',
    name: 'Summit Ridge Belts & Couplers',
    tagline: 'Highland-forged scaffold couplers',
    x: 50,
    side: -1,
    facade: '#9bb2a7',
    accent: '#a23a2a',
    sign: '#1f2b27',
    signText: 'SUMMIT RIDGE',
    products: [
      { id: 'sr-01', name: 'Forged Double Coupler (box of 25)', description: 'Drop-forged carbon steel, BS EN 74-1 class B.', sampleGbp: 112, swatch: '#3a3f3c' },
      { id: 'sr-02', name: 'Swivel Coupler (box of 25)', description: '360° rotation, 22mm hex nut, galvanised.', sampleGbp: 124, swatch: '#5e6763' },
      { id: 'sr-03', name: 'Podger Belt 50mm', description: 'Reinforced spanner loops, heavy-duty webbing.', sampleGbp: 58, swatch: '#22382e' },
    ],
  },
  {
    id: 'titanyard',
    name: 'Titan Yard Scaffolding Supply',
    tagline: 'Everything the yard needs, under one roof',
    x: -50,
    side: 1,
    facade: '#c4462b',
    accent: '#f2c14e',
    sign: '#2a0c07',
    signText: 'TITAN YARD',
    products: [
      { id: 'ty-01', name: 'Standard 2.5m Galvanised Tube', description: '48.3mm OD, 4mm wall, BS EN 39.', sampleGbp: 22, swatch: '#8a8d90' },
      { id: 'ty-02', name: 'Timber Scaffold Board 3.9m', description: 'Grade 3.9m × 225mm × 38mm, banded ends.', sampleGbp: 18, swatch: '#b5884a' },
      { id: 'ty-03', name: 'Heavy-Duty Podger Belt', description: 'Yard-issue belt with three podger loops.', sampleGbp: 64, swatch: '#3c1a10' },
    ],
  },
  {
    id: 'halstonwebb',
    name: 'Halston & Webb Rigging',
    tagline: 'Classical rigging outfitters, est. (prototype)',
    x: -30,
    side: 1,
    facade: '#2f3e4f',
    accent: '#c7a44a',
    sign: '#d9cfa4',
    signText: 'HALSTON & WEBB',
    products: [
      { id: 'hw-01', name: 'Heritage Rigger Belt 50mm', description: 'Hand-stitched English bridle leather, solid brass.', sampleGbp: 145, swatch: '#5c3414' },
      { id: 'hw-02', name: 'Double-Ended Snap Hook (pair)', description: 'Forged steel, self-locking gate.', sampleGbp: 36, swatch: '#3b4046' },
      { id: 'hw-03', name: 'Club Harness Set', description: 'Leather-trimmed webbing harness, gift-boxed.', sampleGbp: 298, swatch: '#3c2415' },
    ],
  },
  {
    id: 'meridian',
    name: 'Meridian Load Gear',
    tagline: 'Load gear, slings & lifting straps',
    x: 30,
    side: 1,
    facade: '#ecebe6',
    accent: '#1e2f7a',
    sign: '#0d174a',
    signText: 'MERIDIAN',
    products: [
      { id: 'md-01', name: 'Round Sling 2-tonne', description: 'Polyester, colour-coded green, 2m working length.', sampleGbp: 32, swatch: '#3c6b3f' },
      { id: 'md-02', name: 'Webbing Load Strap 5m', description: 'Ratchet tensioner, 50mm webbing, hook ends.', sampleGbp: 28, swatch: '#b44020' },
      { id: 'md-03', name: 'Load Gear Belt Kit', description: 'Operator belt + sling pouch + tag pocket.', sampleGbp: 88, swatch: '#1e2f7a' },
    ],
  },
  {
    id: 'clarkstone',
    name: 'Clarkstone Construction Belts',
    tagline: 'Site belts, pouches & fixings',
    x: 50,
    side: 1,
    facade: '#6b7f3a',
    accent: '#f0f0f0',
    sign: '#1a2010',
    signText: 'CLARKSTONE',
    products: [
      { id: 'cs-01', name: 'Site Fixer Belt', description: 'Balanced belt with nail pouches, knife loop.', sampleGbp: 72, swatch: '#3c2b12' },
      { id: 'cs-02', name: 'Heavy Fixings Pouch', description: 'Twin-compartment leather pouch, riveted.', sampleGbp: 49, swatch: '#6b3f1d' },
      { id: 'cs-03', name: 'Tradesman Belt Bundle', description: 'Belt + pouch + hammer loop + tape clip.', sampleGbp: 139, swatch: '#3c2411' },
    ],
  },
];

export const SHOP_FOOTPRINT = {
  width: 20,
  depth: 10,
  height: 12,
} as const;

/**
 * Z centre of building footprint by side. Shopfront face at |z| = PAVEMENT_EDGE.
 * - side -1 (north) → z centre = -15, face at z = -10
 * - side +1 (south) → z centre = +15, face at z = +10
 */
export const BUILDING_CENTRE_Z = 15;
export const SHOPFRONT_Z = 10;
export const ROAD_HALF_WIDTH = 6;
export const PAVEMENT_HALF_WIDTH = 10; // outer edge of pavement

export function shopEntrancePosition(shop: PrototypeShop): [number, number, number] {
  return [shop.x, 0, shop.side * SHOPFRONT_Z];
}

export function shopBuildingCentre(shop: PrototypeShop): [number, number, number] {
  return [shop.x, SHOP_FOOTPRINT.height / 2, shop.side * BUILDING_CENTRE_Z];
}
