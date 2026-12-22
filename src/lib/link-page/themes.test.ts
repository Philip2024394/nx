import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_LINK_PAGE_THEME_ID,
  LINK_PAGE_THEMES,
  getThemeDefinition,
  isThemeAllowed,
  tierFromCapabilities,
} from './themes.ts';

test('default theme is in the catalogue', () => {
  const found = LINK_PAGE_THEMES.find((t) => t.id === DEFAULT_LINK_PAGE_THEME_ID);
  assert.ok(found, 'default theme must be listed');
});

test('getThemeDefinition falls back to default for unknown ids', () => {
  const t = getThemeDefinition('nope');
  assert.equal(t.id, DEFAULT_LINK_PAGE_THEME_ID);
});

test('isThemeAllowed respects tier ladder', () => {
  // Minimal (free) allowed at every tier.
  assert.ok(isThemeAllowed('minimal', 'free'));
  assert.ok(isThemeAllowed('minimal', 'pro'));
  // Luxury (pro) blocked at free/creator/business.
  assert.equal(isThemeAllowed('luxury', 'free'), false);
  assert.equal(isThemeAllowed('luxury', 'creator'), false);
  assert.equal(isThemeAllowed('luxury', 'business'), false);
  assert.ok(isThemeAllowed('luxury', 'pro'));
});

test('tierFromCapabilities picks highest held cap', () => {
  assert.equal(tierFromCapabilities(() => false), 'free');
  assert.equal(tierFromCapabilities((c) => c === 'link_page_creator'), 'creator');
  assert.equal(tierFromCapabilities((c) => c === 'link_page_business'), 'business');
  assert.equal(tierFromCapabilities((c) => c === 'link_page_pro'), 'pro');
  // When multiple held, picks highest.
  assert.equal(tierFromCapabilities((c) =>
    c === 'link_page_creator' || c === 'link_page_business' || c === 'link_page_pro'
  ), 'pro');
});
