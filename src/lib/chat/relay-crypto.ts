/**
 * NX free-tier envelope codec.
 *
 * The free-tier relay passes OPAQUE envelopes between devices — the
 * server never decrypts. This module owns that opacity on the client
 * side. It defines the `EnvelopeCodec` interface and two concrete
 * implementations:
 *
 *   • `IdentityCodec`   — dev-only, base64 wrap of plaintext. Not
 *                         confidential. Used in local dev where there
 *                         is no key exchange yet.
 *
 *   • `AesGcmCodec`     — AES-256-GCM via WebCrypto with a per-
 *                         conversation key stored in the device
 *                         keystore. Keys are generated on first use
 *                         by the party that initiates the conversation
 *                         and are handed to the other party through a
 *                         future key-exchange flow (X3DH / sealed-
 *                         sender, out of scope for this module). Until
 *                         that flow exists, AesGcmCodec is still useful
 *                         because the server still cannot read the
 *                         payload if a key IS already present (import,
 *                         paired devices, prior paid-sync).
 *
 * The chat router picks a codec per conversation; the relay transport
 * only speaks ciphertext.
 */

export interface EnvelopeCodec {
  readonly kind: 'identity' | 'aes-gcm';
  encode(plaintext: string): Promise<string>;
  decode(ciphertext: string): Promise<string>;
}

// ── IdentityCodec (dev-only) ─────────────────────────────────────────

const enc = new TextEncoder();
const dec = new TextDecoder();

function b64(bytes: Uint8Array): string {
  if (typeof btoa === 'function') {
    let s = '';
    for (const b of bytes) s += String.fromCharCode(b);
    return btoa(s);
  }
  // Node fallback (unit tests)
  return Buffer.from(bytes).toString('base64');
}

function unb64(s: string): Uint8Array {
  if (typeof atob === 'function') {
    const bin = atob(s);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  return new Uint8Array(Buffer.from(s, 'base64'));
}

export class IdentityCodec implements EnvelopeCodec {
  readonly kind = 'identity' as const;
  constructor() {
    // D-II gate 9: no plaintext fallback in production. IdentityCodec is
    // dev-only (base64 wrap, not confidential). Refuse construction when
    // NODE_ENV is 'production' so a mis-wiring in the chat router cannot
    // silently downgrade an encrypted channel to plaintext.
    if (typeof process !== 'undefined' && process.env?.NODE_ENV === 'production') {
      throw new Error('identity_codec_disabled_in_production');
    }
  }
  async encode(plaintext: string): Promise<string> {
    return b64(enc.encode(plaintext));
  }
  async decode(ciphertext: string): Promise<string> {
    return dec.decode(unb64(ciphertext));
  }
}

// ── AesGcmCodec ──────────────────────────────────────────────────────

/**
 * Key-material format on disk / in transit:
 *   {"alg":"A256GCM","k":"<base64url-raw-32-bytes>"}
 *
 * Wire frame for AES-GCM ciphertext:
 *   base64url( <iv:12 bytes> || <ciphertext+tag> )
 */
export interface AesGcmKey {
  raw: Uint8Array; // 32 bytes
}

export function generateAesGcmKey(): AesGcmKey {
  const raw = new Uint8Array(32);
  if (typeof crypto !== 'undefined' && 'getRandomValues' in crypto) {
    crypto.getRandomValues(raw);
  } else {
    // Node test fallback
    const nodeCrypto = require('node:crypto') as typeof import('node:crypto');
    const b = nodeCrypto.randomBytes(32);
    for (let i = 0; i < 32; i++) raw[i] = b[i]!;
  }
  return { raw };
}

async function importKey(key: AesGcmKey): Promise<CryptoKey> {
  // Clone into a fresh ArrayBuffer to satisfy BufferSource typing
  // regardless of the Uint8Array backing's generic parameter.
  const buf = new ArrayBuffer(key.raw.byteLength);
  new Uint8Array(buf).set(key.raw);
  return crypto.subtle.importKey(
    'raw',
    buf,
    { name: 'AES-GCM' },
    false,
    ['encrypt', 'decrypt'],
  );
}

export class AesGcmCodec implements EnvelopeCodec {
  readonly kind = 'aes-gcm' as const;
  private readonly keyPromise: Promise<CryptoKey>;

  constructor(key: AesGcmKey) {
    if (!key || key.raw.byteLength !== 32) {
      throw new Error('aes_gcm_key_must_be_32_bytes');
    }
    this.keyPromise = importKey(key);
  }

  async encode(plaintext: string): Promise<string> {
    const key = await this.keyPromise;
    const iv = new Uint8Array(12);
    crypto.getRandomValues(iv);
    const ptBuf = new ArrayBuffer(enc.encode(plaintext).byteLength);
    new Uint8Array(ptBuf).set(enc.encode(plaintext));
    const ivBuf = new ArrayBuffer(iv.byteLength);
    new Uint8Array(ivBuf).set(iv);
    const ct = new Uint8Array(
      await crypto.subtle.encrypt({ name: 'AES-GCM', iv: ivBuf }, key, ptBuf),
    );
    const frame = new Uint8Array(iv.byteLength + ct.byteLength);
    frame.set(iv, 0);
    frame.set(ct, iv.byteLength);
    return b64(frame);
  }

  async decode(ciphertext: string): Promise<string> {
    const key = await this.keyPromise;
    const frame = unb64(ciphertext);
    if (frame.byteLength < 12 + 16) {
      throw new Error('aes_gcm_frame_too_short');
    }
    const iv = frame.slice(0, 12);
    const ct = frame.slice(12);
    const ivBuf = new ArrayBuffer(iv.byteLength);
    new Uint8Array(ivBuf).set(iv);
    const ctBuf = new ArrayBuffer(ct.byteLength);
    new Uint8Array(ctBuf).set(ct);
    const pt = new Uint8Array(
      await crypto.subtle.decrypt({ name: 'AES-GCM', iv: ivBuf }, key, ctBuf),
    );
    return dec.decode(pt);
  }
}
