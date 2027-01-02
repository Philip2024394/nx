import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildOfferEnquiryDraft, type OfferLike } from './enquiry.ts';

// Extra fields (distanceKm, productId, etc.) are present on real
// PromoListEntry callers but deliberately NOT in OfferLike — the
// "never leaks coordinates" test relies on the builder being
// *structurally* unable to see them. We mirror that here by using
// an augmented local type so overrides with distanceKm still type.
type SampleOffer = OfferLike & {
  distanceKm?: number;
  shopUserId?: string;
  productId?: string;
  image?: string;
  savedMinor?: number;
  discountEndsAt?: string | null;
  category?: string;
};

function sampleOffer(overrides: Partial<SampleOffer> = {}): SampleOffer {
  return {
    productId: 'prod_1',
    shopUserId: 'shop_1',
    shopName: 'Alex Cafe',
    name: 'Espresso',
    image: 'https://example.invalid/espresso.jpg',
    currency: 'GBP',
    originalPriceMinor: 350,
    discountPct: 20,
    promoPriceMinor: 280,
    savedMinor: 70,
    discountEndsAt: null,
    category: 'Coffee',
    distanceKm: 0.8,
    ...overrides,
  };
}

test('buildOfferEnquiryDraft includes business name and item', () => {
  const body = buildOfferEnquiryDraft(sampleOffer());
  assert.match(body, /Alex Cafe/);
  assert.match(body, /Espresso/);
});

test('buildOfferEnquiryDraft shows promo and original price with discount pct', () => {
  const body = buildOfferEnquiryDraft(sampleOffer());
  assert.match(body, /£2\.80/);
  assert.match(body, /£3\.50/);
  assert.match(body, /-20%/);
});

test('buildOfferEnquiryDraft NEVER leaks coordinates or distance fields', () => {
  // Owner decision A (sealed 2027-01-02): coords must never reach
  // the business. The builder takes a PromoListEntry that contains a
  // `distanceKm`, but the OUTPUT string must not emit it, lat, lng,
  // or any derived coordinate marker.
  const body = buildOfferEnquiryDraft(sampleOffer({ distanceKm: 4.9 }));
  assert.doesNotMatch(body, /\bdistanceKm\b/i);
  assert.doesNotMatch(body, /\b4\.9\b/);
  assert.doesNotMatch(body, /\blat\b/i);
  assert.doesNotMatch(body, /\blng\b/i);
  assert.doesNotMatch(body, /\blatitude\b/i);
  assert.doesNotMatch(body, /\blongitude\b/i);
});

test('buildOfferEnquiryDraft body stays well under the /api/messages 4000 char limit', () => {
  const body = buildOfferEnquiryDraft(
    sampleOffer({
      name: 'X'.repeat(200),
      shopName: 'Y'.repeat(200),
      category: 'Z'.repeat(200),
    }),
  );
  assert.ok(body.length < 1000, `body length ${body.length} should leave room for user edits`);
});

test('buildOfferEnquiryDraft returns a single plain-string message', () => {
  const body = buildOfferEnquiryDraft(sampleOffer());
  assert.equal(typeof body, 'string');
  // The server accepts a simple string body; there should be no JSON
  // object or embedded HTML.
  assert.doesNotMatch(body, /<[^>]+>/);
});
