import { test } from 'node:test';
import assert from 'node:assert/strict';
import { predicateFromGrants } from './entitlement-reader-pure.ts';

const base = (cap: string, overrides: Record<string, unknown> = {}) => ({
  capability_code: cap as 'link_page_pro' | 'link_page_business' | 'link_page_creator' | 'vault',
  state: 'active' as const,
  active_until: null as string | null,
  ...overrides,
});

test('predicateFromGrants: active + no expiry → granted', () => {
  const p = predicateFromGrants([base('link_page_pro')]);
  assert.equal(p('link_page_pro'), true);
  assert.equal(p('link_page_business'), false);
});

test('predicateFromGrants: active + future expiry → granted', () => {
  const inFuture = new Date(Date.now() + 86_400_000).toISOString();
  const p = predicateFromGrants([base('link_page_pro', { active_until: inFuture })]);
  assert.equal(p('link_page_pro'), true);
});

test('predicateFromGrants: expired → denied', () => {
  const past = new Date(Date.now() - 86_400_000).toISOString();
  const p = predicateFromGrants([base('link_page_pro', { active_until: past })]);
  assert.equal(p('link_page_pro'), false);
});

test('predicateFromGrants: revoked state → denied', () => {
  const p = predicateFromGrants([base('link_page_pro', { state: 'revoked' })]);
  assert.equal(p('link_page_pro'), false);
});

test('predicateFromGrants: grace state honoured', () => {
  const p = predicateFromGrants([base('link_page_pro', { state: 'grace' })]);
  assert.equal(p('link_page_pro'), true);
});

test('predicateFromGrants: multiple grants', () => {
  const p = predicateFromGrants([
    base('link_page_pro'),
    base('link_page_business'),
    base('vault'),
  ]);
  assert.equal(p('link_page_pro'), true);
  assert.equal(p('link_page_business'), true);
  assert.equal(p('vault'), true);
  assert.equal(p('link_page_creator'), false);
});
