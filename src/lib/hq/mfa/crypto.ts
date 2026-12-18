/**
 * AES-256-GCM envelope for TOTP secrets.
 *
 * KEK (Key Encryption Key) is identified by a version string. The caller
 * provides a `keyProvider` that returns the raw 32-byte key for a given
 * version. In tests this is a static map; in production it will read
 * from env (`NEX_MFA_KEK_V<N>`). This module never reads env directly
 * so unit tests do not touch global state.
 *
 * Ciphertext envelope shape (not opinionated about transport — can be
 * stored as separate columns or a single JSON blob):
 *
 *   { v: 1, iv: base64, tag: base64, ct: base64 }
 *
 * `v` is the KEK version. Rotation is accomplished by writing new
 * envelopes with incremented `v` and leaving old envelopes alone until a
 * background re-encryption pass completes.
 */
import { randomBytes, createCipheriv, createDecipheriv, timingSafeEqual } from 'node:crypto';

export interface KeyProvider {
  /** Return the 32-byte key for a given version. Throws if unknown. */
  getKey(version: number): Buffer;
  /** The version to use for NEW encryptions. */
  currentVersion(): number;
}

export interface Envelope {
  v: number;
  iv: string;   // base64, 12 bytes
  tag: string;  // base64, 16 bytes
  ct: string;   // base64
}

const IV_LEN = 12;
const TAG_LEN = 16;
const KEY_LEN = 32;

export function encrypt(plaintext: string, provider: KeyProvider): Envelope {
  const v = provider.currentVersion();
  const key = provider.getKey(v);
  if (key.length !== KEY_LEN) throw new Error('mfa.encrypt: KEK must be 32 bytes');

  const iv = randomBytes(IV_LEN);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const ct = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    v,
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    ct: ct.toString('base64'),
  };
}

export function decrypt(env: Envelope, provider: KeyProvider): string {
  const key = provider.getKey(env.v);
  if (key.length !== KEY_LEN) throw new Error('mfa.decrypt: KEK must be 32 bytes');
  const iv = Buffer.from(env.iv, 'base64');
  const tag = Buffer.from(env.tag, 'base64');
  const ct = Buffer.from(env.ct, 'base64');
  if (iv.length !== IV_LEN) throw new Error('mfa.decrypt: bad IV length');
  if (tag.length !== TAG_LEN) throw new Error('mfa.decrypt: bad tag length');

  const decipher = createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  const pt = Buffer.concat([decipher.update(ct), decipher.final()]);
  return pt.toString('utf8');
}

/** Test helper: build a provider from a static version→key map. */
export function fixedKeyProvider(keys: Record<number, Buffer>, current: number): KeyProvider {
  return {
    getKey(version: number): Buffer {
      const k = keys[version];
      if (!k) throw new Error(`mfa.provider: unknown KEK version ${version}`);
      return k;
    },
    currentVersion(): number { return current; },
  };
}

/**
 * Constant-time comparison for two secrets. Prefer this over `===`
 * when verifying a user-supplied TOTP secret-prefix against stored
 * state in future code paths.
 */
export function secureEquals(a: string, b: string): boolean {
  const ba = Buffer.from(a, 'utf8');
  const bb = Buffer.from(b, 'utf8');
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}
