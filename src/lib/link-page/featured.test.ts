import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveFeaturedLink } from './featured.ts';
import type { LinkEntry, LinkPage } from './types.ts';

function mk(id: string, enabled = true, order = 0): LinkEntry {
  return {
    id,
    title: `title-${id}`,
    url: `https://example.test/${id}`,
    category: 'website',
    enabled,
    order,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

function pg(featuredLinkId: string | null | undefined): Pick<LinkPage, 'featuredLinkId'> {
  return { featuredLinkId };
}

test('resolveFeaturedLink: no featuredLinkId returns the list untouched', () => {
  const a = mk('a');
  const b = mk('b');
  const out = resolveFeaturedLink(pg(null), [a, b]);
  assert.equal(out.featured, null);
  assert.deepEqual([...out.listLinks], [a, b]);
});

test('resolveFeaturedLink: undefined featuredLinkId (legacy page) returns the list untouched', () => {
  const a = mk('a');
  const out = resolveFeaturedLink(pg(undefined), [a]);
  assert.equal(out.featured, null);
  assert.deepEqual([...out.listLinks], [a]);
});

test('resolveFeaturedLink: empty-string featuredLinkId is treated as unset', () => {
  const a = mk('a');
  const out = resolveFeaturedLink({ featuredLinkId: '' as unknown as string | null }, [a]);
  assert.equal(out.featured, null);
  assert.deepEqual([...out.listLinks], [a]);
});

test('resolveFeaturedLink: valid reference lifts the featured out of the list', () => {
  const a = mk('a');
  const b = mk('b');
  const c = mk('c');
  const out = resolveFeaturedLink(pg('b'), [a, b, c]);
  assert.equal(out.featured?.id, 'b');
  assert.deepEqual([...out.listLinks].map((l) => l.id), ['a', 'c']);
});

test('resolveFeaturedLink: list order of the non-featured links is preserved', () => {
  const a = mk('a');
  const b = mk('b');
  const c = mk('c');
  const d = mk('d');
  // featuring c must leave a, b, d in exactly that relative order.
  const out = resolveFeaturedLink(pg('c'), [a, b, c, d]);
  assert.deepEqual([...out.listLinks].map((l) => l.id), ['a', 'b', 'd']);
});

test('resolveFeaturedLink: dangling reference (link not in visibleLinks) renders no featured', () => {
  // Happens when the featured link is disabled (visibleLinks is filtered)
  // or when a server-authored featuredLinkId has not yet been cleared on
  // this page record.
  const a = mk('a');
  const b = mk('b');
  const out = resolveFeaturedLink(pg('ghost'), [a, b]);
  assert.equal(out.featured, null);
  // Nothing is lifted — the full list renders.
  assert.deepEqual([...out.listLinks].map((l) => l.id), ['a', 'b']);
});

test('resolveFeaturedLink: disabled featured link (absent from visibleLinks) renders no featured', () => {
  // The caller filters visibleLinks to enabled-only. If the featured link
  // was disabled, it will not be in visibleLinks — the resolver treats
  // this exactly like a dangling reference and renders the full list.
  const a = mk('a');
  const disabledFeatured = mk('b', false);
  const visible = [a]; // b filtered out by caller
  const out = resolveFeaturedLink(pg('b'), visible);
  assert.equal(out.featured, null);
  assert.deepEqual([...out.listLinks].map((l) => l.id), ['a']);
  // Silence unused-var lint by referencing disabledFeatured.
  assert.equal(disabledFeatured.enabled, false);
});

test('resolveFeaturedLink: featured-only list produces an empty secondary list', () => {
  const a = mk('a');
  const out = resolveFeaturedLink(pg('a'), [a]);
  assert.equal(out.featured?.id, 'a');
  assert.deepEqual([...out.listLinks], []);
});
