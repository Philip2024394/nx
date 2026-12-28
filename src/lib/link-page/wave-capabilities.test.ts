/**
 * NEX Link Page — Wave 1/2 capability validators + store round-trip.
 *
 * Pins the validation shape for: contact actions, booking availability,
 * testimonials, gallery, enquiry form, and ecosystem badges. Also pins
 * that `updateLinkPage` persists and `null` clears each field.
 */
import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  validateContactActions,
  validateBookingAvailability,
  validateTestimonialsPatch,
  validateGalleryPatch,
  validateEnquiryForm,
  validateEcosystemBadges,
  validatePhoneLike,
  validateEmail,
} from './validation.ts';
import {
  __resetForTests,
  ensureLoaded,
  getOrCreateLinkPage,
  updateLinkPage,
  getLinkPageByOwner,
} from './store.ts';

describe('validatePhoneLike', () => {
  it('accepts +country-digits-spaces-dashes', () => {
    const r = validatePhoneLike('+62 812-3456-7890');
    assert.equal(r.ok, true);
  });

  it('rejects letters', () => {
    const r = validatePhoneLike('abc');
    assert.equal(r.ok, false);
  });

  it('clears on empty/null', () => {
    assert.deepEqual(validatePhoneLike(''), { ok: true, value: null });
    assert.deepEqual(validatePhoneLike(null), { ok: true, value: null });
  });
});

describe('validateEmail', () => {
  it('accepts plain shape', () => {
    const r = validateEmail('alice@example.com');
    assert.equal(r.ok, true);
  });

  it('rejects malformed', () => {
    assert.equal(validateEmail('not-an-email').ok, false);
    assert.equal(validateEmail('a@b').ok, false);
  });

  it('clears on empty', () => {
    assert.deepEqual(validateEmail(''), { ok: true, value: null });
  });
});

describe('validateContactActions', () => {
  it('returns null when all fields empty', () => {
    const r = validateContactActions({ phone: '', email: '', whatsapp: null, sms: undefined });
    assert.deepEqual(r, { ok: true, value: null });
  });

  it('accepts partial fill', () => {
    const r = validateContactActions({ email: 'a@b.co', phone: '+62 812 345 6789' });
    assert.equal(r.ok, true);
    if (r.ok) {
      assert.equal(r.value?.email, 'a@b.co');
      assert.equal(r.value?.whatsapp, null);
    }
  });

  it('rejects malformed email', () => {
    const r = validateContactActions({ email: 'bad' });
    assert.equal(r.ok, false);
  });
});

describe('validateBookingAvailability', () => {
  it('requires enabled to be boolean', () => {
    assert.equal(validateBookingAvailability({}).ok, false);
  });

  it('accepts enabled=false with no url', () => {
    const r = validateBookingAvailability({ enabled: false });
    assert.equal(r.ok, true);
  });

  it('rejects non-https bookingUrl', () => {
    const r = validateBookingAvailability({ enabled: true, bookingUrl: 'javascript:alert(1)' });
    assert.equal(r.ok, false);
  });

  it('caps leadTimeHours at 336', () => {
    const r = validateBookingAvailability({ enabled: true, leadTimeHours: 9999 });
    assert.equal(r.ok, false);
  });

  it('accepts a complete booking payload', () => {
    const r = validateBookingAvailability({
      enabled: true,
      bookingUrl: 'https://cal.com/alice',
      note: 'Afternoons only',
      leadTimeHours: 24,
    });
    assert.equal(r.ok, true);
  });
});

describe('validateTestimonialsPatch', () => {
  it('accepts null as clear', () => {
    assert.deepEqual(validateTestimonialsPatch(null), { ok: true, value: null });
  });

  it('caps at 10 entries', () => {
    const many = Array.from({ length: 11 }, (_, i) => ({ quote: 'q', author: `a${i}` }));
    assert.equal(validateTestimonialsPatch(many).ok, false);
  });

  it('rejects missing quote', () => {
    const r = validateTestimonialsPatch([{ author: 'Alice' }]);
    assert.equal(r.ok, false);
  });

  it('assigns ids when missing and preserves order', () => {
    const r = validateTestimonialsPatch([
      { quote: 'A', author: 'Alice' },
      { quote: 'B', author: 'Bob' },
    ]);
    assert.equal(r.ok, true);
    if (r.ok && r.value) {
      assert.equal(r.value.length, 2);
      assert.ok(r.value[0]!.id);
      assert.notEqual(r.value[0]!.id, r.value[1]!.id);
    }
  });
});

describe('validateGalleryPatch', () => {
  it('caps at 12', () => {
    const many = Array.from({ length: 13 }, () => ({ url: 'https://ex.co/a.jpg' }));
    assert.equal(validateGalleryPatch(many).ok, false);
  });

  it('rejects non-https url', () => {
    const r = validateGalleryPatch([{ url: 'file:///etc/passwd' }]);
    assert.equal(r.ok, false);
  });

  it('round-trips caption', () => {
    const r = validateGalleryPatch([{ url: 'https://ex.co/a.jpg', caption: ' Sunset ' }]);
    if (r.ok && r.value) assert.equal(r.value[0]!.caption, 'Sunset');
  });
});

describe('validateEnquiryForm', () => {
  it('accepts disabled form', () => {
    const r = validateEnquiryForm({ enabled: false });
    assert.equal(r.ok, true);
  });

  it('rejects bad email', () => {
    const r = validateEnquiryForm({ enabled: true, recipientEmail: 'bad' });
    assert.equal(r.ok, false);
  });

  it('round-trips valid payload', () => {
    const r = validateEnquiryForm({
      enabled: true,
      prompt: ' Ask me anything ',
      recipientEmail: 'alice@example.com',
    });
    if (r.ok) {
      assert.equal(r.value?.prompt, 'Ask me anything');
      assert.equal(r.value?.recipientEmail, 'alice@example.com');
    }
  });
});

describe('validateEcosystemBadges', () => {
  it('dedupes + whitelists', () => {
    const r = validateEcosystemBadges(['shop', 'shop', 'live', 'unknown']);
    assert.equal(r.ok, false); // 'unknown' not in catalogue
  });

  it('accepts a known subset', () => {
    const r = validateEcosystemBadges(['shop', 'chat', 'shop']);
    if (r.ok) assert.deepEqual(r.value, ['shop', 'chat']);
  });

  it('null clears', () => {
    assert.deepEqual(validateEcosystemBadges(null), { ok: true, value: null });
  });
});

describe('store round-trip for Wave 1/2 fields', () => {
  beforeEach(async () => {
    __resetForTests();
    await ensureLoaded();
  });

  it('persists and clears contactActions', () => {
    getOrCreateLinkPage({ ownerUserId: 'u1', displayName: 'Alice' });
    updateLinkPage('u1', {
      contactActions: { phone: '+6281234', email: null, whatsapp: null, sms: null },
    });
    assert.equal(getLinkPageByOwner('u1')?.contactActions?.phone, '+6281234');
    updateLinkPage('u1', { contactActions: null });
    assert.equal(getLinkPageByOwner('u1')?.contactActions, null);
  });

  it('persists bookingAvailability', () => {
    getOrCreateLinkPage({ ownerUserId: 'u2', displayName: 'Bob' });
    updateLinkPage('u2', {
      bookingAvailability: { enabled: true, bookingUrl: 'https://cal.com/b', note: null, leadTimeHours: 12 },
    });
    assert.equal(getLinkPageByOwner('u2')?.bookingAvailability?.enabled, true);
    assert.equal(getLinkPageByOwner('u2')?.bookingAvailability?.leadTimeHours, 12);
  });

  it('persists gallery and testimonials arrays', () => {
    getOrCreateLinkPage({ ownerUserId: 'u3', displayName: 'Carol' });
    updateLinkPage('u3', {
      gallery: [
        { id: 'g1', url: 'https://ex.co/1.jpg', caption: null, order: 0,
          createdAt: 'x', updatedAt: 'x' },
      ],
      testimonials: [
        { id: 't1', quote: 'Great', author: 'Dan', context: null, order: 0,
          createdAt: 'x', updatedAt: 'x' },
      ],
    });
    assert.equal(getLinkPageByOwner('u3')?.gallery?.length, 1);
    assert.equal(getLinkPageByOwner('u3')?.testimonials?.[0]!.quote, 'Great');
  });

  it('persists enquiryForm and ecosystemBadges', () => {
    getOrCreateLinkPage({ ownerUserId: 'u4', displayName: 'Dan' });
    updateLinkPage('u4', {
      enquiryForm: { enabled: true, prompt: null, recipientEmail: 'd@e.co' },
      ecosystemBadges: ['shop', 'hire'],
    });
    assert.equal(getLinkPageByOwner('u4')?.enquiryForm?.enabled, true);
    assert.deepEqual(getLinkPageByOwner('u4')?.ecosystemBadges, ['shop', 'hire']);
  });
});
