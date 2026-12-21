/**
 * Catalogue invariants — guard against silent drift.
 *
 * Every entry must be well-formed: unique code, non-empty name, grants
 * at least one capability, pricing fields consistent with `kind`, and
 * the Stripe price env var follows our NEX_STRIPE_PRICE_* convention.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  PACKAGES,
  packageByCode,
  availablePackages,
  formatPackagePrice,
} from './catalog.ts';
import { CAPABILITIES } from './capabilities.ts';

test('every package code is unique', () => {
  const codes = PACKAGES.map((p) => p.code);
  assert.equal(new Set(codes).size, codes.length);
});

test('every package has a non-empty name and tagline', () => {
  for (const p of PACKAGES) {
    assert.ok(p.name.length > 0, `missing name for ${p.code}`);
    assert.ok(p.disclosure.tagline.length > 0, `missing tagline for ${p.code}`);
  }
});

test('every package grants at least one known capability', () => {
  const known = new Set<string>(Object.values(CAPABILITIES));
  for (const p of PACKAGES) {
    assert.ok(p.grants.length > 0, `no grants on ${p.code}`);
    for (const g of p.grants) {
      assert.ok(known.has(g), `unknown capability ${g} on ${p.code}`);
    }
  }
});

test('kind/billingPeriod/renewalCopy are consistent', () => {
  for (const p of PACKAGES) {
    if (p.kind === 'recurring') {
      assert.notEqual(p.billingPeriod, 'none', `recurring ${p.code} must have a billing period`);
      assert.ok(p.disclosure.renewalCopy.length > 0, `recurring ${p.code} missing renewal copy`);
    } else {
      assert.equal(p.billingPeriod, 'none', `one-time ${p.code} must have billingPeriod='none'`);
      assert.equal(p.disclosure.renewalCopy, '', `one-time ${p.code} must have empty renewal copy`);
    }
  }
});

test('stripePriceEnv follows NEX_STRIPE_PRICE_* convention', () => {
  for (const p of PACKAGES) {
    assert.match(p.stripePriceEnv, /^NEX_STRIPE_PRICE_[A-Z0-9_]+$/);
  }
});

test('packageByCode / availablePackages behave', () => {
  const sample = PACKAGES[0];
  assert.ok(sample, 'catalogue is non-empty');
  assert.equal(packageByCode(sample.code)?.code, sample.code);
  assert.equal(packageByCode('does-not-exist'), null);
  for (const p of availablePackages()) {
    assert.equal(p.available, true);
  }
});

test('formatPackagePrice emits the correct currency symbol', () => {
  const gbp = PACKAGES.find((p) => p.currency === 'GBP');
  const eur = PACKAGES.find((p) => p.currency === 'EUR');
  const usd = PACKAGES.find((p) => p.currency === 'USD');
  if (gbp) assert.match(formatPackagePrice(gbp), /^£/);
  if (eur) assert.match(formatPackagePrice(eur), /^€/);
  if (usd) assert.match(formatPackagePrice(usd), /^\$/);
});
