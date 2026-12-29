/**
 * Unit tests for the envelope codecs used by the free-tier chat relay.
 *
 * Runs under `node --experimental-strip-types --test`. The WebCrypto
 * SubtleCrypto surface is present in Node ≥ 20 under `globalThis.crypto`,
 * so AesGcmCodec exercises the same code path the browser will run.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  AesGcmCodec,
  IdentityCodec,
  generateAesGcmKey,
} from './relay-crypto.ts';

test('IdentityCodec round-trips a UTF-8 string', async () => {
  const codec = new IdentityCodec();
  const pt = 'hello 👋 — "quoted" / emoji';
  const ct = await codec.encode(pt);
  // IdentityCodec is base64 of the raw UTF-8 bytes — it is NOT
  // confidentiality. Assert it is at least different from plaintext so
  // a casual observer doesn't mistake it for cleartext.
  assert.notEqual(ct, pt);
  const roundtrip = await codec.decode(ct);
  assert.equal(roundtrip, pt);
});

test('AesGcmCodec round-trips a UTF-8 string', async () => {
  const codec = new AesGcmCodec(generateAesGcmKey());
  const pt = 'the quick brown 🦊 jumps over the lazy 🐶';
  const ct = await codec.encode(pt);
  // Different IV each call → different ciphertext for the same plaintext.
  const ct2 = await codec.encode(pt);
  assert.notEqual(ct, ct2);
  assert.notEqual(ct, pt);
  const roundtrip = await codec.decode(ct);
  assert.equal(roundtrip, pt);
});

test('AesGcmCodec tamper-detects a modified ciphertext', async () => {
  const codec = new AesGcmCodec(generateAesGcmKey());
  const ct = await codec.encode('sensitive payload');
  // Flip one byte somewhere past the IV.
  const buf = Buffer.from(ct, 'base64');
  buf[buf.length - 1] = buf[buf.length - 1]! ^ 0xff;
  const tampered = buf.toString('base64');
  await assert.rejects(() => codec.decode(tampered));
});

test('AesGcmCodec rejects a short frame', async () => {
  const codec = new AesGcmCodec(generateAesGcmKey());
  await assert.rejects(() => codec.decode('AAAA'));
});

test('AesGcmCodec rejects a key that is not 32 bytes', () => {
  assert.throws(() => new AesGcmCodec({ raw: new Uint8Array(16) }));
});

test('Two AesGcmCodec instances with the same key interoperate', async () => {
  const key = generateAesGcmKey();
  const sender = new AesGcmCodec(key);
  const recipient = new AesGcmCodec({ raw: key.raw.slice() });
  const pt = 'between-devices payload';
  const ct = await sender.encode(pt);
  assert.equal(await recipient.decode(ct), pt);
});

test('Two AesGcmCodec instances with different keys do NOT interoperate', async () => {
  const sender = new AesGcmCodec(generateAesGcmKey());
  const recipient = new AesGcmCodec(generateAesGcmKey());
  const ct = await sender.encode('leak test');
  await assert.rejects(() => recipient.decode(ct));
});
