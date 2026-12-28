import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  __resetForTests,
  appendLink,
  computeLinkPageStats,
  deleteLink,
  getLinkPageByOwner,
  getOrCreateLinkPage,
  getPublishedLinkPageBySlug,
  publishLinkPage,
  recordLinkPageEvent,
  reorderLinks,
  unpublishLinkPage,
  updateLink,
  updateLinkPage,
} from './store.ts';

function fresh() {
  __resetForTests();
}

test('getOrCreateLinkPage is idempotent per owner', () => {
  fresh();
  const a = getOrCreateLinkPage({ ownerUserId: 'u1', displayName: 'Phil' });
  const b = getOrCreateLinkPage({ ownerUserId: 'u1', displayName: 'Phil' });
  assert.equal(a.id, b.id);
  assert.equal(getLinkPageByOwner('u1')?.id, a.id);
});

test('appendLink renumbers order from 0', () => {
  fresh();
  getOrCreateLinkPage({ ownerUserId: 'u1', displayName: 'Phil' });
  const a = appendLink('u1', { title: 'A', url: 'https://a', category: 'website' })!;
  const b = appendLink('u1', { title: 'B', url: 'https://b', category: 'social' })!;
  assert.equal(a.order, 0);
  assert.equal(b.order, 1);
});

test('reorderLinks respects supplied order and renumbers', () => {
  fresh();
  getOrCreateLinkPage({ ownerUserId: 'u1', displayName: 'Phil' });
  const a = appendLink('u1', { title: 'A', url: 'https://a', category: 'website' })!;
  const b = appendLink('u1', { title: 'B', url: 'https://b', category: 'social' })!;
  const c = appendLink('u1', { title: 'C', url: 'https://c', category: 'other' })!;
  const ordered = reorderLinks('u1', [c.id, a.id, b.id])!;
  assert.deepEqual(ordered.map((l) => l.id), [c.id, a.id, b.id]);
  assert.deepEqual(ordered.map((l) => l.order), [0, 1, 2]);
});

test('reorderLinks keeps missing ids at the tail', () => {
  fresh();
  getOrCreateLinkPage({ ownerUserId: 'u1', displayName: 'Phil' });
  const a = appendLink('u1', { title: 'A', url: 'https://a', category: 'website' })!;
  const b = appendLink('u1', { title: 'B', url: 'https://b', category: 'social' })!;
  const c = appendLink('u1', { title: 'C', url: 'https://c', category: 'other' })!;
  const ordered = reorderLinks('u1', [c.id])!;
  assert.deepEqual(ordered.map((l) => l.id), [c.id, a.id, b.id]);
});

test('deleteLink removes and renumbers', () => {
  fresh();
  getOrCreateLinkPage({ ownerUserId: 'u1', displayName: 'Phil' });
  const a = appendLink('u1', { title: 'A', url: 'https://a', category: 'website' })!;
  const b = appendLink('u1', { title: 'B', url: 'https://b', category: 'social' })!;
  const c = appendLink('u1', { title: 'C', url: 'https://c', category: 'other' })!;
  assert.ok(deleteLink('u1', b.id));
  const page = getLinkPageByOwner('u1')!;
  assert.deepEqual(page.links.map((l) => l.id), [a.id, c.id]);
  assert.deepEqual(page.links.map((l) => l.order), [0, 1]);
});

test('updateLinkPage patches only supplied fields', () => {
  fresh();
  getOrCreateLinkPage({ ownerUserId: 'u1', displayName: 'Phil' });
  const page = updateLinkPage('u1', { intro: 'hi', themeId: 'dark' })!;
  assert.equal(page.intro, 'hi');
  assert.equal(page.theme.id, 'dark');
  assert.equal(page.displayName, 'Phil');
});

test('updateLinkPage stores primaryLocation and allows clearing with null', () => {
  fresh();
  getOrCreateLinkPage({ ownerUserId: 'u1', displayName: 'Phil' });
  const withLoc = updateLinkPage('u1', {
    primaryLocation: {
      lat: -8.5069,
      lng: 115.2625,
      label: 'Warung Lily',
      address: 'Jl. Raya Ubud 12, Ubud, Bali',
      description: null,
      addressVisibility: 'full',
      hours: null,
      hasParking: null,
      enabled: true,
    },
  })!;
  assert.equal(withLoc.primaryLocation?.label, 'Warung Lily');
  assert.equal(withLoc.primaryLocation?.lat, -8.5069);

  const cleared = updateLinkPage('u1', { primaryLocation: null })!;
  assert.equal(cleared.primaryLocation, null);
});

test('updateLinkPage leaves primaryLocation untouched when patch omits the field', () => {
  fresh();
  getOrCreateLinkPage({ ownerUserId: 'u1', displayName: 'Phil' });
  updateLinkPage('u1', {
    primaryLocation: {
      lat: 0, lng: 0, label: 'X', address: null, description: null,
      addressVisibility: 'full', hours: null, hasParking: null, enabled: false,
    },
  });
  const patched = updateLinkPage('u1', { intro: 'hi' })!;
  assert.equal(patched.primaryLocation?.label, 'X');
});

test('updateLink accepts enabled=false', () => {
  fresh();
  getOrCreateLinkPage({ ownerUserId: 'u1', displayName: 'Phil' });
  const a = appendLink('u1', { title: 'A', url: 'https://a', category: 'website' })!;
  const updated = updateLink('u1', a.id, { enabled: false })!;
  assert.equal(updated.enabled, false);
});

// Owner directive 2026-12-26 (Option A): per-link solid colour.
test('appendLink persists per-link color when supplied', () => {
  fresh();
  getOrCreateLinkPage({ ownerUserId: 'u1', displayName: 'Phil' });
  const a = appendLink('u1', {
    title: 'A', url: 'https://a', category: 'website', color: 'emerald',
  })!;
  assert.equal(a.color, 'emerald');
  assert.equal(getLinkPageByOwner('u1')?.links[0]?.color, 'emerald');
});

test('appendLink leaves color absent when not supplied (cascade to page/theme)', () => {
  fresh();
  getOrCreateLinkPage({ ownerUserId: 'u1', displayName: 'Phil' });
  const a = appendLink('u1', { title: 'A', url: 'https://a', category: 'website' })!;
  assert.equal(a.color, undefined);
});

test('updateLink sets per-link color and can clear to null', () => {
  fresh();
  getOrCreateLinkPage({ ownerUserId: 'u1', displayName: 'Phil' });
  const a = appendLink('u1', { title: 'A', url: 'https://a', category: 'website' })!;
  const withColor = updateLink('u1', a.id, { color: 'rose' })!;
  assert.equal(withColor.color, 'rose');
  const cleared = updateLink('u1', a.id, { color: null })!;
  assert.equal(cleared.color, null);
});

test('publishLinkPage captures slug and makes page resolvable', () => {
  fresh();
  getOrCreateLinkPage({ ownerUserId: 'u1', displayName: 'Phil' });
  publishLinkPage('u1', 'phil');
  assert.equal(getPublishedLinkPageBySlug('phil')?.ownerUserId, 'u1');
});

test('republish under a new slug releases the old slug', () => {
  fresh();
  getOrCreateLinkPage({ ownerUserId: 'u1', displayName: 'Phil' });
  publishLinkPage('u1', 'phil');
  publishLinkPage('u1', 'philip');
  assert.equal(getPublishedLinkPageBySlug('phil'), null);
  assert.equal(getPublishedLinkPageBySlug('philip')?.ownerUserId, 'u1');
});

test('unpublish removes slug from public lookup', () => {
  fresh();
  getOrCreateLinkPage({ ownerUserId: 'u1', displayName: 'Phil' });
  publishLinkPage('u1', 'phil');
  unpublishLinkPage('u1');
  assert.equal(getPublishedLinkPageBySlug('phil'), null);
});

test('computeLinkPageStats aggregates views + clicks + unique viewers', () => {
  fresh();
  const page = getOrCreateLinkPage({ ownerUserId: 'u1', displayName: 'Phil' });
  const a = appendLink('u1', { title: 'A', url: 'https://a', category: 'website' })!;
  recordLinkPageEvent({ pageId: page.id, ownerUserId: 'u1', kind: 'pageview', linkId: null, viewerUserId: 'v1' });
  recordLinkPageEvent({ pageId: page.id, ownerUserId: 'u1', kind: 'pageview', linkId: null, viewerUserId: 'v1' });
  recordLinkPageEvent({ pageId: page.id, ownerUserId: 'u1', kind: 'pageview', linkId: null, viewerUserId: 'v2' });
  recordLinkPageEvent({ pageId: page.id, ownerUserId: 'u1', kind: 'click',    linkId: a.id, viewerUserId: 'v2' });
  const stats = computeLinkPageStats('u1')!;
  assert.equal(stats.totalViews, 3);
  assert.equal(stats.uniqueViewers, 2);
  assert.equal(stats.totalClicks, 1);
  assert.deepEqual(stats.perLink, [{ linkId: a.id, clicks: 1 }]);
});

/* ---- Featured Link (2026-12-28) ---- */

test('updateLinkPage persists featuredLinkId and clears with null', () => {
  fresh();
  getOrCreateLinkPage({ ownerUserId: 'u1', displayName: 'Phil' });
  const a = appendLink('u1', { title: 'A', url: 'https://a', category: 'website' })!;
  appendLink('u1', { title: 'B', url: 'https://b', category: 'social' });

  // Default — no featured link.
  const page0 = getLinkPageByOwner('u1')!;
  assert.equal(page0.featuredLinkId ?? null, null);

  // Set featured.
  const page1 = updateLinkPage('u1', { featuredLinkId: a.id })!;
  assert.equal(page1.featuredLinkId, a.id);

  // Clear featured.
  const page2 = updateLinkPage('u1', { featuredLinkId: null })!;
  assert.equal(page2.featuredLinkId, null);
});

test('updateLinkPage leaves featuredLinkId untouched when patch omits the field', () => {
  fresh();
  getOrCreateLinkPage({ ownerUserId: 'u1', displayName: 'Phil' });
  const a = appendLink('u1', { title: 'A', url: 'https://a', category: 'website' })!;
  updateLinkPage('u1', { featuredLinkId: a.id });
  const patched = updateLinkPage('u1', { intro: 'hi' })!;
  assert.equal(patched.featuredLinkId, a.id);
});

test('deleteLink auto-clears featuredLinkId when the featured link is removed', () => {
  fresh();
  getOrCreateLinkPage({ ownerUserId: 'u1', displayName: 'Phil' });
  const a = appendLink('u1', { title: 'A', url: 'https://a', category: 'website' })!;
  const b = appendLink('u1', { title: 'B', url: 'https://b', category: 'social' })!;
  updateLinkPage('u1', { featuredLinkId: a.id });

  assert.ok(deleteLink('u1', a.id));
  const page = getLinkPageByOwner('u1')!;
  assert.equal(page.featuredLinkId, null, 'dangling reference must be cleared');
  assert.deepEqual(page.links.map((l) => l.id), [b.id]);
});

test('deleteLink does NOT clear featuredLinkId when a different link is removed', () => {
  fresh();
  getOrCreateLinkPage({ ownerUserId: 'u1', displayName: 'Phil' });
  const a = appendLink('u1', { title: 'A', url: 'https://a', category: 'website' })!;
  const b = appendLink('u1', { title: 'B', url: 'https://b', category: 'social' })!;
  updateLinkPage('u1', { featuredLinkId: a.id });

  assert.ok(deleteLink('u1', b.id));
  const page = getLinkPageByOwner('u1')!;
  assert.equal(page.featuredLinkId, a.id, 'unrelated delete must not disturb featured');
});

test('featuredLinkId survives disable (link.enabled=false)', () => {
  // Disabling a link is reversible; the featured pointer is preserved so
  // re-enabling restores the featured surface. Public renderer gates on
  // enabled at render time.
  fresh();
  getOrCreateLinkPage({ ownerUserId: 'u1', displayName: 'Phil' });
  const a = appendLink('u1', { title: 'A', url: 'https://a', category: 'website' })!;
  updateLinkPage('u1', { featuredLinkId: a.id });
  updateLink('u1', a.id, { enabled: false });
  const page = getLinkPageByOwner('u1')!;
  assert.equal(page.featuredLinkId, a.id);
  assert.equal(page.links[0]!.enabled, false);
});

test('featured state is per-owner — one owner cannot affect another', () => {
  fresh();
  getOrCreateLinkPage({ ownerUserId: 'u1', displayName: 'Phil' });
  getOrCreateLinkPage({ ownerUserId: 'u2', displayName: 'Pat' });
  const a1 = appendLink('u1', { title: 'A1', url: 'https://a1', category: 'website' })!;
  const a2 = appendLink('u2', { title: 'A2', url: 'https://a2', category: 'website' })!;
  updateLinkPage('u1', { featuredLinkId: a1.id });
  updateLinkPage('u2', { featuredLinkId: a2.id });
  // Deleting a1 under u1 must NOT clear u2's featured pointer.
  deleteLink('u1', a1.id);
  assert.equal(getLinkPageByOwner('u1')!.featuredLinkId, null);
  assert.equal(getLinkPageByOwner('u2')!.featuredLinkId, a2.id);
});
