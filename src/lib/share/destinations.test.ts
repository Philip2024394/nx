import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  canUseNativeShare,
  facebookPlan,
  instagramPlan,
  tiktokPlan,
  whatsAppPlan,
} from './destinations.ts';

const intent = {
  url: 'https://nex.app/alex/p/prod_1',
  text: 'I found this on Alex on NEX: Red Hammer — https://nex.app/alex/p/prod_1',
  title: 'Red Hammer on NEX',
};

describe('share/destinations', () => {
  it('whatsAppPlan produces an api.whatsapp.com link with the text prefilled', () => {
    const plan = whatsAppPlan(intent);
    assert.equal(plan.mode, 'open');
    if (plan.mode !== 'open') throw new Error('unreachable');
    assert.match(plan.href, /^https:\/\/api\.whatsapp\.com\/send\?text=/);
    const text = decodeURIComponent(plan.href.split('text=')[1]!);
    assert.equal(text, intent.text);
  });

  it('facebookPlan produces a sharer.php link with the URL only', () => {
    const plan = facebookPlan(intent);
    assert.equal(plan.mode, 'open');
    if (plan.mode !== 'open') throw new Error('unreachable');
    assert.match(plan.href, /^https:\/\/www\.facebook\.com\/sharer\/sharer\.php\?u=/);
    const u = decodeURIComponent(plan.href.split('u=')[1]!);
    assert.equal(u, intent.url);
  });

  it('instagramPlan falls back to copy with instruction', () => {
    const plan = instagramPlan(intent);
    assert.equal(plan.mode, 'copy');
    if (plan.mode !== 'copy') throw new Error('unreachable');
    assert.match(plan.instruction, /Instagram/);
  });

  it('tiktokPlan falls back to copy with instruction', () => {
    const plan = tiktokPlan(intent);
    assert.equal(plan.mode, 'copy');
    if (plan.mode !== 'copy') throw new Error('unreachable');
    assert.match(plan.instruction, /TikTok/);
  });

  it('canUseNativeShare returns false in Node (no navigator)', () => {
    assert.equal(canUseNativeShare(), false);
  });
});
