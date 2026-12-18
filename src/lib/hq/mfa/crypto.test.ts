import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { encrypt, decrypt, fixedKeyProvider, secureEquals } from './crypto.ts';

const K1 = randomBytes(32);
const K2 = randomBytes(32);
const P1 = fixedKeyProvider({ 1: K1 }, 1);
const P12 = fixedKeyProvider({ 1: K1, 2: K2 }, 2);

test('roundtrip under current KEK', () => {
  const env = encrypt('TOTPSECRETBASE32XYZ', P1);
  assert.equal(env.v, 1);
  assert.equal(decrypt(env, P1), 'TOTPSECRETBASE32XYZ');
});

test('ciphertexts differ across encryptions (random IV)', () => {
  const a = encrypt('same', P1);
  const b = encrypt('same', P1);
  assert.notEqual(a.ct, b.ct);
  assert.notEqual(a.iv, b.iv);
});

test('decryption fails for tampered ciphertext', () => {
  const env = encrypt('hello', P1);
  // Flip one bit of ct
  const bad = Buffer.from(env.ct, 'base64');
  bad[0] = bad[0]! ^ 0xff;
  const tampered = { ...env, ct: bad.toString('base64') };
  assert.throws(() => decrypt(tampered, P1));
});

test('decryption fails for tampered auth tag', () => {
  const env = encrypt('hello', P1);
  const bad = Buffer.from(env.tag, 'base64');
  bad[0] = bad[0]! ^ 0xff;
  const tampered = { ...env, tag: bad.toString('base64') };
  assert.throws(() => decrypt(tampered, P1));
});

test('decryption fails when KEK version is unknown', () => {
  const env = encrypt('hello', P1);
  // Provider P12 knows versions 1 and 2, but what if we claim v=99?
  const fake = { ...env, v: 99 };
  assert.throws(() => decrypt(fake, P12));
});

test('rotation: old envelope still decrypts, new envelope uses new version', () => {
  // Encrypt under v1-only provider
  const oldEnv = encrypt('old-secret', P1);
  // Switch to P12 (which has both keys, current=2)
  assert.equal(decrypt(oldEnv, P12), 'old-secret'); // old still works
  const newEnv = encrypt('new-secret', P12);
  assert.equal(newEnv.v, 2);
  assert.equal(decrypt(newEnv, P12), 'new-secret');
});

test('wrong-length KEK rejected', () => {
  const badProv = fixedKeyProvider({ 1: randomBytes(16) }, 1);
  assert.throws(() => encrypt('x', badProv));
});

test('secureEquals is correct', () => {
  assert.equal(secureEquals('abc', 'abc'), true);
  assert.equal(secureEquals('abc', 'abcd'), false);
  assert.equal(secureEquals('abc', 'abd'), false);
  assert.equal(secureEquals('', ''), true);
});
