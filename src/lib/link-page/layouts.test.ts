import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_LINK_LAYOUT,
  LINK_LAYOUTS,
  cardShapeClass,
  getLinkLayoutDefinition,
  isLinkLayoutAllowed,
  resolveLinkLayout,
} from './layouts.ts';

test('default layout is in the catalogue', () => {
  const found = LINK_LAYOUTS.find((l) => l.id === DEFAULT_LINK_LAYOUT);
  assert.ok(found, 'default layout must be listed');
  assert.equal(found!.tierRequired, 'free');
});

test('getLinkLayoutDefinition falls back to default for unknown id', () => {
  // @ts-expect-error - deliberately wrong id for fallback test
  const d = getLinkLayoutDefinition('bogus');
  assert.equal(d.id, DEFAULT_LINK_LAYOUT);
});

test('getLinkLayoutDefinition returns default for null / undefined', () => {
  assert.equal(getLinkLayoutDefinition(null).id, DEFAULT_LINK_LAYOUT);
  assert.equal(getLinkLayoutDefinition(undefined).id, DEFAULT_LINK_LAYOUT);
});

test('isLinkLayoutAllowed: stack is open to every tier', () => {
  assert.ok(isLinkLayoutAllowed('stack', 'free'));
  assert.ok(isLinkLayoutAllowed('stack', 'creator'));
  assert.ok(isLinkLayoutAllowed('stack', 'business'));
  assert.ok(isLinkLayoutAllowed('stack', 'pro'));
});

test('isLinkLayoutAllowed: creator layouts blocked at free, allowed from creator up', () => {
  assert.equal(isLinkLayoutAllowed('pill', 'free'), false);
  assert.equal(isLinkLayoutAllowed('compact', 'free'), false);
  assert.ok(isLinkLayoutAllowed('pill', 'creator'));
  assert.ok(isLinkLayoutAllowed('compact', 'creator'));
  assert.ok(isLinkLayoutAllowed('pill', 'business'));
  assert.ok(isLinkLayoutAllowed('pill', 'pro'));
});

test('isLinkLayoutAllowed: icon-grid requires business+', () => {
  assert.equal(isLinkLayoutAllowed('icon-grid', 'free'), false);
  assert.equal(isLinkLayoutAllowed('icon-grid', 'creator'), false);
  assert.ok(isLinkLayoutAllowed('icon-grid', 'business'));
  assert.ok(isLinkLayoutAllowed('icon-grid', 'pro'));
});

test('isLinkLayoutAllowed: card-grid requires pro', () => {
  assert.equal(isLinkLayoutAllowed('card-grid', 'free'), false);
  assert.equal(isLinkLayoutAllowed('card-grid', 'creator'), false);
  assert.equal(isLinkLayoutAllowed('card-grid', 'business'), false);
  assert.ok(isLinkLayoutAllowed('card-grid', 'pro'));
});

test('resolveLinkLayout: null/undefined collapses to default stack', () => {
  assert.equal(resolveLinkLayout(null, 'free'), 'stack');
  assert.equal(resolveLinkLayout(undefined, 'pro'), 'stack');
});

test('resolveLinkLayout: entitled owner keeps their stored layout', () => {
  assert.equal(resolveLinkLayout('pill', 'creator'), 'pill');
  assert.equal(resolveLinkLayout('icon-grid', 'business'), 'icon-grid');
  assert.equal(resolveLinkLayout('card-grid', 'pro'), 'card-grid');
});

test('resolveLinkLayout: lapsed tier falls back to stack (never leaks paid layout)', () => {
  assert.equal(resolveLinkLayout('pill', 'free'), 'stack');
  assert.equal(resolveLinkLayout('icon-grid', 'creator'), 'stack');
  assert.equal(resolveLinkLayout('card-grid', 'business'), 'stack');
});

test('cardShapeClass: card-grid is forced rounded-none regardless of theme radius', () => {
  // Theme radii we sample across the sealed theme list.
  assert.equal(cardShapeClass('card-grid', 'rounded-full'), 'rounded-none');
  assert.equal(cardShapeClass('card-grid', 'rounded-2xl'), 'rounded-none');
  assert.equal(cardShapeClass('card-grid', 'rounded-lg'), 'rounded-none');
  assert.equal(cardShapeClass('card-grid', 'rounded-none'), 'rounded-none');
});

test('cardShapeClass: non-card-grid layouts inherit the theme radius', () => {
  assert.equal(cardShapeClass('stack', 'rounded-full'), 'rounded-full');
  assert.equal(cardShapeClass('pill', 'rounded-full'), 'rounded-full');
  assert.equal(cardShapeClass('compact', 'rounded-2xl'), 'rounded-2xl');
  assert.equal(cardShapeClass('icon-grid', 'rounded-xl'), 'rounded-xl');
});

test('every catalogue entry has a label, description and valid tier', () => {
  const validTiers = new Set(['free', 'creator', 'business', 'pro']);
  for (const l of LINK_LAYOUTS) {
    assert.ok(l.label.length > 0, `${l.id} must have a label`);
    assert.ok(l.description.length > 0, `${l.id} must have a description`);
    assert.ok(validTiers.has(l.tierRequired), `${l.id} tier must be valid`);
  }
});

test('living-glass is a free-tier layout and resolves on every tier', () => {
  // Owner directive 2026-12-30 — Living Glass is free so every account can
  // adopt the premium visual direction.
  const def = getLinkLayoutDefinition('living-glass');
  assert.equal(def.id, 'living-glass');
  assert.equal(def.tierRequired, 'free');
  assert.ok(isLinkLayoutAllowed('living-glass', 'free'));
  assert.ok(isLinkLayoutAllowed('living-glass', 'creator'));
  assert.ok(isLinkLayoutAllowed('living-glass', 'business'));
  assert.ok(isLinkLayoutAllowed('living-glass', 'pro'));
  // resolve preserves the owner's selection across every tier.
  assert.equal(resolveLinkLayout('living-glass', 'free'), 'living-glass');
  assert.equal(resolveLinkLayout('living-glass', 'pro'), 'living-glass');
});

test('cardShapeClass: living-glass inherits theme radius (never forced to rounded-none)', () => {
  // Living Glass panels own their own radius scale internally, so the
  // helper should leave the theme radius untouched — the forced
  // rounded-none override is exclusive to card-grid.
  assert.equal(cardShapeClass('living-glass', 'rounded-2xl'), 'rounded-2xl');
  assert.equal(cardShapeClass('living-glass', 'rounded-full'), 'rounded-full');
});
