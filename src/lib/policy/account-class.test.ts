import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classifyAccount } from './account-class.ts';
import type { ShopSubscription } from '../types.ts';

const base: ShopSubscription = {
  userId: 'u1',
  planId: 'free',
  market: null,
  status: 'none',
  billingActive: false,
};

test('null subscription → free_personal', () => {
  assert.equal(classifyAccount(null), 'free_personal');
  assert.equal(classifyAccount(undefined), 'free_personal');
});

test('free plan → free_personal regardless of status', () => {
  assert.equal(classifyAccount(base), 'free_personal');
  assert.equal(classifyAccount({ ...base, status: 'active', billingActive: true }), 'free_personal');
});

test('paid plan with inactive status → free_personal', () => {
  const s: ShopSubscription = { ...base, planId: 'uk_monthly', status: 'none', billingActive: false };
  assert.equal(classifyAccount(s), 'free_personal');
});

test('paid plan with active status but billing off → free_personal', () => {
  const s: ShopSubscription = { ...base, planId: 'uk_monthly', status: 'active', billingActive: false };
  assert.equal(classifyAccount(s), 'free_personal');
});

test('paid plan + active + billingActive → paid_shop', () => {
  const uk: ShopSubscription = { ...base, planId: 'uk_monthly', market: 'UK', status: 'active', billingActive: true };
  const asia: ShopSubscription = { ...base, planId: 'asia_monthly', market: 'ASIA', status: 'active', billingActive: true };
  assert.equal(classifyAccount(uk), 'paid_shop');
  assert.equal(classifyAccount(asia), 'paid_shop');
});

test('paid plan + expired → free_personal (no grace period in this layer)', () => {
  const s: ShopSubscription = { ...base, planId: 'uk_monthly', status: 'expired', billingActive: true };
  assert.equal(classifyAccount(s), 'free_personal');
});

test('paid plan + cancelled → free_personal', () => {
  const s: ShopSubscription = { ...base, planId: 'uk_monthly', status: 'cancelled', billingActive: true };
  assert.equal(classifyAccount(s), 'free_personal');
});
