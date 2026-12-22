import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { QrRenderNotice, qrUrlSize } from './qr.ts';

describe('share/qr', () => {
  it('qrUrlSize reports bytes within the recommended budget for short URLs', () => {
    const r = qrUrlSize('https://nex.app/alex');
    assert.equal(r.bytes, 'https://nex.app/alex'.length);
    assert.equal(r.recommendedMaxBytes, 200);
    assert.equal(r.withinBudget, true);
  });

  it('qrUrlSize flags oversize URLs', () => {
    const long = 'https://nex.app/alex?q=' + 'x'.repeat(250);
    const r = qrUrlSize(long);
    assert.equal(r.withinBudget, false);
    assert.ok(r.bytes > r.recommendedMaxBytes);
  });

  it('QrRenderNotice explains the deploy-time dependency honestly', () => {
    assert.match(QrRenderNotice.title, /Scan or copy/);
    assert.match(QrRenderNotice.body, /qrcode library/);
  });
});
