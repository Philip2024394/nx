/**
 * Vault PIN + recovery crypto — SERVER ONLY.
 *
 *  - PBKDF2-HMAC-SHA256
 *  - 310,000 iterations (OWASP 2023+ guidance)
 *  - 32-byte per-record salt via WebCrypto
 *  - Optional server-wide pepper (NEX_VAULT_PIN_PEPPER) appended before
 *    hashing — mitigates DB-only compromise.
 *  - Constant-time comparison via `timingSafeEqual`.
 *
 * No plaintext PIN or recovery code is ever stored, cached, logged, or
 * returned to the client. Hashes are stored as `bytea` in Supabase.
 */
import 'server-only';
import { pbkdf2Sync, randomBytes, timingSafeEqual } from 'node:crypto';

if (typeof window !== 'undefined') {
  throw new Error('server_only_module_imported_in_browser');
}

const PBKDF2_ITERATIONS = 310_000;
const PBKDF2_KEY_LENGTH = 32;
const PBKDF2_SALT_LENGTH = 32;
const PBKDF2_DIGEST = 'sha256';

function pepper(): string {
  return process.env.NEX_VAULT_PIN_PEPPER ?? '';
}

export interface HashedSecret {
  algo: 'pbkdf2-sha256';
  salt: Buffer;
  hash: Buffer;
  iterations: number;
}

/** Hash a PIN (or any secret) with a fresh salt + server-side pepper. */
export function hashSecret(secret: string): HashedSecret {
  const salt = randomBytes(PBKDF2_SALT_LENGTH);
  const material = `${secret}${pepper()}`;
  const hash = pbkdf2Sync(
    material,
    salt,
    PBKDF2_ITERATIONS,
    PBKDF2_KEY_LENGTH,
    PBKDF2_DIGEST
  );
  return { algo: 'pbkdf2-sha256', salt, hash, iterations: PBKDF2_ITERATIONS };
}

/** Constant-time verify of a candidate secret against a stored hash. */
export function verifySecret(
  candidate: string,
  stored: { salt: Buffer; hash: Buffer; iterations: number }
): boolean {
  const material = `${candidate}${pepper()}`;
  const candHash = pbkdf2Sync(
    material,
    stored.salt,
    stored.iterations,
    stored.hash.length,
    PBKDF2_DIGEST
  );
  if (candHash.length !== stored.hash.length) return false;
  try {
    return timingSafeEqual(candHash, stored.hash);
  } catch {
    return false;
  }
}

/** Generate a 12-char recovery code (base32, ambiguous chars removed). */
export function generateRecoveryCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no I/O/0/1
  const bytes = randomBytes(12);
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i] ?? 0;
    out += alphabet[b % alphabet.length];
  }
  // Format as XXXX-XXXX-XXXX for readability on the setup screen.
  return `${out.slice(0, 4)}-${out.slice(4, 8)}-${out.slice(8, 12)}`;
}

/** Validate PIN shape — exactly 4 digits.
 *  Owner directive 2026-12-21: reduced from 6 → 4 digits. The lower
 *  entropy is compensated for by the harder cooldown policy in
 *  /api/vault/pin/verify — the 5th wrong attempt triggers a 24-hour
 *  lockout, keeping the brute-force budget well below the 10,000-PIN
 *  space over any realistic attacker window. */
export function isValidPin(pin: unknown): pin is string {
  return typeof pin === 'string' && /^[0-9]{4}$/.test(pin);
}

/** Normalise a user-entered recovery code for comparison. */
export function normaliseRecoveryCode(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, '');
}
