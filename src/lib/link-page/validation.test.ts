import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  validateAvatarOverride,
  validateDescription,
  validateDisplayName,
  validateIntro,
  validateLinkCategory,
  validateLinkStyle,
  validateLinkTitle,
  validateLinkUrl,
  validateLocationLabel,
} from './validation.ts';

test('validateLinkUrl accepts https', () => {
  const r = validateLinkUrl('https://example.com');
  assert.equal(r.ok, true);
});

test('validateLinkUrl rejects javascript: scheme', () => {
  const r = validateLinkUrl('javascript:alert(1)');
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.reason, 'url_scheme_not_allowed');
});

test('validateLinkUrl rejects data: scheme', () => {
  const r = validateLinkUrl('data:text/html,<script>alert(1)</script>');
  assert.equal(r.ok, false);
});

test('validateLinkUrl rejects mailto: scheme', () => {
  const r = validateLinkUrl('mailto:someone@example.com');
  assert.equal(r.ok, false);
});

test('validateLinkUrl allows http on localhost for dev', () => {
  const r = validateLinkUrl('http://localhost:3000/x');
  assert.equal(r.ok, true);
});

test('validateLinkUrl rejects empty + non-string', () => {
  assert.equal(validateLinkUrl('').ok, false);
  assert.equal(validateLinkUrl('   ').ok, false);
  assert.equal(validateLinkUrl(null).ok, false);
  assert.equal(validateLinkUrl(42).ok, false);
});

test('validateLinkTitle enforces 1..80 chars after trim', () => {
  assert.equal(validateLinkTitle('').ok, false);
  assert.equal(validateLinkTitle('   ').ok, false);
  assert.equal(validateLinkTitle('ok').ok, true);
  assert.equal(validateLinkTitle('x'.repeat(81)).ok, false);
});

test('validateLinkCategory accepts known ids only', () => {
  assert.equal(validateLinkCategory('website').ok, true);
  assert.equal(validateLinkCategory('social').ok, true);
  assert.equal(validateLinkCategory('mystery').ok, false);
});

test('validateLinkStyle accepts undefined/empty as unset', () => {
  assert.equal(validateLinkStyle(undefined).ok, true);
  assert.equal(validateLinkStyle('').ok, true);
  assert.equal(validateLinkStyle('glass').ok, true);
  assert.equal(validateLinkStyle('neon').ok, false);
});

test('validateIntro caps at 160 chars', () => {
  assert.equal(validateIntro('x'.repeat(160)).ok, true);
  assert.equal(validateIntro('x'.repeat(161)).ok, false);
});

test('validateDescription caps at 800 chars', () => {
  assert.equal(validateDescription('x'.repeat(800)).ok, true);
  assert.equal(validateDescription('x'.repeat(801)).ok, false);
});

test('validateDisplayName rejects empty', () => {
  assert.equal(validateDisplayName('').ok, false);
  assert.equal(validateDisplayName('Phil').ok, true);
});

test('validateLocationLabel accepts empty as null', () => {
  const r = validateLocationLabel('');
  assert.equal(r.ok, true);
  if (r.ok) assert.equal(r.value, null);
});

test('validateAvatarOverride clears on empty / null / undefined', () => {
  for (const v of [null, undefined, '', '   ']) {
    const r = validateAvatarOverride(v);
    assert.equal(r.ok, true, `expected clear for ${JSON.stringify(v)}`);
    if (r.ok) assert.equal(r.value, null);
  }
});

test('validateAvatarOverride accepts https url', () => {
  const r = validateAvatarOverride('https://cdn.example.com/avatar.png');
  assert.equal(r.ok, true);
});

test('validateAvatarOverride rejects non-http(s) scheme', () => {
  const r = validateAvatarOverride('javascript:alert(1)');
  assert.equal(r.ok, false);
});

test('validateAvatarOverride accepts well-formed png data URL', () => {
  const r = validateAvatarOverride('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAA');
  assert.equal(r.ok, true);
});

test('validateAvatarOverride accepts jpeg + webp data URLs', () => {
  assert.equal(validateAvatarOverride('data:image/jpeg;base64,/9j/4AAQSkZJRg==').ok, true);
  assert.equal(validateAvatarOverride('data:image/jpg;base64,/9j/4AAQSkZJRg==').ok, true);
  assert.equal(validateAvatarOverride('data:image/webp;base64,UklGRh4AAABXRUJQVlA4IA==').ok, true);
});

test('validateAvatarOverride rejects unsupported data URL mime', () => {
  const r = validateAvatarOverride('data:image/gif;base64,R0lGODlhAQABAAAAACw=');
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.reason, 'avatar_dataurl_invalid');
});

test('validateAvatarOverride rejects data URL above cap', () => {
  const huge = 'data:image/png;base64,' + 'A'.repeat(260_000);
  const r = validateAvatarOverride(huge);
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.reason, 'avatar_too_large');
});
