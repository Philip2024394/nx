/**
 * NEX Link Page — ecosystem badge resolver tests.
 *
 * Pins the sealed catalogue so a future catalogue edit either updates
 * this file deliberately or breaks visibly. Also pins that URL
 * composition goes through the canonical origin resolver — a badge must
 * never encode a per-request host.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  LINK_PAGE_ECOSYSTEM_BADGES,
  getEcosystemBadgeDescriptor,
  resolveEcosystemBadgeUrl,
  resolveEcosystemBadges,
} from './ecosystem.ts';

describe('ecosystem badges catalogue', () => {
  it('ships exactly the 5 sealed ids', () => {
    const ids = LINK_PAGE_ECOSYSTEM_BADGES.map((b) => b.id).sort();
    assert.deepEqual(ids, ['chat', 'creator', 'hire', 'live', 'shop']);
  });

  it('descriptor lookup returns null for unknown id', () => {
    assert.equal(getEcosystemBadgeDescriptor('nope' as never), null);
  });
});

describe('resolveEcosystemBadgeUrl', () => {
  it('composes canonical URL with slug', () => {
    const url = resolveEcosystemBadgeUrl('shop', 'alice', 'https://nexapp.id');
    assert.equal(url, 'https://nexapp.id/shop/alice');
  });

  it('returns null when slug missing', () => {
    assert.equal(resolveEcosystemBadgeUrl('shop', null, 'https://nexapp.id'), null);
    assert.equal(resolveEcosystemBadgeUrl('shop', '   ', 'https://nexapp.id'), null);
  });

  it('percent-encodes slug', () => {
    const url = resolveEcosystemBadgeUrl('chat', 'alice bob', 'https://nexapp.id');
    assert.equal(url, 'https://nexapp.id/chat/alice%20bob');
  });

  it('returns null for unknown id', () => {
    assert.equal(
      resolveEcosystemBadgeUrl('nope' as never, 'alice', 'https://nexapp.id'),
      null,
    );
  });
});

describe('resolveEcosystemBadges', () => {
  it('deduplicates preserving first occurrence order', () => {
    const out = resolveEcosystemBadges(['shop', 'chat', 'shop', 'hire']);
    assert.deepEqual(out, ['shop', 'chat', 'hire']);
  });

  it('filters unknown ids defensively', () => {
    const out = resolveEcosystemBadges(['shop', 'unknown' as never, 'live']);
    assert.deepEqual(out, ['shop', 'live']);
  });

  it('returns empty for null/undefined', () => {
    assert.deepEqual(resolveEcosystemBadges(null), []);
    assert.deepEqual(resolveEcosystemBadges(undefined), []);
  });
});
