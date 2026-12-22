import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  baseUrl,
  canonicalProductUrl,
  canonicalShopUrl,
  envBaseUrl,
  productPath,
  shopPath,
} from './urls.ts';

describe('share/urls', () => {
  it('envBaseUrl strips trailing slash', () => {
    const prev = process.env.NEX_PUBLIC_BASE_URL;
    process.env.NEX_PUBLIC_BASE_URL = 'https://nex.app/';
    assert.equal(envBaseUrl(), 'https://nex.app');
    process.env.NEX_PUBLIC_BASE_URL = prev;
  });

  it('baseUrl prefers env over explicitOrigin', () => {
    const prev = process.env.NEX_PUBLIC_BASE_URL;
    process.env.NEX_PUBLIC_BASE_URL = 'https://nex.app';
    assert.equal(baseUrl('https://elsewhere.test'), 'https://nex.app');
    process.env.NEX_PUBLIC_BASE_URL = prev;
  });

  it('baseUrl falls back to explicitOrigin when env is absent', () => {
    const prev = process.env.NEX_PUBLIC_BASE_URL;
    delete process.env.NEX_PUBLIC_BASE_URL;
    assert.equal(baseUrl('https://example.com'), 'https://example.com');
    process.env.NEX_PUBLIC_BASE_URL = prev;
  });

  it('shopPath encodes slug', () => {
    assert.equal(shopPath('alex'), '/alex');
    assert.equal(shopPath('hammer ex'), '/hammer%20ex');
  });

  it('productPath embeds product id after /p/', () => {
    assert.equal(productPath('alex', 'prod_123'), '/alex/p/prod_123');
    assert.equal(productPath('alex', 'with space'), '/alex/p/with%20space');
  });

  it('canonicalShopUrl composes env + slug', () => {
    const prev = process.env.NEX_PUBLIC_BASE_URL;
    process.env.NEX_PUBLIC_BASE_URL = 'https://nex.app';
    assert.equal(canonicalShopUrl('alex'), 'https://nex.app/alex');
    process.env.NEX_PUBLIC_BASE_URL = prev;
  });

  it('canonicalProductUrl composes env + slug + id', () => {
    const prev = process.env.NEX_PUBLIC_BASE_URL;
    process.env.NEX_PUBLIC_BASE_URL = 'https://nex.app';
    assert.equal(canonicalProductUrl('alex', 'prod_123'), 'https://nex.app/alex/p/prod_123');
    process.env.NEX_PUBLIC_BASE_URL = prev;
  });
});
