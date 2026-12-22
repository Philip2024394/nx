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

test('updateLink accepts enabled=false', () => {
  fresh();
  getOrCreateLinkPage({ ownerUserId: 'u1', displayName: 'Phil' });
  const a = appendLink('u1', { title: 'A', url: 'https://a', category: 'website' })!;
  const updated = updateLink('u1', a.id, { enabled: false })!;
  assert.equal(updated.enabled, false);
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
