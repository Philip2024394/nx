import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildLinkPageQrPng,
  buildLinkPageQrSvg,
  canonicalLinkPageUrl,
  qrFilename,
  validateSlugForQr,
} from './qr.ts';

/* ------------------------------------------------------------------ *
 * canonicalLinkPageUrl — shape tests
 * ------------------------------------------------------------------ */

test('canonicalLinkPageUrl composes origin + /link/<slug>', () => {
  const u = canonicalLinkPageUrl({ origin: 'https://nx.app', slug: 'ada' });
  assert.equal(u, 'https://nx.app/link/ada');
});

test('canonicalLinkPageUrl strips trailing slash on origin', () => {
  const u = canonicalLinkPageUrl({ origin: 'https://nx.app//', slug: 'ada' });
  assert.equal(u, 'https://nx.app/link/ada');
});

test('canonicalLinkPageUrl percent-encodes unsafe slug characters', () => {
  // validateSlugForQr would reject these, but canonicalLinkPageUrl is a
  // pure URL composer — it defensively percent-encodes.
  const u = canonicalLinkPageUrl({ origin: 'https://nx.app', slug: 'a b' });
  assert.equal(u, 'https://nx.app/link/a%20b');
});

/* ------------------------------------------------------------------ *
 * validateSlugForQr — accept/reject rules
 * ------------------------------------------------------------------ */

test('validateSlugForQr accepts an ordinary slug', () => {
  assert.equal(validateSlugForQr('ada-lovelace_1'), 'ada-lovelace_1');
});

test('validateSlugForQr trims whitespace before checking', () => {
  assert.equal(validateSlugForQr('  ada  '), 'ada');
});

test('validateSlugForQr rejects empty / whitespace-only / non-string', () => {
  assert.equal(validateSlugForQr(''), null);
  assert.equal(validateSlugForQr('   '), null);
  assert.equal(validateSlugForQr(null), null);
  assert.equal(validateSlugForQr(undefined), null);
  assert.equal(validateSlugForQr(42 as unknown as string), null);
});

test('validateSlugForQr rejects slugs with disallowed characters', () => {
  assert.equal(validateSlugForQr('bad/slash'), null);
  assert.equal(validateSlugForQr('bad space'), null);
  assert.equal(validateSlugForQr('bad%encoded'), null);
  assert.equal(validateSlugForQr('bad.dot'), null);
});

test('validateSlugForQr rejects slugs starting with a separator', () => {
  assert.equal(validateSlugForQr('-nope'), null);
  assert.equal(validateSlugForQr('_nope'), null);
});

test('validateSlugForQr rejects slugs longer than the 48-char cap', () => {
  const tooLong = 'a'.repeat(49);
  assert.equal(validateSlugForQr(tooLong), null);
});

/* ------------------------------------------------------------------ *
 * buildLinkPageQrSvg — public contract
 * ------------------------------------------------------------------ */

test('buildLinkPageQrSvg returns an SVG string encoding the canonical URL', async () => {
  const r = await buildLinkPageQrSvg({ origin: 'https://nx.app', slug: 'ada' });
  assert.equal(r.url, 'https://nx.app/link/ada');
  assert.ok(r.svg.startsWith('<svg'), 'svg must begin with <svg>');
  assert.ok(r.svg.trimEnd().endsWith('</svg>'), 'svg must end with </svg>');
  // The SVG contains the expected paint tokens from our fixed options.
  assert.ok(r.svg.includes('#000000') || r.svg.includes('#111111'));
});

test('buildLinkPageQrSvg rejects an invalid slug with a stable error code', async () => {
  await assert.rejects(
    buildLinkPageQrSvg({ origin: 'https://nx.app', slug: 'bad slug' }),
    (err: unknown) => err instanceof Error && err.message === 'qr_invalid_slug',
  );
});

test('buildLinkPageQrSvg rejects empty slug', async () => {
  await assert.rejects(
    buildLinkPageQrSvg({ origin: 'https://nx.app', slug: '' }),
    /qr_invalid_slug/,
  );
});

/* ------------------------------------------------------------------ *
 * buildLinkPageQrPng — public contract
 * ------------------------------------------------------------------ */

test('buildLinkPageQrPng returns a valid PNG buffer', async () => {
  const r = await buildLinkPageQrPng({ origin: 'https://nx.app', slug: 'ada' });
  assert.equal(r.url, 'https://nx.app/link/ada');
  assert.ok(Buffer.isBuffer(r.png), 'result must be a Buffer');
  // PNG magic header: 89 50 4E 47 0D 0A 1A 0A.
  assert.deepEqual(
    Array.from(r.png.slice(0, 8)),
    [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
    'buffer must begin with the PNG magic header',
  );
  // Sanity check that we actually painted a 512px image (file size scales
  // roughly with payload; a 29-module QR at 512px is always >500 bytes).
  assert.ok(r.png.length > 500, `png too small: ${r.png.length}`);
});

test('buildLinkPageQrPng rejects an invalid slug', async () => {
  await assert.rejects(
    buildLinkPageQrPng({ origin: 'https://nx.app', slug: 'bad slug' }),
    /qr_invalid_slug/,
  );
});

/* ------------------------------------------------------------------ *
 * qrFilename
 * ------------------------------------------------------------------ */

test('qrFilename produces nex-link-<slug>.<ext>', () => {
  assert.equal(qrFilename('ada', 'png'), 'nex-link-ada.png');
  assert.equal(qrFilename('ada', 'svg'), 'nex-link-ada.svg');
});

test('qrFilename strips path-unsafe characters', () => {
  assert.equal(qrFilename('a/b\\c', 'png'), 'nex-link-abc.png');
});

test('qrFilename falls back to "link" on fully-invalid input', () => {
  assert.equal(qrFilename('///', 'png'), 'nex-link-link.png');
});
