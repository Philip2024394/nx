import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildProductShareMessage,
  buildShopShareMessage,
  productShareTitle,
  shopShareTitle,
} from './messages.ts';

describe('share/messages', () => {
  it('shop message matches owner-directive wording', () => {
    const out = buildShopShareMessage({ shopName: "Alex's Shop", url: 'https://nex.app/alex' });
    assert.equal(out, "Take a look at Alex's Shop on NEX: https://nex.app/alex");
  });

  it('product message matches owner-directive wording with em-dash', () => {
    const out = buildProductShareMessage({
      productName: 'Red Hammer',
      shopName: 'HammerEx',
      url: 'https://nex.app/hammerex/p/prod_1',
    });
    assert.equal(out, 'I found this on HammerEx on NEX: Red Hammer \u2014 https://nex.app/hammerex/p/prod_1');
  });

  it('titles are short and recognisable', () => {
    assert.equal(shopShareTitle('Alex'), 'Alex on NEX');
    assert.equal(productShareTitle('Red Hammer'), 'Red Hammer on NEX');
  });
});
