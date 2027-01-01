import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  validateAvatarOverride,
  validateButtonColor,
  validateButtonEffect,
  validateDescription,
  validateDisplayName,
  validateFeaturedLinkId,
  validateIntro,
  validateLinkCategory,
  validateLinkStyle,
  validateLinkTitle,
  validateLinkUrl,
  validateLocation,
  validateLocationLabel,
  validateProductShowcase,
  validateSocialFooter,
} from './validation.ts';
import type { LinkPageLocation, WeeklyHours } from './types.ts';

function validHours(): WeeklyHours {
  const open = { closed: false as const, open: '09:00', close: '17:00' };
  return {
    sun: { closed: true }, mon: open, tue: open, wed: open, thu: open, fri: open,
    sat: { closed: true },
  };
}

function validLocation(overrides: Partial<LinkPageLocation> = {}): LinkPageLocation {
  return {
    lat: -8.5069,
    lng: 115.2625,
    address: 'Jl. Raya Ubud 12',
    label: 'Warung Lily',
    description: null,
    addressVisibility: 'full',
    hours: null,
    hasParking: null,
    enabled: true,
    ...overrides,
  };
}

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

/* ---------- Location ---------- */

test('validateLocation accepts null (owner clear)', () => {
  const r = validateLocation(null);
  assert.equal(r.ok, true);
  if (r.ok) assert.equal(r.value, null);
});

test('validateLocation rejects non-object non-null', () => {
  assert.equal(validateLocation(undefined).ok, false);
  assert.equal(validateLocation('nope').ok, false);
  assert.equal(validateLocation(42).ok, false);
});

test('validateLocation accepts a valid payload', () => {
  const r = validateLocation(validLocation());
  assert.equal(r.ok, true);
  if (r.ok && r.value) {
    assert.equal(r.value.lat, -8.5069);
    assert.equal(r.value.label, 'Warung Lily');
    assert.equal(r.value.addressVisibility, 'full');
    assert.equal(r.value.hours, null);
  }
});

test('validateLocation rejects out-of-range lat/lng', () => {
  const bad1 = validateLocation(validLocation({ lat: 95 }));
  assert.equal(bad1.ok, false);
  if (!bad1.ok) assert.equal(bad1.reason, 'location_lat_out_of_range');
  const bad2 = validateLocation(validLocation({ lng: -200 }));
  assert.equal(bad2.ok, false);
  if (!bad2.ok) assert.equal(bad2.reason, 'location_lng_out_of_range');
});

test('validateLocation rejects NaN / non-finite lat/lng', () => {
  const r = validateLocation(validLocation({ lat: Number.NaN }));
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.reason, 'location_lat_invalid');
});

test('validateLocation rejects unknown visibility', () => {
  const r = validateLocation({
    ...validLocation(),
    addressVisibility: 'secret',
  });
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.reason, 'location_visibility_invalid');
});

test('validateLocation rejects non-boolean enabled', () => {
  const r = validateLocation({
    ...validLocation(),
    enabled: 'yes',
  });
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.reason, 'location_enabled_invalid');
});

test('validateLocation caps address length', () => {
  const r = validateLocation(validLocation({ address: 'x'.repeat(201) }));
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.reason, 'location_address_too_long');
});

test('validateLocation accepts null address / label / description', () => {
  const r = validateLocation(validLocation({ address: null, label: null, description: null }));
  assert.equal(r.ok, true);
});

test('validateLocation accepts valid weekly hours', () => {
  const r = validateLocation(validLocation({ hours: validHours() }));
  assert.equal(r.ok, true);
  if (r.ok && r.value) {
    assert.equal(r.value.hours?.mon.closed, false);
    assert.equal(r.value.hours?.sat.closed, true);
  }
});

test('validateLocation rejects HH:mm violations', () => {
  const bad = validateLocation(validLocation({
    hours: { ...validHours(), mon: { closed: false, open: '9:00', close: '17:00' } },
  }));
  assert.equal(bad.ok, false);
  if (!bad.ok) assert.equal(bad.reason, 'location_hours_mon_open_invalid');
});

test('validateLocation rejects missing weekday keys', () => {
  const bad = validateLocation(validLocation({
    hours: { ...validHours(), mon: undefined as unknown as WeeklyHours['mon'] },
  }));
  assert.equal(bad.ok, false);
});

test('validateLocation accepts hasParking true / false / null / omitted', () => {
  for (const v of [true, false, null]) {
    const r = validateLocation(validLocation({ hasParking: v }));
    assert.equal(r.ok, true, `expected ${JSON.stringify(v)} to be valid`);
    if (r.ok && r.value) assert.equal(r.value.hasParking, v);
  }
  // Omitted (undefined on the wire) coerces to null.
  const payload: Partial<LinkPageLocation> = { ...validLocation() };
  delete payload.hasParking;
  const r = validateLocation(payload);
  assert.equal(r.ok, true);
  if (r.ok && r.value) assert.equal(r.value.hasParking, null);
});

test('validateLocation rejects non-boolean hasParking', () => {
  const r = validateLocation({ ...validLocation(), hasParking: 'yes' });
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.reason, 'location_parking_invalid');
});

/* -------------------------------------------------------------------------- *
 *  Button colour + effect — owner directive 2026-12-26.
 *  Shape-only validation: colour has no entitlement gate; effect's tier
 *  gate lives at the route layer, not the validator.
 * -------------------------------------------------------------------------- */

test('validateButtonColor accepts null (clear override)', () => {
  const r = validateButtonColor(null);
  assert.equal(r.ok, true);
  if (r.ok) assert.equal(r.value, null);
});

test('validateButtonColor accepts a known token', () => {
  const r = validateButtonColor('emerald');
  assert.equal(r.ok, true);
  if (r.ok) assert.equal(r.value, 'emerald');
});

test('validateButtonColor rejects an unknown token', () => {
  const r = validateButtonColor('neonpurple');
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.reason, 'button_color_invalid');
});

test('validateButtonColor rejects a non-string', () => {
  const r = validateButtonColor(42);
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.reason, 'button_color_invalid');
});

test('validateButtonEffect accepts null (clear override)', () => {
  const r = validateButtonEffect(null);
  assert.equal(r.ok, true);
  if (r.ok) assert.equal(r.value, null);
});

test('validateButtonEffect accepts flat (free)', () => {
  const r = validateButtonEffect('flat');
  assert.equal(r.ok, true);
  if (r.ok) assert.equal(r.value, 'flat');
});

test('validateButtonEffect accepts raised at shape level (tier gated at route)', () => {
  const r = validateButtonEffect('raised');
  assert.equal(r.ok, true);
  if (r.ok) assert.equal(r.value, 'raised');
});

test('validateButtonEffect rejects an unknown token', () => {
  const r = validateButtonEffect('wobble');
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.reason, 'button_effect_invalid');
});

/* ---- validateFeaturedLinkId (Featured Link, 2026-12-28) ---- */

test('validateFeaturedLinkId null/undefined/empty string all clear to null', () => {
  for (const raw of [null, undefined, ''] as const) {
    const r = validateFeaturedLinkId(raw);
    assert.equal(r.ok, true);
    if (r.ok) assert.equal(r.value, null);
  }
});

test('validateFeaturedLinkId accepts a plausible store-generated id', () => {
  const r = validateFeaturedLinkId('lk_k2x8z3q1abcd');
  assert.equal(r.ok, true);
  if (r.ok) assert.equal(r.value, 'lk_k2x8z3q1abcd');
});

test('validateFeaturedLinkId trims whitespace before shape check', () => {
  const r = validateFeaturedLinkId('   lk_abc   ');
  assert.equal(r.ok, true);
  if (r.ok) assert.equal(r.value, 'lk_abc');
});

test('validateFeaturedLinkId rejects non-string types', () => {
  for (const raw of [42, true, {}, []] as const) {
    const r = validateFeaturedLinkId(raw);
    assert.equal(r.ok, false);
    if (!r.ok) assert.equal(r.reason, 'featured_link_id_invalid');
  }
});

test('validateFeaturedLinkId rejects characters outside the safe set', () => {
  // Spaces, slashes, quotes, semicolons must all be rejected — the id
  // lands in storage and in logs, so keeping the set tight is defence
  // in depth.
  for (const raw of ['lk id', 'lk/id', 'lk"id', 'lk;id', 'lk<id>', '../id']) {
    const r = validateFeaturedLinkId(raw);
    assert.equal(r.ok, false, `expected reject for ${JSON.stringify(raw)}`);
    if (!r.ok) assert.equal(r.reason, 'featured_link_id_invalid');
  }
});

test('validateFeaturedLinkId rejects an id longer than the 80-char cap', () => {
  const tooLong = 'a'.repeat(81);
  const r = validateFeaturedLinkId(tooLong);
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.reason, 'featured_link_id_invalid');
});

/* ---------------------------------------------------------------------- *
 *  Product Showcase + Social Footer validators (owner directive 2026-12-30)
 * ---------------------------------------------------------------------- */

test('validateProductShowcase accepts null / undefined (field absent)', () => {
  assert.deepEqual(validateProductShowcase(null), { ok: true, value: null });
  assert.deepEqual(validateProductShowcase(undefined), { ok: true, value: null });
});

test('validateProductShowcase accepts a well-formed showcase + dedups ids', () => {
  const r = validateProductShowcase({
    enabled: true,
    style: 'carousel',
    productIds: ['prod_a', 'prod_b', 'prod_a', 'prod_c'],
  });
  assert.equal(r.ok, true);
  if (r.ok && r.value) {
    assert.deepEqual(r.value.productIds, ['prod_a', 'prod_b', 'prod_c']);
    assert.equal(r.value.style, 'carousel');
    assert.equal(r.value.enabled, true);
  }
});

test('validateProductShowcase caps at 24 ids', () => {
  const ids = Array.from({ length: 30 }, (_, i) => `p_${i}`);
  const r = validateProductShowcase({ enabled: true, style: 'grid', productIds: ids });
  assert.equal(r.ok, true);
  if (r.ok && r.value) assert.equal(r.value.productIds.length, 24);
});

test('validateProductShowcase rejects unknown style', () => {
  const r = validateProductShowcase({ enabled: true, style: 'list', productIds: [] });
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.reason, 'product_showcase_style_invalid');
});

test('validateProductShowcase rejects ids with forbidden characters', () => {
  const r = validateProductShowcase({ enabled: true, style: 'grid', productIds: ['a b'] });
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.reason, 'product_showcase_id_invalid');
});

test('validateSocialFooter accepts null/undefined (field absent)', () => {
  assert.deepEqual(validateSocialFooter(null), { ok: true, value: null });
  assert.deepEqual(validateSocialFooter(undefined), { ok: true, value: null });
});

test('validateSocialFooter accepts a valid payload and preserves order', () => {
  const r = validateSocialFooter({
    enabled: true,
    heading: 'Elsewhere',
    items: [
      { id: 's1', platform: 'instagram', url: 'https://instagram.com/me', enabled: true, order: 1 },
      { id: 's2', platform: 'website', url: 'https://me.example', enabled: true, order: 0 },
    ],
  });
  assert.equal(r.ok, true);
  if (r.ok && r.value) {
    assert.equal(r.value.items[0]!.platform, 'website');
    assert.equal(r.value.items[1]!.platform, 'instagram');
  }
});

test('validateSocialFooter normalises a raw WhatsApp phone to https://wa.me/<digits>', () => {
  const r = validateSocialFooter({
    enabled: true,
    heading: null,
    items: [
      { id: 'w', platform: 'whatsapp', url: '+62 812-3456-7890', enabled: true, order: 0 },
    ],
  });
  assert.equal(r.ok, true);
  if (r.ok && r.value) {
    assert.equal(r.value.items[0]!.url, 'https://wa.me/6281234567890');
  }
});

test('validateSocialFooter rejects an http:// URL for a non-localhost host', () => {
  const r = validateSocialFooter({
    enabled: true,
    heading: null,
    items: [
      { id: 'x', platform: 'instagram', url: 'http://instagram.com/me', enabled: true, order: 0 },
    ],
  });
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.reason, 'social_url_scheme_not_allowed');
});

test('validateSocialFooter rejects an unknown platform', () => {
  const r = validateSocialFooter({
    enabled: true,
    heading: null,
    items: [
      { id: 'q', platform: 'myspace', url: 'https://myspace.com/me', enabled: true, order: 0 },
    ],
  });
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.reason, 'social_platform_unknown');
});
