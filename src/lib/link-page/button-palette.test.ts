import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  LINK_PAGE_BUTTON_COLORS,
  LINK_PAGE_BUTTON_EFFECTS,
  composeButtonChromeClass,
  getButtonColorChrome,
  getButtonEffectDefinition,
  isButtonEffectAllowed,
  resolveButtonEffect,
} from './button-palette.ts';

/* -------------------------------------------------------------------------- *
 *  Colour catalogue — shape + override semantics.
 * -------------------------------------------------------------------------- */

test('LINK_PAGE_BUTTON_COLORS contains the sealed 14 tokens', () => {
  assert.equal(LINK_PAGE_BUTTON_COLORS.length, 14);
});

test('every colour defines all four style variants', () => {
  for (const c of LINK_PAGE_BUTTON_COLORS) {
    assert.ok(c.chrome.filled, `${c.id} missing filled`);
    assert.ok(c.chrome.outlined, `${c.id} missing outlined`);
    assert.ok(c.chrome.soft, `${c.id} missing soft`);
    assert.ok(c.chrome.glass, `${c.id} missing glass`);
  }
});

test('getButtonColorChrome returns null for null/undefined', () => {
  assert.equal(getButtonColorChrome(null), null);
  assert.equal(getButtonColorChrome(undefined), null);
});

test('getButtonColorChrome returns a chrome record for a known id', () => {
  const chrome = getButtonColorChrome('blue');
  assert.ok(chrome);
  assert.ok(chrome.filled.includes('bg-blue-600'));
});

/* -------------------------------------------------------------------------- *
 *  Effect catalogue — entitlement + resolver.
 * -------------------------------------------------------------------------- */

test('LINK_PAGE_BUTTON_EFFECTS has exactly 4 effects (flat + 3 paid)', () => {
  assert.equal(LINK_PAGE_BUTTON_EFFECTS.length, 4);
  const ids = LINK_PAGE_BUTTON_EFFECTS.map((e) => e.id).sort();
  assert.deepEqual(ids, ['deep', 'flat', 'glow', 'raised']);
});

test('flat is free; raised/deep/glow require creator+', () => {
  assert.equal(getButtonEffectDefinition('flat').tierRequired, 'free');
  assert.equal(getButtonEffectDefinition('raised').tierRequired, 'creator');
  assert.equal(getButtonEffectDefinition('deep').tierRequired, 'creator');
  assert.equal(getButtonEffectDefinition('glow').tierRequired, 'creator');
});

test('isButtonEffectAllowed: free tier can only use flat', () => {
  assert.equal(isButtonEffectAllowed('flat', 'free'), true);
  assert.equal(isButtonEffectAllowed('raised', 'free'), false);
  assert.equal(isButtonEffectAllowed('deep', 'free'), false);
  assert.equal(isButtonEffectAllowed('glow', 'free'), false);
});

test('isButtonEffectAllowed: creator tier unlocks all 3D effects', () => {
  assert.equal(isButtonEffectAllowed('flat', 'creator'), true);
  assert.equal(isButtonEffectAllowed('raised', 'creator'), true);
  assert.equal(isButtonEffectAllowed('deep', 'creator'), true);
  assert.equal(isButtonEffectAllowed('glow', 'creator'), true);
});

test('isButtonEffectAllowed: higher tiers inherit', () => {
  assert.equal(isButtonEffectAllowed('glow', 'business'), true);
  assert.equal(isButtonEffectAllowed('glow', 'pro'), true);
});

test('resolveButtonEffect downgrades lapsed paid effect to flat for free owner', () => {
  // A free owner's stored "glow" from a previous paid tier must not leak.
  assert.equal(resolveButtonEffect('glow', 'free'), 'flat');
  assert.equal(resolveButtonEffect('deep', 'free'), 'flat');
  assert.equal(resolveButtonEffect('raised', 'free'), 'flat');
});

test('resolveButtonEffect passes allowed effects through for paid tiers', () => {
  assert.equal(resolveButtonEffect('glow', 'creator'), 'glow');
  assert.equal(resolveButtonEffect('raised', 'creator'), 'raised');
});

test('resolveButtonEffect: null/undefined always resolves to flat', () => {
  assert.equal(resolveButtonEffect(null, 'free'), 'flat');
  assert.equal(resolveButtonEffect(undefined, 'creator'), 'flat');
});

/* -------------------------------------------------------------------------- *
 *  composeButtonChromeClass — single-source-of-truth helper.
 * -------------------------------------------------------------------------- */

test('composeButtonChromeClass: colour override replaces theme palette', () => {
  const out = composeButtonChromeClass({
    themeId: 'minimal',
    buttonStyle: 'filled',
    buttonColor: 'blue',
    buttonEffect: null,
    ownerTier: 'free',
  });
  assert.ok(out.includes('bg-blue-600'));
});

test('composeButtonChromeClass: null colour falls back to theme palette', () => {
  const out = composeButtonChromeClass({
    themeId: 'minimal',
    buttonStyle: 'filled',
    buttonColor: null,
    buttonEffect: null,
    ownerTier: 'free',
  });
  // Theme palette is used — no blue class present.
  assert.equal(out.includes('bg-blue-600'), false);
  // Non-empty string.
  assert.ok(out.length > 0);
});

test('composeButtonChromeClass: paid effect leaks are stripped for free owner', () => {
  const out = composeButtonChromeClass({
    themeId: 'minimal',
    buttonStyle: 'filled',
    buttonColor: 'emerald',
    buttonEffect: 'glow',
    ownerTier: 'free',
  });
  assert.equal(out.includes('shadow-'), false);
  assert.equal(out.includes('ring-white'), false);
});

test('composeButtonChromeClass: paid effect applied for creator tier', () => {
  const out = composeButtonChromeClass({
    themeId: 'minimal',
    buttonStyle: 'filled',
    buttonColor: 'emerald',
    buttonEffect: 'glow',
    ownerTier: 'creator',
  });
  assert.ok(out.includes('shadow-'));
  assert.ok(out.includes('ring-white'));
});
