import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PACKAGES, packageByCode } from '../billing/catalog.ts';

test('Link Page packages are present and all gated available:false', () => {
  for (const code of ['link_page_creator_monthly', 'link_page_business_monthly', 'link_page_pro_monthly']) {
    const pkg = packageByCode(code);
    assert.ok(pkg, `${code} must be registered`);
    assert.equal(pkg?.available, false, `${code} must default to available:false`);
    assert.equal(pkg?.kind, 'recurring');
    assert.equal(pkg?.billingPeriod, 'month');
  }
});

test('Link Page SKUs use env-indirected Stripe price ids (no hardcoded price_*)', () => {
  const codes = ['link_page_creator_monthly', 'link_page_business_monthly', 'link_page_pro_monthly'];
  for (const code of codes) {
    const pkg = packageByCode(code)!;
    assert.match(pkg.stripePriceEnv, /^NEX_STRIPE_PRICE_LINK_PAGE_/);
    assert.ok(!pkg.stripePriceEnv.startsWith('price_'), 'stripePriceEnv must be an env var name, never a raw price id');
  }
});

test('higher Link Page tiers imply lower tier capabilities', () => {
  const biz = packageByCode('link_page_business_monthly')!;
  const pro = packageByCode('link_page_pro_monthly')!;
  assert.ok(biz.grants.includes('link_page_creator'), 'Business must include Creator');
  assert.ok(pro.grants.includes('link_page_business'), 'Pro must include Business');
  assert.ok(pro.grants.includes('link_page_creator'), 'Pro must include Creator');
});

test('All Link Page catalogue entries carry disclosures (policy version, renewal copy)', () => {
  const codes = ['link_page_creator_monthly', 'link_page_business_monthly', 'link_page_pro_monthly'];
  for (const code of codes) {
    const pkg = packageByCode(code)!;
    assert.ok(pkg.disclosure.policyVersion.length > 0);
    assert.ok(pkg.disclosure.renewalCopy.length > 0);
    assert.ok(pkg.disclosure.bullets.length >= 2);
  }
});

test('catalog has not accidentally made any Link Page SKU available:true', () => {
  const linkPagePkgs = PACKAGES.filter((p) => p.code.startsWith('link_page_'));
  assert.equal(linkPagePkgs.length, 3);
  for (const p of linkPagePkgs) assert.equal(p.available, false);
});
