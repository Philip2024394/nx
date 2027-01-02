/**
 * footerVisibility — audited YES/NO table.
 *
 * Every row here mirrors the owner-approved classification table
 * (sealed 2027-01-01). Regressions in `shouldShowFooter` fail here,
 * which is the guardrail against "new NX route silently shipped
 * without footer" and "public surface silently inherited footer".
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { shouldShowFooter } from './footerVisibility.ts';

type Row = [path: string, expected: boolean, note?: string];

const TABLE: Row[] = [
  // ─── YES ───────────────────────────────────────────────────────
  ['/nex-directory', true],
  ['/me', true],
  ['/me/account', true],
  ['/me/vault', true],
  ['/me/security', true],
  ['/me/shop', true],
  ['/me/shop/settings', true],
  ['/me/sponsorship', true],
  ['/me/payment-accounts', true],
  ['/me/status', true],
  ['/me/link-page', true],
  ['/inbox', true],
  ['/packages', true],
  ['/billing', true],
  ['/offers', true],
  ['/promo', true],
  ['/support', true],
  ['/find-friends', true],
  ['/invite', true],
  ['/how-nex-works', true],
  ['/terms', true],
  ['/privacy', true],
  ['/legal/subscription-terms', true],
  ['/legal/cancellation', true],
  ['/legal/payment-billing', true],
  ['/legal/refund', true],
  ['/hire/svc_123', true],
  ['/my-hires', true],
  ['/my-hires/order_1', true],
  ['/work-orders/wo_1', true],
  ['/shop/stats', true],
  ['/creator', true, 'Creator Hire discovery surface (owner ON)'],
  ['/call-centre', true, 'Hub only'],
  ['/live/how-it-works', true],
  ['/live/notifications', true],
  ['/link-page/sample', true],
  ['/link-page/sample-1', true],
  ['/link-page/sample-2/chat/settings', true, 'Sample-2 carve-out'],
  ['/link-page/sample-2/menu', true, 'Sample-2 carve-out'],
  ['/nex-city', true, 'NEX City hero'],
  ['/nex-city/districts', true, 'NEX City Shopping Districts'],
  ['/nex-city/aerial', true, 'NEX City aerial map'],
  ['/nex-city/district/construction', true, 'District destination'],
  ['/nex-city/shop/biz_1', true, 'NEX City shop adapter'],
  ['/nex-city/retail', true, 'Commercial destination: Shop Retail'],
  ['/nex-city/find-local', true, 'Commercial destination: Find Local'],
  ['/nex-city/wholesale', true, 'Commercial destination: Wholesale & Bulk'],
  ['/nex-city/source', true, 'Commercial destination: Source & Dropship'],
  ['/socials', true, 'NEX Socials — home (four-intent entry)'],
  ['/socials/onboarding', true, 'NEX Socials — 1-minute onboarding'],
  ['/socials/invitations', true, 'NEX Socials — invitation inbox'],
  ['/profile', true, 'My Profile — three-tab surface (Profile/Socials/Shop)'],

  // ─── NO ────────────────────────────────────────────────────────
  ['/', false, 'Home launcher — outside chassis group'],
  ['/checkout', false],
  ['/checkout/basic', false],
  ['/checkout/success', false],
  ['/checkout/cancel', false],
  ['/claim', false],
  ['/welcome', false],
  ['/install', false, 'Onboarding guide (owner OFF)'],
  ['/dev', false, 'Dev playgrounds (owner OFF)'],
  ['/dev/status-playground', false],
  ['/live', false, 'Feed — snap feed + product rail'],
  ['/chat/conv_123', false, 'Open thread — composer'],
  ['/call-centre/voice', false],
  ['/call-centre/video', false],
  ['/call-centre/camera', false],
  ['/link-page/sample-2', false, 'Sample-2 public hub'],
  ['/link-page/sample-2/products', false],
  ['/link-page/sample-2/products/espresso', false],
  ['/link-page/sample-2/cart', false],
  ['/link-page/sample-2/chat', false, 'Sample-2 open thread'],
  ['/link-page/sample-2/signin', false],
  ['/link-page/sample-2/owner', false, 'Sample-isolated admin (owner OFF)'],
  ['/link-page/sample-2/owner/contacts', false],
  ['/socials/discover', false, 'Floating-profile universe owns full viewport'],
  ['/socials/discover/', false, 'Floating-profile universe (trailing slash)'],

  // Public creator pages — unknown first segment → default OFF
  ['/mira-maker', false, 'Public creator page'],
  ['/mira-maker/live', false, 'Public creator live'],
  ['/NX-200001', false],

  // Empty / degenerate
  ['', false],
];

test('shouldShowFooter honours the owner-approved YES/NO table', () => {
  for (const [pathname, expected, note] of TABLE) {
    const actual = shouldShowFooter(pathname);
    assert.equal(
      actual,
      expected,
      `shouldShowFooter(${JSON.stringify(pathname)}) expected ${expected}` +
        (note ? ` — ${note}` : ''),
    );
  }
});

test('shouldShowFooter tolerates null/undefined', () => {
  assert.equal(shouldShowFooter(null), false);
  assert.equal(shouldShowFooter(undefined), false);
});

test('shouldShowFooter unknown first segment stays OFF (no silent drift)', () => {
  // The guardrail: a future NX route added without registering here
  // must NOT silently inherit the footer.
  assert.equal(shouldShowFooter('/some-future-route'), false);
  assert.equal(shouldShowFooter('/some-future-route/sub'), false);
});
