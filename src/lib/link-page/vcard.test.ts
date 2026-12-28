import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildLinkPageVCard, vcardFilename } from './vcard.ts';
import type { LinkPage, LinkEntry } from './types.ts';

function basePage(overrides: Partial<LinkPage> = {}): LinkPage {
  return {
    id: 'page1',
    ownerUserId: 'owner1',
    publishedSlug: 'ada',
    displayName: 'Ada Lovelace',
    intro: null,
    description: null,
    locationLabel: null,
    avatarOverride: null,
    theme: { id: 'minimal', tierRequired: 'free' },
    links: [],
    published: true,
    publishedAt: null,
    unpublishedAt: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  } as LinkPage;
}

function makeLink(partial: Partial<LinkEntry> & { title: string; url: string; category: LinkEntry['category']; order: number }): LinkEntry {
  return {
    id: 'l' + partial.order,
    enabled: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...partial,
  } as LinkEntry;
}

test('vCard contains required RFC 6350 envelope and FN', () => {
  const page = basePage();
  const v = buildLinkPageVCard(page, { origin: 'https://nx.app', avatarUrl: null });
  assert.ok(v.startsWith('BEGIN:VCARD\r\nVERSION:3.0'), 'must start with envelope');
  assert.ok(v.includes('\r\nFN:Ada Lovelace\r\n'), 'must include FN');
  assert.ok(v.includes('\r\nN:Ada Lovelace;;;;\r\n'), 'must include N');
  assert.ok(v.endsWith('END:VCARD\r\n'), 'must end with END:VCARD + CRLF');
});

test('vCard includes PUBLISHED Link Page URL when published', () => {
  const page = basePage({ publishedSlug: 'ada' });
  const v = buildLinkPageVCard(page, { origin: 'https://nx.app', avatarUrl: null });
  assert.ok(v.includes('URL;TYPE=NEX Link Page:https://nx.app/link/ada'));
});

test('vCard omits Link Page URL when never published', () => {
  const page = basePage({ publishedSlug: null });
  const v = buildLinkPageVCard(page, { origin: 'https://nx.app', avatarUrl: null });
  assert.ok(!v.includes('URL;TYPE=NEX Link Page:'));
});

test('vCard includes PHOTO as URI when avatar provided', () => {
  const page = basePage();
  const v = buildLinkPageVCard(page, { origin: 'https://nx.app', avatarUrl: 'https://cdn/avatar.jpg' });
  assert.ok(v.includes('PHOTO;VALUE=URI:https://cdn/avatar.jpg'));
});

test('vCard converts mailto: link to EMAIL', () => {
  const page = basePage({
    links: [makeLink({ title: 'Email', url: 'mailto:ada@example.com', category: 'contact', order: 0 })],
  });
  const v = buildLinkPageVCard(page, { origin: 'https://nx.app', avatarUrl: null });
  assert.ok(v.includes('EMAIL;TYPE=INTERNET:ada@example.com'));
});

test('vCard converts tel: link to TEL with cleaned digits', () => {
  const page = basePage({
    links: [makeLink({ title: 'Call', url: 'tel:+44 20 7946 0958', category: 'contact', order: 0 })],
  });
  const v = buildLinkPageVCard(page, { origin: 'https://nx.app', avatarUrl: null });
  assert.ok(v.includes('TEL;TYPE=CELL,VOICE:+442079460958'));
});

test('vCard treats bare email in contact category as EMAIL', () => {
  const page = basePage({
    links: [makeLink({ title: 'Email', url: 'ada@example.com', category: 'contact', order: 0 })],
  });
  const v = buildLinkPageVCard(page, { origin: 'https://nx.app', avatarUrl: null });
  assert.ok(v.includes('EMAIL;TYPE=INTERNET:ada@example.com'));
});

test('vCard escapes semicolons, commas, backslashes, newlines', () => {
  const page = basePage({
    displayName: 'Ada, Countess; Lovelace\\Byron',
    description: 'Line1\nLine2',
  });
  const v = buildLinkPageVCard(page, { origin: 'https://nx.app', avatarUrl: null });
  assert.ok(v.includes('FN:Ada\\, Countess\\; Lovelace\\\\Byron'));
  // description collapses to one line via sanitise, then escapes stay no-op (no raw \n)
  assert.ok(v.includes('NOTE:Line1 Line2'));
});

test('vCard omits disabled links and sorts by order', () => {
  const page = basePage({
    links: [
      makeLink({ title: 'Second', url: 'https://b.example', category: 'website', order: 2 }),
      makeLink({ title: 'Hidden', url: 'https://h.example', category: 'website', order: 1, enabled: false }),
      makeLink({ title: 'First', url: 'https://a.example', category: 'website', order: 0 }),
    ],
  });
  const v = buildLinkPageVCard(page, { origin: 'https://nx.app', avatarUrl: null });
  const firstPos = v.indexOf('https://a.example');
  const secondPos = v.indexOf('https://b.example');
  assert.ok(firstPos > 0 && secondPos > 0 && firstPos < secondPos, 'first link appears before second');
  assert.ok(!v.includes('https://h.example'), 'disabled link must not appear');
});

test('vCard sanitises CR/LF out of display name to prevent injection', () => {
  const page = basePage({ displayName: 'Ada\r\nFN:Injected' });
  const v = buildLinkPageVCard(page, { origin: 'https://nx.app', avatarUrl: null });
  // Count FN lines — must be exactly one.
  const count = (v.match(/\r\nFN:/g) ?? []).length;
  assert.equal(count, 1, 'exactly one FN line (no injected FN)');
});

test('vCard folds long lines at <=75 bytes per line', () => {
  const page = basePage({
    description: 'x'.repeat(300),
  });
  const v = buildLinkPageVCard(page, { origin: 'https://nx.app', avatarUrl: null });
  for (const line of v.split('\r\n')) {
    const bytes = new TextEncoder().encode(line).length;
    assert.ok(bytes <= 75, `line exceeded 75 bytes: ${bytes}`);
  }
});

test('vcardFilename uses slug when available', () => {
  assert.equal(vcardFilename(basePage({ publishedSlug: 'ada' })), 'ada.vcf');
});

test('vcardFilename falls back to display-name slug when unpublished', () => {
  const name = vcardFilename(basePage({ publishedSlug: null, displayName: 'Ada Lovelace' }));
  assert.equal(name, 'ada-lovelace.vcf');
});

test('vcardFilename handles emoji display name without crash', () => {
  const name = vcardFilename(basePage({ publishedSlug: null, displayName: '🚀 Rocket' }));
  // Should strip non-ASCII and emit a safe filename.
  assert.ok(/^[-a-z0-9]+\.vcf$/.test(name) || name === 'nex-contact.vcf', `unexpected: ${name}`);
});
