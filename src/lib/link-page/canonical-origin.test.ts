import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  getLinkPageCanonicalOrigin,
  NEX_LINK_PAGE_PRODUCTION_ORIGIN,
} from './canonical-origin.ts';

test('production default is https://nexapp.id (sealed 2026-12-28)', () => {
  assert.equal(NEX_LINK_PAGE_PRODUCTION_ORIGIN, 'https://nexapp.id');
});

test('NODE_ENV=production with no env returns the sealed canonical origin', () => {
  const origin = getLinkPageCanonicalOrigin({ NODE_ENV: 'production' });
  assert.equal(origin, 'https://nexapp.id');
});

test('non-production + no env returns a local dev origin (never the production domain)', () => {
  const dev = getLinkPageCanonicalOrigin({ NODE_ENV: 'development' });
  const test = getLinkPageCanonicalOrigin({ NODE_ENV: 'test' });
  assert.equal(dev, 'http://localhost:3000');
  assert.equal(test, 'http://localhost:3000');
  assert.notEqual(dev, 'https://nexapp.id');
  assert.notEqual(test, 'https://nexapp.id');
});

test('NEX_PUBLIC_BASE_URL overrides the default for any NODE_ENV', () => {
  const o = getLinkPageCanonicalOrigin({
    NEX_PUBLIC_BASE_URL: 'https://preview.nexapp.id',
    NODE_ENV: 'production',
  });
  assert.equal(o, 'https://preview.nexapp.id');
});

test('env value has its path / query / hash stripped (origin-only)', () => {
  const o = getLinkPageCanonicalOrigin({
    NEX_PUBLIC_BASE_URL: 'https://nexapp.id/link/foo?bar#baz',
    NODE_ENV: 'production',
  });
  assert.equal(o, 'https://nexapp.id');
});

test('malformed env value falls through to the compile-time default (NEVER to request state)', () => {
  const bad = getLinkPageCanonicalOrigin({
    NEX_PUBLIC_BASE_URL: 'not a url',
    NODE_ENV: 'production',
  });
  assert.equal(bad, 'https://nexapp.id');

  const javascriptScheme = getLinkPageCanonicalOrigin({
    NEX_PUBLIC_BASE_URL: 'javascript:alert(1)',
    NODE_ENV: 'production',
  });
  assert.equal(javascriptScheme, 'https://nexapp.id');

  const emptyString = getLinkPageCanonicalOrigin({
    NEX_PUBLIC_BASE_URL: '   ',
    NODE_ENV: 'production',
  });
  assert.equal(emptyString, 'https://nexapp.id');
});

test('whitespace is trimmed before URL parsing', () => {
  const o = getLinkPageCanonicalOrigin({
    NEX_PUBLIC_BASE_URL: '  https://nexapp.id  ',
    NODE_ENV: 'production',
  });
  assert.equal(o, 'https://nexapp.id');
});

test('resolver is pure — it never reads `process.env` when an explicit env is passed', () => {
  // Shadow process.env.NEX_PUBLIC_BASE_URL with a poisoned value; the
  // resolver must ignore it because we pass an explicit env object.
  const prev = process.env.NEX_PUBLIC_BASE_URL;
  try {
    process.env.NEX_PUBLIC_BASE_URL = 'https://evil.example';
    const o = getLinkPageCanonicalOrigin({
      NEX_PUBLIC_BASE_URL: 'https://nexapp.id',
      NODE_ENV: 'production',
    });
    assert.equal(o, 'https://nexapp.id');
  } finally {
    if (prev === undefined) delete process.env.NEX_PUBLIC_BASE_URL;
    else process.env.NEX_PUBLIC_BASE_URL = prev;
  }
});
